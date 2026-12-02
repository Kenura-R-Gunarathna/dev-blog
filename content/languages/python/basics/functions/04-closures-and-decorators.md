---
title: "Closures & decorators"
date: 2026-12-02
description: "How closures capture enclosing variables, writing decorators with functools.wraps, decorators that take arguments, and the common stdlib decorators."
tags: [python, basics, functions]
lang: python
topic: fundamentals
---

# Closures & decorators

A **closure** is an inner function that remembers variables from the function that created it, even after that outer function has returned. A **decorator** builds on this: it is a function that takes a function and returns a replacement (usually a closure wrapping the original). The `@decorator` line above a `def` is just shorthand for `func = decorator(func)`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>@<i>decorator</i><br>def <i>func</i>(...): ...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>@<i>decorator_factory</i>(<i>arg</i>)<br>def <i>func</i>(...): ...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@functools.wraps(<i>wrapped</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** Equivalent to `func = decorator(func)`. Stacked decorators apply bottom-up: the one closest to `def` wraps first.
- **(2)** `decorator_factory(arg)` is called first and must **return** a decorator, which is then applied: `func = decorator_factory(arg)(func)`.
- **(3)** Used inside a decorator on the wrapper function — copies `__name__`, `__doc__`, `__qualname__`, etc. from the original and sets `__wrapped__`.

---

## Explanation

1. When an inner function references a variable from an enclosing function, Python stores that variable in a **cell** attached to the inner function (`func.__closure__`). The variable lives as long as the inner function does.
2. A decorator receives the original function, defines a `wrapper(*args, **kwargs)` that does something before/after calling it, and returns `wrapper`.
3. Without `functools.wraps`, the decorated function would report the wrapper's name and docstring, which confuses debugging, logging and tools like `pytest`.
4. A decorator *with arguments* needs one more level of nesting: factory → decorator → wrapper.

---

## Examples

### 1. A closure remembers its environment

```python
def make_multiplier(factor: int):
    def multiply(x: int) -> int:
        return x * factor        # 'factor' is captured from the enclosing scope
    return multiply

double = make_multiplier(2)
triple = make_multiplier(3)
print(double(10), triple(10))
print(double.__closure__[0].cell_contents)
```

Output:

```text
20 30
2
```

### 2. A timing decorator with `functools.wraps`

```python
import functools
import time

def timed(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        result = func(*args, **kwargs)
        elapsed = time.perf_counter() - start
        print(f"{func.__name__} took {elapsed * 1000:.0f} ms")
        return result
    return wrapper

@timed
def add(a: int, b: int) -> int:
    """Add two numbers."""
    return a + b

print(add(2, 3))
print(add.__name__, "-", add.__doc__)
```

Output:

```text
add took 0 ms
5
add - Add two numbers.
```

Without `@functools.wraps(func)`, the last line would print `wrapper - None`.

### 3. A decorator that takes arguments

```python
import functools

def retry(times: int):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ValueError as exc:
                    print(f"attempt {attempt} failed: {exc}")
            raise RuntimeError(f"gave up after {times} attempts")
        return wrapper
    return decorator

calls = 0

@retry(times=3)
def flaky() -> str:
    global calls
    calls += 1
    if calls < 3:
        raise ValueError("not yet")
    return "ok"

print(flaky())
```

Output:

```text
attempt 1 failed: not yet
attempt 2 failed: not yet
ok
```

### 4. Memoizing with `functools.cache` and `lru_cache`

```python
from functools import cache, lru_cache

@cache                       # unbounded memo table (3.9+)
def fib(n: int) -> int:
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(80))
print(fib.cache_info())

@lru_cache(maxsize=2)        # keeps only the 2 most recently used results
def slow_square(n: int) -> int:
    print(f"computing {n}")
    return n * n

slow_square(2); slow_square(2); slow_square(3); slow_square(4); slow_square(2)
print(slow_square.cache_info())
```

Output:

```text
23416728348467685
CacheInfo(hits=78, misses=81, maxsize=None, currsize=81)
computing 2
computing 3
computing 4
computing 2
CacheInfo(hits=1, misses=4, maxsize=2, currsize=2)
```

### 5. Built-in method decorators: `property`, `staticmethod`, `classmethod`

```python
class Temperature:
    def __init__(self, celsius: float) -> None:
        self.celsius = celsius

    @property
    def fahrenheit(self) -> float:          # read like an attribute
        return self.celsius * 9 / 5 + 32

    @staticmethod
    def is_freezing(celsius: float) -> bool:  # no self, no cls
        return celsius <= 0

    @classmethod
    def from_fahrenheit(cls, f: float) -> "Temperature":  # alternative constructor
        return cls((f - 32) * 5 / 9)

t = Temperature.from_fahrenheit(212)
print(t.celsius, t.fahrenheit)
print(Temperature.is_freezing(-3))
```

Output:

```text
100.0 212.0
True
```

---

## Notes / Pitfalls

- **Always use `functools.wraps`** in hand-written decorators — it costs one line and keeps names, docstrings and `inspect.signature` correct.
- **Decoration happens at import time.** Code in the decorator body (outside `wrapper`) runs once when the module loads, not on each call.
- **`@cache` arguments must be hashable.** Calling a cached function with a list raises `TypeError: unhashable type: 'list'`.
- **Caching methods leaks memory:** `@cache` on a method keeps every `self` alive forever. Prefer `functools.cached_property` for per-instance values.
- **`@retry` vs `@retry()`:** a factory must be called, even with no arguments. Forgetting the parentheses passes your function in as `times`.

---

## See also

- [Scope & the mutable default trap](./02-scope-defaults-and-mutable-default-trap) — `nonlocal` and enclosing scopes
- [Dunder methods & properties](../classes/04-dunder-methods-and-properties) — `@property` with a setter
- [Classes & objects](../classes/01-classes-and-objects) — methods, `self` and `cls`

Next: [Generators & `yield`](./05-generators-and-yield)
