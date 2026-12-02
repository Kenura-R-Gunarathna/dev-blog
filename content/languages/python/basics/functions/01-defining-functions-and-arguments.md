---
title: "Defining functions & arguments"
date: 2026-12-02
description: "Writing Python functions with def and return, and passing positional, keyword, default, *args, **kwargs, keyword-only and positional-only arguments."
tags: [python, basics, functions]
lang: python
topic: fundamentals
---

# Defining functions & arguments

A function bundles a block of code under a name so you can call it with different inputs. Python's parameter list is unusually expressive: the same `def` line can accept positional values, named keywords, defaults, a variable number of extras, and markers that *force* callers to pass some arguments by name or by position.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>def <i>name</i>(<i>a</i>, <i>b</i>=<i>default</i>) -&gt; <i>ReturnType</i>: <i>body</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>def <i>name</i>(*<i>args</i>, **<i>kwargs</i>): <i>body</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>def <i>name</i>(<i>pos_only</i>, /, <i>normal</i>, *, <i>kw_only</i>): <i>body</i></code>
    <span class="syntax-num">(3) <span class="std-badge">/ since 3.8</span></span>
  </div>
  <div class="syntax-row">
    <code><i>name</i>(*<i>iterable</i>, **<i>mapping</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** A regular function. Parameters with `=default` are optional; type hints (`-> ReturnType`) are documentation for tools like `pyright`/`mypy` and are not enforced at runtime.
- **(2)** `*args` collects extra positional arguments into a **tuple**; `**kwargs` collects extra keyword arguments into a **dict**. The names are convention — only the stars matter.
- **(3)** Everything before `/` is **positional-only**; everything after a bare `*` (or after `*args`) is **keyword-only**.
- **(4)** At the call site, `*` unpacks an iterable into positional arguments and `**` unpacks a mapping into keyword arguments.

---

## Explanation

1. `def` creates a function object and binds it to a name — functions are ordinary values you can pass around.
2. When called, arguments are matched in this order: positional arguments fill parameters left to right, then keyword arguments fill parameters by name, then any unfilled parameter takes its default.
3. Leftover positionals go to `*args`, leftover keywords go to `**kwargs`; if there is no place for them, Python raises `TypeError`.
4. `return value` ends the function and hands back `value`. A function that falls off the end (or uses a bare `return`) returns `None`.
5. Returning several values with `return a, b` actually returns one **tuple**, which the caller usually unpacks.

The full parameter order is: positional-only, `/`, normal, `*args` (or bare `*`), keyword-only, `**kwargs`.

---

## Examples

### 1. Return values, defaults and keywords

```python
def area(width: float, height: float = 1.0) -> float:
    return width * height

def min_max(values: list[int]) -> tuple[int, int]:
    return min(values), max(values)   # a tuple

def log(msg: str) -> None:
    print(f"[log] {msg}")             # no return -> None

print(area(3))                  # height defaults to 1.0
print(area(3, 4))               # positional
print(area(height=2, width=5))  # keywords, any order
lo, hi = min_max([4, 9, 1, 7])
print(lo, hi)
print(log("hi"))
```

Output:

```text
3.0
12
10
1 9
[log] hi
None
```

### 2. Collecting extras with `*args` and `**kwargs`

```python
def report(title: str, *args: int, **kwargs: str) -> None:
    print(f"{title}: args={args} kwargs={kwargs}")

report("empty")
report("nums", 1, 2, 3)
report("both", 1, 2, unit="mm", color="red")
```

Output:

```text
empty: args=() kwargs={}
nums: args=(1, 2, 3) kwargs={}
both: args=(1, 2) kwargs={'unit': 'mm', 'color': 'red'}
```

### 3. Forcing keyword-only and positional-only arguments

A bare `*` makes `timeout` keyword-only, so a mystery positional number can't sneak in. The `/` makes `x` positional-only, so you're free to rename it later without breaking callers.

```python
def connect(host: str, port: int = 80, *, timeout: float = 5.0) -> str:
    return f"{host}:{port} (timeout={timeout})"

def square(x: float, /) -> float:
    return x * x

print(connect("example.com", 443, timeout=1.5))
print(square(4))
connect("example.com", 443, 1.5)
```

Output:

```text
example.com:443 (timeout=1.5)
16
Traceback (most recent call last):
  File "example.py", line 9, in <module>
    connect("example.com", 443, 1.5)
TypeError: connect() takes from 1 to 2 positional arguments but 3 were given
```

And calling `square(x=4)` instead fails with:

```text
TypeError: square() got some positional-only arguments passed as keyword arguments: 'x'
```

### 4. Unpacking arguments at the call site

```python
def point(x: int, y: int, z: int = 0) -> str:
    return f"({x}, {y}, {z})"

coords = [1, 2, 3]
opts = {"y": 20, "z": 30}

print(point(*coords))        # point(1, 2, 3)
print(point(10, **opts))     # point(10, y=20, z=30)

def forward(*args, **kwargs):
    # Pass everything straight through to another function
    return point(*args, **kwargs)

print(forward(7, z=9, y=8))
```

Output:

```text
(1, 2, 3)
(10, 20, 30)
(7, 8, 9)
```

---

## Notes / Pitfalls

- **Defaults are evaluated once**, when `def` runs — not on every call. A mutable default like `items=[]` is shared between calls. See [the mutable default trap](./02-scope-defaults-and-mutable-default-trap).
- **Keyword after positional:** in a call, all positional arguments must come before keyword ones — `f(a=1, 2)` is a `SyntaxError`.
- **Multiple values for one argument:** `area(3, width=4)` raises `TypeError: area() got multiple values for argument 'width'`.
- **Prefer keyword-only for flags:** `save(path, *, overwrite=False)` makes calls like `save(p, overwrite=True)` self-documenting instead of a bare `save(p, True)`.
- **Type hints are not checks:** `area("ab", 2)` happily returns `'abab'`. Run a type checker to catch these.

---

## See also

- [Scope, defaults & the mutable default trap](./02-scope-defaults-and-mutable-default-trap) — LEGB lookup, `global`, `nonlocal`
- [Lambdas & higher-order functions](./03-lambdas-and-higher-order-functions) — passing functions as values
- [Tuples & unpacking](../collections/02-tuples-and-unpacking) — how `lo, hi = ...` works

Next: [Scope, defaults & the mutable default trap](./02-scope-defaults-and-mutable-default-trap)
