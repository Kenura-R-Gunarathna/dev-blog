---
title: "Scope & the mutable default trap"
date: 2026-12-02
description: "How Python resolves names with the LEGB rule, when to use global and nonlocal, and why mutable default arguments are shared between calls."
tags: [python, basics, functions]
lang: python
topic: fundamentals
---

# Scope, defaults & the mutable default trap

Every name in Python lives in a **scope**. When you read a name, Python searches four scopes in order — **L**ocal, **E**nclosing, **G**lobal, **B**uilt-in (LEGB). Assigning to a name, by default, creates it in the *local* scope; `global` and `nonlocal` change that. Closely related is the most famous Python gotcha: default argument values are created **once**, so a mutable default is shared by every call.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>global <i>name</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>nonlocal <i>name</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>def <i>f</i>(<i>items</i>: list | None = None): <i>items</i> = [] if <i>items</i> is None else <i>items</i></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** Inside a function, makes assignments to `name` rebind the **module-level** variable.
- **(2)** Inside a nested function, makes assignments to `name` rebind the variable in the nearest **enclosing function**.
- **(3)** The `None` sentinel pattern: use `None` as the default and create a fresh mutable object inside the body.

---

## Explanation

1. **Local** — names assigned inside the current function (including its parameters).
2. **Enclosing** — locals of any outer `def` that wraps the current one.
3. **Global** — names defined at the top level of the module.
4. **Built-in** — `len`, `print`, `range`, … from the `builtins` module.

Python decides at **compile time** whether a name is local: if a function assigns to a name *anywhere* in its body, every use of that name in the function is local. Reading it before the assignment raises `UnboundLocalError`, even if a global with the same name exists.

Default values are evaluated when the `def` statement runs and stored on the function object (`f.__defaults__`). Every call that omits the argument reuses that **same object**.

---

## Examples

### 1. LEGB lookup in action

```python
x = "global"

def outer():
    x = "enclosing"
    def inner():
        x = "local"
        print("inner sees:", x)
    inner()
    print("outer sees:", x)

outer()
print("module sees:", x)
print("built-in:", len("abc"))
```

Output:

```text
inner sees: local
outer sees: enclosing
module sees: global
built-in: 3
```

### 2. `UnboundLocalError` and the `global` fix

```python
counter = 0

def bump_global():
    global counter
    counter += 1

bump_global()
bump_global()
print(counter)

def broken():
    counter += 1   # assignment makes 'counter' local to broken()

broken()
```

Output:

```text
2
Traceback (most recent call last):
  File "example.py", line 14, in <module>
    broken()
  File "example.py", line 12, in broken
    counter += 1   # assignment makes 'counter' local to broken()
    ^^^^^^^
UnboundLocalError: cannot access local variable 'counter' where it is not associated with a value
```

### 3. `nonlocal` for state in an enclosing function

```python
def make_counter():
    count = 0
    def increment() -> int:
        nonlocal count
        count += 1
        return count
    return increment

c = make_counter()
print(c(), c(), c())
d = make_counter()        # independent state
print(d())
```

Output:

```text
1 2 3
1
```

### 4. The mutable default trap

```python
def add_item(item: str, items: list[str] = []) -> list[str]:
    items.append(item)
    return items

print(add_item("a"))
print(add_item("b"))          # surprise: 'a' is still there
print(add_item.__defaults__)  # the one shared list

def add_item_fixed(item: str, items: list[str] | None = None) -> list[str]:
    if items is None:
        items = []            # fresh list on every call
    items.append(item)
    return items

print(add_item_fixed("a"))
print(add_item_fixed("b"))
```

Output:

```text
['a']
['a', 'b']
(['a', 'b'],)
['a']
['b']
```

### 5. Defaults are evaluated at definition time

```python
import time

def stamp(when: float = time.time()) -> float:
    return when

first = stamp()
time.sleep(0.01)
print(stamp() == first)   # same value — computed once at def time
```

Output:

```text
True
```

---

## Notes / Pitfalls

- **Prefer return values over `global`.** Functions that mutate globals are hard to test; pass state in and return the result, or use a class.
- **Mutating isn't assigning.** `items.append(x)` on a global list works without `global` because you are not rebinding the name — you are changing the object it points to.
- **`None` isn't always a valid sentinel.** If `None` is a meaningful value for the caller, use a private sentinel: `_MISSING = object()` and test `if arg is _MISSING`.
- **Linters catch the trap.** `ruff` rule `B006` flags mutable defaults; `dataclasses` refuse them and require `field(default_factory=list)`.
- **Comprehensions have their own scope:** the loop variable in `[x for x in data]` does not leak into the surrounding function.

---

## See also

- [Defining functions & arguments](./01-defining-functions-and-arguments) — default values and parameter kinds
- [Closures & decorators](./04-closures-and-decorators) — functions that remember enclosing state
- [Dataclasses](../classes/02-dataclasses) — `field(default_factory=...)` for safe mutable defaults

Next: [Lambdas & higher-order functions](./03-lambdas-and-higher-order-functions)
