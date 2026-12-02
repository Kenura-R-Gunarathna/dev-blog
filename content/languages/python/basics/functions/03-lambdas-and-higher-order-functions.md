---
title: "Lambdas & higher-order functions"
date: 2026-12-02
description: "Using lambda expressions, map, filter, sorted with key, functools.partial, functools.reduce and the operator module."
tags: [python, basics, functions]
lang: python
topic: fundamentals
---

# Lambdas & higher-order functions

In Python, functions are objects: you can store them in variables, pass them as arguments, and return them from other functions. A **higher-order function** is one that takes or returns a function — `sorted(key=...)`, `map`, `filter`, and `functools.reduce` are the everyday examples. A **lambda** is a small anonymous function written inline, handy for the short "key" or "predicate" these functions expect.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>lambda <i>params</i>: <i>expression</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>sorted(<i>iterable</i>, key=<i>func</i>, reverse=False)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>map(<i>func</i>, <i>iterable</i>) / filter(<i>pred</i>, <i>iterable</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>functools.partial(<i>func</i>, *<i>args</i>, **<i>kwargs</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>functools.reduce(<i>func</i>, <i>iterable</i>, <i>initial</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** An anonymous function whose body is a **single expression** (no statements, no annotations). Its value is returned automatically.
- **(2)** Returns a new sorted list; `key` is called once per element and the elements are compared by the key's result.
- **(3)** Lazy iterators: `map` applies `func` to each item, `filter` keeps items where `pred(item)` is truthy.
- **(4)** Returns a new callable with some arguments pre-filled.
- **(5)** Folds an iterable into one value: `func(func(func(initial, a), b), c)`.

---

## Explanation

- `lambda x: x * 2` is equivalent to `def _(x): return x * 2`, except it has no name (its `__name__` is `'<lambda>'`) and cannot contain statements.
- `map` and `filter` return **iterators**, not lists — wrap them in `list(...)` to see the values, and remember they can only be consumed once.
- In most code, a **comprehension** reads better than `map`/`filter` with a lambda: `[x * 2 for x in xs if x > 0]`.
- The `operator` module provides fast, named versions of operators (`operator.add`, `operator.itemgetter`, `operator.attrgetter`) so you often don't need a lambda at all.

---

## Examples

### 1. Lambdas as sort keys

```python
words = ["banana", "Apple", "cherry", "fig"]

print(sorted(words))                          # default: by code point (uppercase first)
print(sorted(words, key=str.lower))           # case-insensitive
print(sorted(words, key=len))                 # by length (stable for ties)
print(sorted(words, key=lambda w: (-len(w), w)))  # longest first, then alphabetical

people = [("Ana", 31), ("Bo", 25), ("Cy", 31)]
print(max(people, key=lambda p: p[1]))        # first max wins
```

Output:

```text
['Apple', 'banana', 'cherry', 'fig']
['Apple', 'banana', 'cherry', 'fig']
['fig', 'Apple', 'banana', 'cherry']
['banana', 'cherry', 'Apple', 'fig']
('Ana', 31)
```

### 2. `map` and `filter` vs comprehensions

```python
nums = [3, -1, 4, -1, 5, -9]

doubled = map(lambda n: n * 2, nums)
print(doubled)                     # an iterator, not a list
print(list(doubled))
print(list(doubled))               # already consumed!

positives = list(filter(lambda n: n > 0, nums))
print(positives)

# The same thing as comprehensions — usually clearer
print([n * 2 for n in nums])
print([n for n in nums if n > 0])
print(list(map(str.upper, ["a", "b"])))   # map shines with an existing function
```

Output:

```text
<map object at 0x...>
[6, -2, 8, -2, 10, -18]
[]
[3, 4, 5]
[6, -2, 8, -2, 10, -18]
[3, 4, 5]
['A', 'B']
```

*(The memory address after `0x` differs on every run.)*

### 3. `functools.partial` and `reduce`

```python
from functools import partial, reduce
import operator

def power(base: int, exp: int) -> int:
    return base ** exp

square = partial(power, exp=2)
cube = partial(power, exp=3)
print(square(7), cube(2))

int_from_hex = partial(int, base=16)
print(int_from_hex("ff"))

print(reduce(operator.add, [1, 2, 3, 4], 0))     # ((((0+1)+2)+3)+4)
print(reduce(operator.mul, [1, 2, 3, 4], 1))
print(reduce(lambda acc, s: acc + len(s), ["ab", "cde"], 0))
```

Output:

```text
49 8
255
10
24
5
```

### 4. `operator.itemgetter` and `attrgetter`

```python
from operator import itemgetter, attrgetter
from dataclasses import dataclass

rows = [{"name": "Bo", "age": 25}, {"name": "Ana", "age": 31}]
print(sorted(rows, key=itemgetter("name")))

@dataclass
class Part:
    sku: str
    price: float

parts = [Part("B2", 4.5), Part("A1", 9.0), Part("C3", 1.25)]
print([p.sku for p in sorted(parts, key=attrgetter("price"))])

pairs = [(1, "b"), (0, "a"), (1, "a")]
print(sorted(pairs, key=itemgetter(0, 1)))
```

Output:

```text
[{'name': 'Ana', 'age': 31}, {'name': 'Bo', 'age': 25}]
['C3', 'B2', 'A1']
[(0, 'a'), (1, 'a'), (1, 'b')]
```

---

## Notes / Pitfalls

- **Don't assign lambdas to names.** `f = lambda x: x + 1` works, but `def f(x): return x + 1` gives better tracebacks and allows type hints (`ruff` rule `E731`).
- **Late binding in loops:** `[lambda: i for i in range(3)]` creates three functions that all return `2`, because `i` is looked up when called. Capture the value with a default: `lambda i=i: i`.
- **`sort` vs `sorted`:** `list.sort(key=...)` sorts in place and returns `None`; `sorted(...)` returns a new list and accepts any iterable.
- **`reduce` lives in `functools`** (it is not a built-in since Python 3). For sums and products prefer `sum()` and `math.prod()`.
- **Sorting is stable:** elements with equal keys keep their original order, so you can sort by a secondary key first and a primary key second.

---

## See also

- [Scope & the mutable default trap](./02-scope-defaults-and-mutable-default-trap) — why late binding happens
- [Closures & decorators](./04-closures-and-decorators) — functions that return functions
- [Lists](../collections/01-lists) — `list.sort` vs `sorted`

Next: [Closures & decorators](./04-closures-and-decorators)
