---
title: "Dunder methods & properties"
date: 2026-12-02
description: "Making your classes work with ==, sorting, hashing, len(), indexing, for loops and with blocks via dunder methods, plus computed attributes with @property."
tags: [python, basics, classes]
lang: python
topic: fundamentals
---

# Dunder methods & properties

"Dunder" (double underscore) methods such as `__len__` and `__eq__` are hooks that Python's built-in syntax calls for you: `len(x)` calls `x.__len__()`, `a == b` calls `a.__eq__(b)`, `for` calls `__iter__`, and `with` calls `__enter__`/`__exit__`. Implement them and your objects behave like built-in types. `@property` lets an attribute run code on read or write while keeping plain `obj.attr` syntax.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>def __eq__(self, other: object) -&gt; bool<br>def __hash__(self) -&gt; int<br>def __lt__(self, other) -&gt; bool</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>def __len__(self) -&gt; int<br>def __getitem__(self, key)<br>def __iter__(self)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>def __enter__(self)<br>def __exit__(self, exc_type, exc, tb) -&gt; bool | None</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>@property<br>def <i>name</i>(self): ...<br>@<i>name</i>.setter<br>def <i>name</i>(self, value): ...</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — comparison and hashing. `__eq__` powers `==`/`!=`; `__hash__` lets the object be a `dict` key or set member; `__lt__` is enough for `sorted()` and `min()`/`max()`.
- **(2)** — container protocol. `len(x)`, `x[i]`, `x[1:3]`, and `for item in x`.
- **(3)** — context manager protocol used by `with`. `__exit__` receives the exception (or three `None`s); returning `True` swallows the exception.
- **(4)** — a **property**: `obj.name` calls the getter, `obj.name = v` calls the setter. Without a setter the attribute is read-only.

---

## Explanation

Python looks dunder methods up **on the type**, not the instance, so they must be defined in the class body. Some useful rules:

| You write | Python calls |
|---|---|
| `a == b` | `a.__eq__(b)`, then `b.__eq__(a)` if the first returns `NotImplemented` |
| `a < b` | `a.__lt__(b)`, then the reflected `b.__gt__(a)` |
| `hash(a)` | `a.__hash__()` |
| `len(a)` / `bool(a)` | `a.__len__()` (`bool` uses `__bool__` first, then `__len__`) |
| `a[k]` | `a.__getitem__(k)` (`k` is a `slice` object for `a[1:3]`) |
| `for x in a` | `iter(a)` → `a.__iter__()` (falls back to `__getitem__` with 0, 1, 2, ...) |
| `x in a` | `a.__contains__(x)`, else iterates |

Return `NotImplemented` (not `False`) from comparison methods when the other operand is a type you do not handle.

---

## Examples

### 1. Equality, hashing and ordering

Defining `__eq__` sets `__hash__` to `None` unless you also define `__hash__`. Hash on the same fields you compare, and only on values that never change. `functools.total_ordering` fills in `<=`, `>`, `>=` from `__eq__` and `__lt__`.

```python
from functools import total_ordering


@total_ordering
class Money:
    def __init__(self, cents: int, currency: str = "USD") -> None:
        self.cents, self.currency = cents, currency

    def __repr__(self) -> str:
        return f"Money({self.cents}, {self.currency!r})"

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Money):
            return NotImplemented
        return (self.cents, self.currency) == (other.cents, other.currency)

    def __hash__(self) -> int:
        return hash((self.cents, self.currency))

    def __lt__(self, other: "Money") -> bool:
        if not isinstance(other, Money):
            return NotImplemented
        return (self.currency, self.cents) < (other.currency, other.cents)


prices = [Money(500), Money(150), Money(500)]
print(Money(500) == Money(500), Money(500) == 500)
print(sorted(prices))
print(len(set(prices)), Money(150) >= Money(100))
```

Output:

```text
True False
[Money(150, 'USD'), Money(500, 'USD'), Money(500, 'USD')]
2 True
```

### 2. A sequence-like container

With `__len__`, `__getitem__` and `__iter__`, the object works with `len`, indexing, slicing, `for`, `in`, and `list()`.

```python
class Playlist:
    def __init__(self, *songs: str) -> None:
        self._songs = list(songs)

    def __len__(self) -> int:
        return len(self._songs)

    def __getitem__(self, index):
        result = self._songs[index]          # int or slice
        return Playlist(*result) if isinstance(index, slice) else result

    def __iter__(self):
        return iter(self._songs)

    def __repr__(self) -> str:
        return f"Playlist{tuple(self._songs)}"


p = Playlist("intro", "verse", "chorus", "outro")
print(len(p), p[0], p[-1])
print(p[1:3])
print("chorus" in p, [s.upper() for s in p])
print(bool(Playlist()))
```

Output:

```text
4 intro outro
Playlist('verse', 'chorus')
True ['INTRO', 'VERSE', 'CHORUS', 'OUTRO']
False
```

### 3. A context manager class

`__exit__` always runs, even when the block raises. Returning `False` (or `None`) lets the exception propagate.

```python
import time


class Timer:
    def __init__(self, label: str) -> None:
        self.label = label

    def __enter__(self) -> "Timer":
        print(f"[{self.label}] start")
        self.start = time.perf_counter()
        return self                          # bound to the `as` target

    def __exit__(self, exc_type, exc, tb) -> bool:
        self.elapsed = time.perf_counter() - self.start
        status = f"failed ({exc_type.__name__})" if exc_type else "ok"
        print(f"[{self.label}] {status}")
        return False                         # don't swallow errors


with Timer("load") as t:
    data = [n * n for n in range(1000)]
print(isinstance(t.elapsed, float))

try:
    with Timer("parse"):
        int("abc")
except ValueError as e:
    print("caught:", e)
```

Output:

```text
[load] start
[load] ok
True
[parse] start
[parse] failed (ValueError)
caught: invalid literal for int() with base 10: 'abc'
```

### 4. `@property` with a setter

Start with a plain attribute; switch to a property later without changing any caller code.

```python
class Thermostat:
    def __init__(self, celsius: float) -> None:
        self.celsius = celsius               # goes through the setter

    @property
    def celsius(self) -> float:
        return self._celsius

    @celsius.setter
    def celsius(self, value: float) -> None:
        if not -30 <= value <= 60:
            raise ValueError(f"out of range: {value}")
        self._celsius = value

    @property
    def fahrenheit(self) -> float:           # read-only, computed
        return self._celsius * 9 / 5 + 32


t = Thermostat(20)
t.celsius = 25
print(t.celsius, t.fahrenheit)
t.fahrenheit = 100
```

Output:

```text
25 77.0
Traceback (most recent call last):
  File "example.py", line 23, in <module>
    t.fahrenheit = 100
    ^^^^^^^^^^^^
AttributeError: property 'fahrenheit' of 'Thermostat' object has no setter
```

---

## Notes / Pitfalls

- **`__eq__` without `__hash__` makes objects unhashable** (`TypeError: unhashable type`). That is deliberate: mutable objects that compare by value should not be dict keys.
- **Objects that are equal must hash equal.** Never include a mutable field in `__hash__`, or the object gets "lost" inside a set after mutation.
- **Return `NotImplemented`, don't raise**, from binary dunders when the other type is unknown, so Python can try the reflected operation.
- **Don't call dunders directly.** Write `len(x)`, not `x.__len__()`.
- **Properties are for cheap computations.** Callers expect `obj.attr` to be fast; anything slow or with side effects should be a method.
- **`functools.cached_property`** computes once and stores the result on the instance; good for expensive derived values on otherwise immutable objects.
- **`contextlib.contextmanager`** is usually a shorter way to write a context manager than a class; see the next section.

---

## See also

- [Dataclasses](./02-dataclasses) — `eq`, `order`, and `frozen` generate these dunders
- [Inheritance, ABCs & Protocols](./03-inheritance-abcs-and-protocols) — `collections.abc` bases fill in methods from a few dunders
- [Closures and decorators](../functions/04-closures-and-decorators) — `property` is itself a decorator
- [Custom exceptions & context managers](../errors/02-custom-exceptions-and-context-managers) — generator-based context managers

Next: [Exceptions: try / except / else / finally](../errors/01-exceptions-try-except-else-finally)
