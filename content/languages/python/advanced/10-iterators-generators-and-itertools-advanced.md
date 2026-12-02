---
title: "Iterators, Generators & itertools"
date: 2026-12-02
description: "The iterator protocol, yield from delegation, send/throw/close, generator pipelines, itertools recipes, and contextlib generator-based context managers."
tags: [python, advanced, generators]
lang: python
topic: advanced
---

# Iterators, Generators & itertools

A `for` loop is a thin wrapper around two dunder methods. Generators let you write iterators as ordinary functions that **pause** at each `yield`, which makes lazy, constant-memory data pipelines easy. They're also two-way channels — the machinery that `async`/`await` was originally built on. Loop basics live in [Control flow & loops](../basics/03-control-flow-and-loops); this page is about building your own iterables.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>def __iter__(self): ...</code> · <code>def __next__(self): ...</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>value = yield expr</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>result = yield from subgen</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>gen.send(v)</code> · <code>gen.throw(exc)</code> · <code>gen.close()</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>itertools.batched(it, n)</code><span class="syntax-num">(5)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>@contextlib.contextmanager</code><span class="syntax-num">(6)</span></div>
</div>

1. An **iterable** has `__iter__` returning an iterator. An **iterator** has `__next__` (raises `StopIteration` when done) and an `__iter__` returning itself.
2. `yield` produces `expr` and pauses; when resumed with `send(v)`, the expression evaluates to `v` (`None` for plain `next()`).
3. Delegates to a sub-generator: forwards `next`/`send`/`throw` and evaluates to its `return` value.
4. Resume with a value, raise an exception at the paused `yield`, or raise `GeneratorExit` there to shut it down.
5. Chunks an iterable into tuples of size `n` (last may be shorter). 3.13 adds `strict=True`.
6. Turns a single-`yield` generator into a `with`-statement context manager.

---

## Explanation

`for x in obj:` is equivalent to:

```python
# norun
it = iter(obj)            # obj.__iter__()
while True:
    try:
        x = next(it)      # it.__next__()
    except StopIteration:
        break
    ...body...
```

A generator function returns a **generator object** — an iterator whose `__next__` runs the body up to the next `yield`. Local variables and the instruction pointer are preserved between calls, so a generator holds just one frame in memory no matter how many items it produces.

**Iterables vs iterators:** a `list` is iterable many times (`iter()` returns a fresh iterator each call). A generator *is* an iterator — it's **single-use**. Exhausting it once means a second `for` sees nothing.

---

## Examples

### 1. A class-based iterable vs a generator

```python
class Countdown:
    def __init__(self, start): self.start = start
    def __iter__(self):                  # fresh iterator per loop -> reusable
        return CountdownIter(self.start)

class CountdownIter:
    def __init__(self, n): self.n = n
    def __iter__(self): return self
    def __next__(self):
        if self.n <= 0: raise StopIteration
        self.n -= 1
        return self.n + 1

def countdown(n):                        # same thing, as a generator
    while n > 0:
        yield n
        n -= 1

c, g = Countdown(3), countdown(3)
print(list(c), list(c))                  # reusable
print(list(g), list(g))                  # single-use
```

Output:

```text
[3, 2, 1] [3, 2, 1]
[3, 2, 1] []
```

### 2. `yield from` — delegation and return values

```python
def flatten(tree):
    for node in tree:
        if isinstance(node, list):
            yield from flatten(node)     # recursion without manual loops
        else:
            yield node

def read_chunk(n):
    total = 0
    for i in range(n):
        total += i
        yield i
    return total                         # becomes StopIteration.value

def reader():
    t1 = yield from read_chunk(3)
    t2 = yield from read_chunk(2)
    print(f"subtotals: {t1}, {t2}")

print(list(flatten([1, [2, [3, 4]], 5])))
print(list(reader()))
```

Output:

```text
[1, 2, 3, 4, 5]
subtotals: 3, 1
[0, 1, 2, 0, 1]
```

### 3. `send`, `throw`, `close` — a running-average coroutine

```python
def averager():
    total, count, avg = 0.0, 0, None
    try:
        while True:
            try:
                value = yield avg
            except ValueError:
                print("  reset!")
                total, count, avg = 0.0, 0, None
                continue
            total += value; count += 1
            avg = total / count
    finally:
        print("  averager closed")

avg = averager()
next(avg)                    # "prime" it: run to the first yield
print(avg.send(10), avg.send(20), avg.send(30))
avg.throw(ValueError)        # raised at the paused yield
print(avg.send(5))
avg.close()                  # GeneratorExit -> finally runs
```

Output:

```text
10.0 15.0 20.0
  reset!
5.0
  averager closed
```

### 4. Lazy pipelines over big data

Each stage pulls one item at a time from the previous one, so memory stays flat regardless of input size.

```python
import io

LOG = io.StringIO("""\
2026-12-01 INFO  start
2026-12-01 ERROR disk full
2026-12-02 WARN  slow query
2026-12-02 ERROR timeout
""")

def lines(f):         yield from (l.rstrip("\n") for l in f)
def parse(ls):        yield from (l.split(maxsplit=2) for l in ls)
def only(level, rs):  yield from (r for r in rs if r[1] == level)

errors = only("ERROR", parse(lines(LOG)))
print(type(errors).__name__)             # nothing has been read yet
for date, _, msg in errors:
    print(date, msg)
```

Output:

```text
generator
2026-12-01 disk full
2026-12-02 timeout
```

Swap `io.StringIO` for `open("huge.log")` and the same code handles a 50 GB file.

### 5. `itertools` recipes

```python
from itertools import (accumulate, batched, chain, groupby, islice,
                       pairwise, product, takewhile, tee, count)

print(list(batched("ABCDEFG", 3)))
print(list(pairwise([1, 4, 9, 16])))                         # 3.10+
print(list(accumulate([3, 1, 4, 1, 5], max)))                # running max
print([(k, len(list(g))) for k, g in groupby("aaabccdd")])  # run-length encode
print(list(islice(count(10, 5), 4)))                         # slice an infinite iterator
print(list(takewhile(lambda x: x < 10, (n * n for n in count()))))
print(list(chain.from_iterable([[1, 2], [3], []])))
print(["".join(p) for p in product("ab", repeat=2)])

def sliding_window(it, n):               # recipe from the itertools docs
    from collections import deque
    window = deque(maxlen=n)
    for x in it:
        window.append(x)
        if len(window) == n:
            yield tuple(window)

print(list(sliding_window(range(5), 3)))
a, b = tee(range(3))                     # two independent iterators
print(list(a), list(b))
```

Output:

```text
[('A', 'B', 'C'), ('D', 'E', 'F'), ('G',)]
[(1, 4), (4, 9), (9, 16)]
[3, 3, 4, 4, 5]
[('a', 3), ('b', 1), ('c', 2), ('d', 2)]
[10, 15, 20, 25]
[0, 1, 4, 9]
[1, 2, 3]
['aa', 'ab', 'ba', 'bb']
[(0, 1, 2), (1, 2, 3), (2, 3, 4)]
[0, 1, 2] [0, 1, 2]
```

### 6. Generator-based context managers

```python
from contextlib import contextmanager, ExitStack
import time

@contextmanager
def timer(label):
    start = time.perf_counter()
    try:
        yield                                # body of the with-block runs here
    finally:
        print(f"{label}: {time.perf_counter() - start:.1f}s")

@contextmanager
def resource(name):
    print(f"acquire {name}")
    try:
        yield name
    finally:
        print(f"release {name}")

with timer("work"):
    time.sleep(0.1)

with ExitStack() as stack:                   # dynamic number of resources
    rs = [stack.enter_context(resource(n)) for n in ("db", "cache")]
    print("using", rs)
```

Output:

```text
work: 0.1s
acquire db
acquire cache
using ['db', 'cache']
release cache
release db
```

---

## Pitfalls

- **Exhausted generators fail silently.** A second loop over the same generator does nothing. Materialise with `list()` or re-create it.
- **`groupby` needs sorted input** — it groups *consecutive* equal keys only.
- **`tee` buffers.** If one copy runs far ahead, everything in between is held in memory; prefer `list()` when you'll consume both fully.
- **Raising `StopIteration` inside a generator** is converted to `RuntimeError` (PEP 479). Use `return` to finish.
- **Forgetting `try/finally` around `yield`** in a `@contextmanager` means cleanup is skipped when the body raises.
- **Generators hold resources until closed.** A half-consumed generator over an open file keeps it open; wrap with `contextlib.closing` or exhaust it.

---

## See also

- [Control flow & loops (basics)](../basics/03-control-flow-and-loops)
- [asyncio deep dive](./05-asyncio-deep-dive) — async generators and `asynccontextmanager`
- [Pythonic design patterns](./12-design-patterns-pythonic) — context managers for resources
- [itertools docs & recipes](https://docs.python.org/3/library/itertools.html#itertools-recipes)

---

Next: [Packaging & publishing →](./11-packaging-and-publishing)
