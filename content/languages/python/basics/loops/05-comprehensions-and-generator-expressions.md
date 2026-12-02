---
title: "Comprehensions and generator expressions"
date: 2026-12-02
description: "Building lists, dicts and sets with comprehensions, filtering and transforming with conditions, nesting, lazy generator expressions, and when a plain loop is better."
tags: [python, basics, loops, comprehensions]
lang: python
topic: fundamentals
---

# Comprehensions and generator expressions

A **comprehension** builds a new list, dict or set from an iterable in a single expression: *transform* each item, optionally *filter* some out. A **generator expression** uses the same syntax in parentheses but produces items **lazily**, one at a time, without building a collection in memory.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>[<i>expr</i> for <i>x</i> in <i>iterable</i> if <i>condition</i>]</code>
    <span class="syntax-num">(1) list</span>
  </div>
  <div class="syntax-row">
    <code>{<i>key_expr</i>: <i>value_expr</i> for <i>x</i> in <i>iterable</i>}</code>
    <span class="syntax-num">(2) dict</span>
  </div>
  <div class="syntax-row">
    <code>{<i>expr</i> for <i>x</i> in <i>iterable</i>}</code>
    <span class="syntax-num">(3) set</span>
  </div>
  <div class="syntax-row">
    <code>(<i>expr</i> for <i>x</i> in <i>iterable</i>) &nbsp;&nbsp; sum(<i>expr</i> for <i>x</i> in <i>iterable</i>)</code>
    <span class="syntax-num">(4) generator</span>
  </div>
  <div class="syntax-row">
    <code>[<i>a</i> if <i>cond</i> else <i>b</i> for <i>x</i> in <i>iterable</i>]</code>
    <span class="syntax-num">(5) conditional value</span>
  </div>
</div>

- **(1)** Evaluates `expr` for every `x` that passes the optional `if` filter and collects the results into a list.
- **(2)** Builds a dict; later duplicate keys overwrite earlier ones.
- **(3)** Builds a set, removing duplicates. (`{}` alone is an empty **dict**, not a set.)
- **(4)** Lazy: nothing runs until something iterates it. When it's the only argument to a function, the extra parentheses can be dropped.
- **(5)** `if … else` **before** `for` chooses a value; `if` **after** `for` filters. They're different things.

---

## Explanation

A comprehension is equivalent to a loop that appends:

```python
result = []
for x in iterable:
    if condition:
        result.append(expr)
```

Multiple `for` clauses nest **left to right**, in the same order you would write the loops: `[(r, c) for r in rows for c in cols]` means "for each `r`, for each `c`".

Comprehensions have **their own scope** — the loop variable doesn't leak out (unlike a regular `for`). Since 3.12 (PEP 709) list, dict and set comprehensions are inlined, making them noticeably faster than an equivalent `append` loop.

**List comprehension or generator?** If you need the whole collection (to index it, iterate it twice, or `len()` it), use a list. If you feed the results straight into `sum`, `max`, `any`, `"".join` or a `for` loop, a generator avoids allocating the list.

---

## Examples

### 1. Transform and filter

```python
nums = [3, -1, 4, -1, 5, 9, -2, 6]
print([n * n for n in nums])
print([n for n in nums if n > 0])
print([n * 10 for n in nums if n % 2 == 0])
print([n if n > 0 else 0 for n in nums])          # clamp: if/else BEFORE for
words = ["  Apple ", "banana", " cherry"]
print([w.strip().lower() for w in words])
```

Output:

```text
[9, 1, 16, 1, 25, 81, 4, 36]
[3, 4, 5, 9, 6]
[40, -20, 60]
[3, 0, 4, 0, 5, 9, 0, 6]
['apple', 'banana', 'cherry']
```

### 2. Dict and set comprehensions

```python
words = ["apple", "banana", "avocado", "cherry", "blueberry"]
lengths = {w: len(w) for w in words}
print(lengths)
print(sorted({w[0] for w in words}))       # set of first letters
prices = {"tea": 2.5, "cake": 4.0, "pie": 3.75}
print({k: round(v * 1.1, 2) for k, v in prices.items() if v > 3})
print({v: k for k, v in {"a": 1, "b": 2}.items()})   # invert a dict
```

Output:

```text
{'apple': 5, 'banana': 6, 'avocado': 7, 'cherry': 6, 'blueberry': 9}
['a', 'b', 'c']
{'cake': 4.4, 'pie': 4.12}
{1: 'a', 2: 'b'}
```

Sets are unordered — printing a set directly may show a different order between runs, so the example sorts it.

### 3. Nested comprehensions

```python
matrix = [[1, 2, 3], [4, 5, 6]]
flat = [x for row in matrix for x in row]          # outer loop first
print(flat)
transposed = [[row[i] for row in matrix] for i in range(3)]
print(transposed)
print([(r, c) for r in "ab" for c in range(2)])
grid = [[0] * 3 for _ in range(2)]                  # independent rows
grid[0][0] = 1
print(grid)
```

Output:

```text
[1, 2, 3, 4, 5, 6]
[[1, 4], [2, 5], [3, 6]]
[('a', 0), ('a', 1), ('b', 0), ('b', 1)]
[[1, 0, 0], [0, 0, 0]]
```

### 4. Generator expressions

```python
import sys

squares_list = [n * n for n in range(1_000_000)]
squares_gen = (n * n for n in range(1_000_000))
print(sys.getsizeof(squares_list) > 8_000_000, sys.getsizeof(squares_gen) < 300)
print(sum(n * n for n in range(1_000_000)))
print(max(len(w) for w in ["a", "abc", "ab"]))
print(any(n > 3 for n in [1, 5, 2]))               # stops at the first True

gen = (c.upper() for c in "hi")
print(next(gen), next(gen), list(gen))             # exhausted after one pass
```

Output:

```text
True True
333332833333500000
3
True
H I []
```

### 5. When *not* to use a comprehension

```python
# Too clever: hard to read, hard to debug
result = [(x, y) for x in range(5) if x % 2 for y in range(x) if (x + y) % 3 == 0]
print(result)

# Same logic as a loop: clearer
result = []
for x in range(5):
    if x % 2 == 0:
        continue
    for y in range(x):
        if (x + y) % 3 == 0:
            result.append((x, y))
print(result)

# Side effects only? Use a plain loop, not [print(x) for x in ...]
for name in ["ada", "linus"]:
    print(name.title())
```

Output:

```text
[(3, 0)]
[(3, 0)]
Ada
Linus
```

---

## Notes / Pitfalls

- **Keep it to one line of intent.** More than two `for`s or a mix of `if` filters and `if/else` values usually reads better as a loop.
- **Don't use comprehensions for side effects.** `[print(x) for x in xs]` builds a throwaway list of `None`s.
- **Generators are single-use.** Iterating one twice silently gives nothing the second time.
- **`(x for x in xs)` is not a tuple.** Use `tuple(x for x in xs)`; there is no "tuple comprehension".
- **The walrus can capture computed values** for both filter and output: `[y for x in data if (y := f(x)) is not None]`.

---

## See also

- [`for` and `range`](./01-for-and-range)
- [`enumerate`, `zip` and itertools](./03-enumerate-zip-and-itertools) — combine with comprehensions
- [Loop pitfalls](./06-loop-pitfalls) — filtering a list safely with a comprehension

## Official reference

- [List comprehensions (tutorial)](https://docs.python.org/3/tutorial/datastructures.html#list-comprehensions)
- [Generator expressions](https://docs.python.org/3/reference/expressions.html#generator-expressions)
- [PEP 709 — Inlined comprehensions](https://peps.python.org/pep-0709/)

Next: [Loop pitfalls](./06-loop-pitfalls)
