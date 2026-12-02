---
title: "Memory Management & GC"
date: 2026-12-02
description: "Reference counting, the cyclic garbage collector, weakref, measuring memory with sys.getsizeof and tracemalloc, __slots__ savings, and interning."
tags: [python, advanced, memory]
lang: python
topic: advanced
---

# Memory Management & GC

CPython frees memory with two cooperating mechanisms: **reference counting**, which releases an object the instant its last reference disappears, and a **cyclic garbage collector**, which periodically finds groups of objects that only reference each other. Knowing how they interact explains when `__del__` runs, why caches leak, and how to actually measure what your program is holding on to.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>sys.getrefcount(obj)</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>gc.collect()</code> · <code>gc.get_threshold()</code> · <code>gc.freeze()</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>ref = weakref.ref(obj)</code> · <code>weakref.finalize(obj, fn)</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>sys.getsizeof(obj)</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>tracemalloc.start()</code> · <code>tracemalloc.take_snapshot()</code><span class="syntax-num">(5)</span></div>
  <div class="syntax-row"><code>sys.intern(s)</code><span class="syntax-num">(6)</span></div>
</div>

1. Current reference count (one higher than you expect — the argument itself is a reference).
2. Force a full collection, inspect generation thresholds, or move all current objects to a permanent generation (useful before `fork`).
3. A reference that doesn't keep `obj` alive; `finalize` registers a cleanup callback safer than `__del__`.
4. **Shallow** size of one object in bytes — not including objects it points to.
5. Trace every allocation made by Python code, grouped by source line.
6. Return a canonical copy of a string so equal strings share one object.

---

## Explanation

**Reference counting.** Every object header holds a counter. Binding a name, storing in a container, or passing as an argument increments it; unbinding decrements it. At zero, the object is deallocated immediately — that's why `with open(...)` isn't strictly needed for files in CPython (but use it anyway: other implementations like PyPy don't refcount).

**Cycles.** `a.other = b; b.other = a` keeps both counts at 1 forever. The `gc` module tracks container objects (lists, dicts, class instances) and periodically detects unreachable cycles. Historically it uses three generations: new objects start in gen 0 and survivors are promoted; younger generations are scanned more often. <span class="std-badge">3.14</span> switched to an incremental collector with two generations, cutting pause times on large heaps.

**Immortal objects** <span class="std-badge">since 3.12</span> — `None`, `True`, small ints (-5 to 256), and interned strings have a fixed, huge refcount that is never modified, which helps multi-core and free-threaded builds.

**Memory isn't always returned to the OS.** CPython's `pymalloc` allocator keeps small-object arenas around for reuse, so RSS may stay high after objects are freed.

---

## Examples

### 1. Watching reference counts

```python
import sys

class Node: pass

n = Node()
print(sys.getrefcount(n))      # n + the getrefcount argument
alias = n
items = [n, n]
print(sys.getrefcount(n))
del alias, items
print(sys.getrefcount(n))
print(sys.getrefcount(None) > 2**30)   # immortal
```

Output:

```text
2
5
2
True
```

### 2. Cycles need the collector

```python
import gc

class Node:
    def __init__(self, name): self.name, self.peer = name, None
    def __del__(self): print(f"freed {self.name}")

gc.disable()                      # simulate the collector not having run yet
a, b = Node("a"), Node("b")
a.peer, b.peer = b, a             # reference cycle
del a, b
print("after del: nothing freed yet")
print("collected:", gc.collect())
gc.enable()

c = Node("c")
del c                             # no cycle -> refcount frees it instantly
```

Output:

```text
after del: nothing freed yet
freed a
freed b
collected: 2
freed c
```

`gc.collect()` returns the number of unreachable objects found — here the two `Node`s (modern CPython stores instance attributes inline, so there are no separate `__dict__` objects to count; older versions report 4).

### 3. `weakref` for caches and back-references

```python
import weakref

class Image:
    def __init__(self, name): self.name = name

cache: weakref.WeakValueDictionary[str, Image] = weakref.WeakValueDictionary()

img = Image("logo.png")
cache["logo"] = img
print("logo" in cache, cache["logo"].name)

r = weakref.ref(img)
weakref.finalize(img, print, "finalizer: logo released")
del img                            # last strong reference gone
print("logo" in cache, r())
```

Output:

```text
True logo.png
finalizer: logo released
False None
```

Use weak references for parent pointers in trees, observer lists, and caches that shouldn't keep their values alive.

### 4. `getsizeof` is shallow — use `tracemalloc` for real numbers

```python
import sys, tracemalloc

data = [str(i) * 10 for i in range(10_000)]
print("getsizeof(list):", sys.getsizeof(data))            # just the pointer array
deep = sys.getsizeof(data) + sum(sys.getsizeof(s) for s in data)
print("list + strings: ", deep)

tracemalloc.start()
before = tracemalloc.take_snapshot()
more = [bytes(1000) for _ in range(1000)]
after = tracemalloc.take_snapshot()
top = after.compare_to(before, "lineno")[0]
print(f"top growth: {top.size_diff / 1024:.0f} KiB in {top.count_diff} blocks")
current, peak = tracemalloc.get_traced_memory()
tracemalloc.stop()
```

Output:

```text
getsizeof(list): 85176
list + strings:  884076
top growth: 1017 KiB in 1001 blocks
```

The list itself is ~83 KiB of pointers; the strings it references add another ~780 KiB. In production, `tracemalloc`'s per-line diff is the quickest way to find a leak.

### 5. `__slots__` savings

```python
import tracemalloc

class Plain:
    def __init__(self, x, y): self.x, self.y = x, y

class Slotted:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x, self.y = x, y

def measure(cls, n=100_000):
    tracemalloc.start()
    objs = [cls(i, i) for i in range(n)]
    size = tracemalloc.get_traced_memory()[0]
    tracemalloc.stop()
    return size / n

print(f"Plain:   {measure(Plain):.0f} bytes/object")
print(f"Slotted: {measure(Slotted):.0f} bytes/object")
```

Output:

```text
Plain:   128 bytes/object
Slotted: 88 bytes/object
```

(Includes the list slot and the int objects; numbers from CPython 3.13 on arm64.) Since 3.11, plain instances already share key tables and inline their values, so slots save less than they used to — but at millions of objects it's still significant.

### 6. Interning

```python
import sys

a = "".join(["hello", "_", "world"])   # built at runtime -> new object
b = "hello_world"                       # literal -> interned at compile time
print(a == b, a is b)
print(sys.intern(a) is b)
```

Output:

```text
True False
True
```

Interning speeds up dict lookups with repeated keys (parsers, symbol tables) because equality can short-circuit on identity. Never rely on `is` for string comparison in normal code.

---

## Pitfalls

- **`__del__` is fragile.** It may run late, during interpreter shutdown (when globals are `None`), or never for objects in cycles on older versions. Prefer context managers or `weakref.finalize`.
- **Unbounded caches leak.** `@functools.cache` on a method keeps every `self` alive forever. Use `lru_cache(maxsize=...)` or a `WeakKeyDictionary`.
- **Exceptions keep frames alive.** Storing a caught exception (`self.err = e`) holds its traceback, and every local in every frame. Clear it or store `str(e)`.
- **`gc.disable()` doesn't stop refcounting** — it only stops cycle detection. Some services do disable it (and call `gc.freeze()` after start-up) to avoid pauses and copy-on-write after `fork`.

---

## See also

- [Data model deep dive](./01-data-model-deep-dive) — `__slots__`
- [Performance & profiling](./08-performance-and-profiling)
- [Python docs: gc](https://docs.python.org/3/library/gc.html) · [tracemalloc](https://docs.python.org/3/library/tracemalloc.html) · [weakref](https://docs.python.org/3/library/weakref.html)

---

Next: [Performance & profiling →](./08-performance-and-profiling)
