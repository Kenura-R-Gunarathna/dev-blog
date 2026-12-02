---
title: "Variables and dynamic typing"
date: 2026-12-02
description: "How Python names bind to objects, what id() and mutability mean, and how multiple assignment, swapping, augmented assignment and del work."
tags: [python, basics, variables]
lang: python
topic: fundamentals
---

# Variables and dynamic typing

A Python variable is a **name** that refers to an **object**. The object has a type; the name does not. Assignment never copies data — it just makes a name point at an object — which is why understanding **mutability** matters more in Python than in languages where variables are boxes holding values.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>name</i> = <i>expression</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>a</i>, <i>b</i> = <i>b</i>, <i>a</i> &nbsp;&nbsp; <i>first</i>, *<i>rest</i> = <i>iterable</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>x</i> = <i>y</i> = <i>value</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>name</i> += <i>expression</i> &nbsp; (also -= *= /= //= %= **= |= &amp;= ...)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>del <i>name</i> &nbsp;/&nbsp; del <i>seq</i>[<i>i</i>] &nbsp;/&nbsp; del <i>mapping</i>[<i>key</i>]</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Evaluate the right side, then bind the name to the resulting object. No declaration or type is needed.
- **(2)** Tuple unpacking: assign several names at once. A starred name collects the leftovers into a list.
- **(3)** Chained assignment binds **every** name to the **same** object.
- **(4)** Augmented assignment: updates in place for mutable objects (lists), rebinds for immutable ones (ints, strings).
- **(5)** Removes a **name** (or an item/slice/key). The object is freed only when nothing else refers to it.

---

## Explanation

**Dynamic typing** means a name can be rebound to an object of any type at any time; the type check happens when an operation runs (`"a" + 1` fails at runtime, not at compile time). Python is still **strongly typed** — it never silently converts `"1"` to `1`.

Every object has:

- an **identity** — `id(obj)`, unique while the object is alive (in CPython, its memory address),
- a **type** — `type(obj)`,
- a **value**.

Objects are either **immutable** (`int`, `float`, `bool`, `str`, `tuple`, `frozenset`, `bytes`, `None`) or **mutable** (`list`, `dict`, `set`, `bytearray`, most user classes). "Changing" an immutable value always creates a new object; mutating a mutable object is visible through **every** name that refers to it.

Names follow the **LEGB** lookup rule: Local, Enclosing function, Global (module), Built-in. Use `snake_case` for variables and `UPPER_SNAKE_CASE` for constants (a convention only — Python has no `const`).

---

## Examples

### 1. Names point at objects

```python
x = 42
y = x
print(id(x) == id(y), x is y)

x = x + 1                 # int is immutable: x now names a NEW object
print(x, y, x is y)

x = "now a string"        # rebinding to a different type is fine
print(type(x).__name__)
```

Output:

```text
True True
43 42 False
str
```

### 2. Aliasing a mutable object

```python
a = [1, 2, 3]
b = a                     # same list, two names
b.append(4)
print(a, a is b)

c = a.copy()              # shallow copy: a new list
c.append(5)
print(a, c)

grid = [[0] * 2] * 2      # outer list holds the SAME inner list twice
grid[0][0] = 9
print(grid)
```

Output:

```text
[1, 2, 3, 4] True
[1, 2, 3, 4] [1, 2, 3, 4, 5]
[[9, 0], [9, 0]]
```

Build nested lists with a comprehension instead: `[[0] * 2 for _ in range(2)]`.

### 3. Multiple assignment, unpacking and swapping

```python
x, y = 1, 2
x, y = y, x               # swap without a temp variable
print(x, y)

first, *middle, last = [10, 20, 30, 40, 50]
print(first, middle, last)

name, (lat, lon) = "Colombo", (6.93, 79.85)
print(name, lat, lon)

a = b = []                # one shared list!
a.append("oops")
print(b)
```

Output:

```text
2 1
10 [20, 30, 40] 50
Colombo 6.93 79.85
['oops']
```

### 4. Augmented assignment: in place vs rebinding

```python
nums = [1, 2]
alias = nums
nums += [3]               # list.__iadd__ mutates in place
print(alias)

text = "ab"
same = text
text += "c"               # str is immutable: creates a new string
print(same, text)
```

Output:

```text
[1, 2, 3]
ab abc
```

### 5. `del` removes names, not objects

```python
data = [1, 2, 3, 4]
backup = data
del data[0]               # delete an item
del data                  # delete the name
print(backup)
print(data)
```

Output:

```text
[2, 3, 4]
Traceback (most recent call last):
  File "example.py", line 6, in <module>
    print(data)
          ^^^^
NameError: name 'data' is not defined
```

The list survives because `backup` still refers to it.

---

## Notes / Pitfalls

- **Shadowing built-ins:** `list = [1, 2]` or `id = 5` hides the built-in for the rest of the scope. Ruff's `A` rules catch this.
- **Mutable default arguments** (`def f(items=[])`) share one list across calls — covered in [functions](../functions/01-defining-functions-and-arguments).
- **`copy()` is shallow.** Nested lists are still shared; use `copy.deepcopy()` when you need fully independent data.
- **Unpacking counts must match:** `a, b = [1, 2, 3]` raises `ValueError: too many values to unpack (expected 2)`.
- **Assigning inside a function makes the name local** to that function. Reading a global and then assigning to it raises `UnboundLocalError` unless you declare `global` (usually a sign to restructure).

---

## See also

- [Numbers: int, float, Decimal](./02-numbers-int-float-decimal)
- [Operators](../program-structure/05-operators) — `is` vs `==`
- [Type hints](./04-type-hints) — documenting what a name should hold

## Official reference

- [Data model — objects, values and types](https://docs.python.org/3/reference/datamodel.html#objects-values-and-types)
- [Assignment statements](https://docs.python.org/3/reference/simple_stmts.html#assignment-statements)
- [`copy` — shallow and deep copy](https://docs.python.org/3/library/copy.html)

Next: [Numbers: int, float, Decimal](./02-numbers-int-float-decimal)
