---
title: "Tuples & unpacking"
date: 2026-12-02
description: "Immutable tuples, the single-element tuple comma, sequence unpacking, star unpacking, and lightweight records with namedtuple."
tags: [python, basics, collections]
lang: python
topic: fundamentals
---

# Tuples & unpacking

A `tuple` is an ordered, **immutable** sequence. Use it for fixed-size groups of related values — a coordinate, an RGB colour, a database row, or several return values from a function. Because tuples can't change, they are hashable (if their contents are) and can be used as dictionary keys or set members. **Unpacking** lets you pull those values apart into separate names in a single assignment.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>(<i>a</i>, <i>b</i>) / <i>a</i>, <i>b</i> / (<i>a</i>,) / ()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>x</i>, <i>y</i> = <i>iterable</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>first</i>, *<i>rest</i> = <i>iterable</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>namedtuple("<i>Name</i>", ["<i>field</i>", ...]) / class <i>Name</i>(NamedTuple): ...</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** It's the **comma** that makes a tuple, not the parentheses. A one-element tuple needs a trailing comma; `()` is the empty tuple.
- **(2)** Unpacking: the number of names must match the number of items exactly. Works with any iterable, not just tuples.
- **(3)** Star unpacking: one starred name collects "everything else" into a **list**.
- **(4)** Tuples with named fields, from `collections` or the typed `typing.NamedTuple` form.

---

## Explanation

- Tuples support indexing, slicing, `len`, `in`, `count` and `index` — but no `append`, `remove` or item assignment.
- Immutability is **shallow**: a tuple containing a list can't swap the list out, but the list itself can still be mutated.
- Unpacking is everywhere in Python: `for k, v in d.items()`, `a, b = b, a` (swap), `for i, x in enumerate(xs)`, and functions that `return x, y`.
- Type hints: `tuple[int, int]` is a fixed pair; `tuple[int, ...]` is any-length tuple of ints.

---

## Examples

### 1. Creating tuples and the single-element trap

```python
point = (3, 4)
also_point = 3, 4             # parentheses optional
not_a_tuple = (5)             # just the int 5 in parentheses
one = (5,)                    # the comma makes it a tuple
empty = ()

print(type(point), point == also_point)
print(type(not_a_tuple), type(one), len(empty))
print(tuple("abc"), tuple([1, 2]))
point[0] = 10
```

Output:

```text
<class 'tuple'> True
<class 'int'> <class 'tuple'> 0
('a', 'b', 'c') (1, 2)
Traceback (most recent call last):
  File "example.py", line 10, in <module>
    point[0] = 10
    ~~~~~^^^
TypeError: 'tuple' object does not support item assignment
```

### 2. Unpacking and swapping

```python
def min_max(values: list[int]) -> tuple[int, int]:
    return min(values), max(values)

lo, hi = min_max([7, 2, 9])
print(lo, hi)

a, b = 1, 2
a, b = b, a                   # swap without a temp variable
print(a, b)

for index, (name, age) in enumerate([("ana", 31), ("bo", 25)]):   # nested unpacking
    print(index, name, age)

x, y = [1, 2, 3]
```

Output:

```text
2 9
2 1
0 ana 31
1 bo 25
Traceback (most recent call last):
  File "example.py", line 14, in <module>
    x, y = [1, 2, 3]
    ^^^^
ValueError: too many values to unpack (expected 2)
```

### 3. Star unpacking

```python
first, *rest = [1, 2, 3, 4]
print(first, rest)

*init, last = "hello"
print(init, last)

head, *middle, tail = (10, 20)
print(head, middle, tail)    # middle can be empty

_, *_, final = range(5)      # '_' for values you don't care about
print(final)

merged = (*[1, 2], *(3, 4), 5)   # star in a display builds a new tuple
print(merged)
```

Output:

```text
1 [2, 3, 4]
['h', 'e', 'l', 'l'] o
10 [] 20
4
(1, 2, 3, 4, 5)
```

### 4. Named tuples

```python
from collections import namedtuple
from typing import NamedTuple

Color = namedtuple("Color", ["r", "g", "b"])

class Point(NamedTuple):
    x: float
    y: float
    label: str = "origin"

red = Color(255, 0, 0)
p = Point(1.5, 2.0)

print(red, red.r, red[0])
print(p)
r, g, b = red                 # still a tuple: unpacks normally
print(p._replace(label="moved"))   # returns a new instance
print(p._asdict())
print({p: "hashable as a dict key"}[Point(1.5, 2.0)])
```

Output:

```text
Color(r=255, g=0, b=0) 255 255
Point(x=1.5, y=2.0, label='origin')
Point(x=1.5, y=2.0, label='moved')
{'x': 1.5, 'y': 2.0, 'label': 'origin'}
hashable as a dict key
```

---

## Notes / Pitfalls

- **Trailing commas create tuples by accident:** `total = price * qty,` makes `total` a one-element tuple. Watch for this when a value unexpectedly prints with parentheses.
- **Tuples with lists aren't hashable:** `hash((1, [2]))` raises `TypeError: unhashable type: 'list'`.
- **Only one starred target** is allowed per unpacking: `*a, *b = xs` is a `SyntaxError`.
- **Tuple vs list:** use tuples for fixed-shape records ("this is an `(x, y)`"), lists for variable-length collections of the same kind of thing.
- **Prefer `NamedTuple` or a dataclass** over long anonymous tuples — `row[7]` tells the reader nothing; `row.email` does.

---

## See also

- [Lists](./01-lists) — the mutable sequence
- [Dicts](./03-dicts) — tuples as keys and `.items()` unpacking
- [Dataclasses](../classes/02-dataclasses) — mutable records with defaults and methods

Next: [Dicts](./03-dicts)
