---
title: "enumerate, zip and itertools"
date: 2026-12-02
description: "Looping with indexes via enumerate, in parallel via zip, in reverse or sorted order, and composing iterators with itertools: count, chain, islice, groupby, product, pairwise and batched."
tags: [python, basics, loops, itertools]
lang: python
topic: fundamentals
---

# `enumerate`, `zip` and itertools

A handful of built-ins turn almost every "I need an index" or "I need two lists at once" loop into a clean `for`. The `itertools` module adds lazy building blocks for counting, chaining, slicing, grouping and combining iterables — all without building intermediate lists.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>enumerate(<i>iterable</i>, start=0)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>zip(*<i>iterables</i>, strict=False)</code>
    <span class="syntax-num">(2) <span class="std-badge">strict since 3.10</span></span>
  </div>
  <div class="syntax-row">
    <code>reversed(<i>sequence</i>) &nbsp; sorted(<i>iterable</i>, key=None, reverse=False)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>itertools.count / chain / islice / groupby / product / pairwise</code>
    <span class="syntax-num">(4) <span class="std-badge">pairwise since 3.10</span></span>
  </div>
  <div class="syntax-row">
    <code>itertools.batched(<i>iterable</i>, <i>n</i>)</code>
    <span class="syntax-num">(5) <span class="std-badge">since 3.12</span></span>
  </div>
</div>

- **(1)** Yields `(index, item)` pairs, counting from `start`.
- **(2)** Yields tuples taking one item from each iterable; stops at the **shortest**. `strict=True` raises `ValueError` if lengths differ.
- **(3)** `reversed` walks a sequence backwards lazily; `sorted` returns a **new list** ordered by `key`.
- **(4)** Lazy iterator tools; see the examples for each.
- **(5)** Splits an iterable into tuples of up to `n` items.

---

## Explanation

All of these return **iterators** (except `sorted`, which returns a list). They produce items on demand, so they work on huge or infinite inputs — but they can only be consumed **once**. Wrap one in `list()` to see or reuse its contents.

Quick map of what to reach for:

| You want… | Use |
|---|---|
| index + item | `enumerate(items, start=1)` |
| items from two lists side by side | `zip(a, b, strict=True)` |
| a dict from keys and values lists | `dict(zip(keys, values))` |
| neighbours `(a, b), (b, c)` | `itertools.pairwise(items)` |
| fixed-size chunks | `itertools.batched(items, n)` |
| the first `n` items of any iterator | `itertools.islice(it, n)` |
| several iterables as one | `itertools.chain(a, b)` |
| every combination of options | `itertools.product(a, b)` |

---

## Examples

### 1. `enumerate`

```python
langs = ["Python", "Go", "Rust"]
for i, lang in enumerate(langs):
    print(i, lang)
for rank, lang in enumerate(langs, start=1):
    print(f"#{rank} {lang}")
print(list(enumerate("ab")))
```

Output:

```text
0 Python
1 Go
2 Rust
#1 Python
#2 Go
#3 Rust
[(0, 'a'), (1, 'b')]
```

### 2. `zip`, including `strict=True`

```python
names = ["ada", "linus", "grace"]
ages = [36, 54, 85]
for name, age in zip(names, ages):
    print(f"{name:<6}{age}")
print(dict(zip(names, ages)))
print(list(zip("abc", [1, 2])))              # silently truncated
pairs = [("x", 1), ("y", 2)]
letters, numbers = zip(*pairs)               # "unzip"
print(letters, numbers)
print(list(zip(names, [1, 2], strict=True)))
```

Output:

```text
ada   36
linus 54
grace 85
{'ada': 36, 'linus': 54, 'grace': 85}
[('a', 1), ('b', 2)]
('x', 'y') (1, 2)
Traceback (most recent call last):
  File "example.py", line 10, in <module>
    print(list(zip(names, [1, 2], strict=True)))
          ~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
ValueError: zip() argument 2 is shorter than argument 1
```

Use `strict=True` whenever the lengths are *supposed* to match — it turns a silent data-loss bug into an error.

### 3. `reversed` and `sorted`

```python
nums = [3, 1, 2]
print(list(reversed(nums)), nums)
print(sorted(nums), sorted(nums, reverse=True), nums)
words = ["banana", "Apple", "cherry", "fig"]
print(sorted(words))
print(sorted(words, key=str.casefold))
print(sorted(words, key=len))
people = [("ada", 36), ("bob", 25), ("cy", 36)]
print(sorted(people, key=lambda p: (-p[1], p[0])))
```

Output:

```text
[2, 1, 3] [3, 1, 2]
[1, 2, 3] [3, 2, 1] [3, 1, 2]
['Apple', 'banana', 'cherry', 'fig']
['Apple', 'banana', 'cherry', 'fig']
['fig', 'Apple', 'banana', 'cherry']
[('ada', 36), ('cy', 36), ('bob', 25)]
```

`sorted` is **stable**: items with equal keys keep their original order — `"banana"` and `"cherry"` both have length 6 and stay in input order, and `"ada"`/`"cy"` tie on age and fall back to the name in the tuple key.

### 4. `count`, `chain` and `islice`

```python
from itertools import chain, count, islice

for n in count(10, 5):
    if n > 25:
        break
    print(n, end=" ")
print()
print(list(chain([1, 2], (3,), "ab")))
print(list(chain.from_iterable([[1, 2], [3], []])))
print(list(islice(count(), 5)), list(islice("abcdefgh", 2, 7, 2)))
```

Output:

```text
10 15 20 25 
[1, 2, 3, 'a', 'b']
[1, 2, 3]
[0, 1, 2, 3, 4] ['c', 'e', 'g']
```

### 5. `groupby` — group **consecutive** items

```python
from itertools import groupby

print([(k, len(list(g))) for k, g in groupby("aaabccdaa")])

logs = [("2026-12-01", "login"), ("2026-12-01", "logout"),
        ("2026-12-02", "login"), ("2026-12-01", "error")]
logs.sort(key=lambda r: r[0])               # must sort by the same key first
for day, rows in groupby(logs, key=lambda r: r[0]):
    print(day, [event for _, event in rows])
```

Output:

```text
[('a', 3), ('b', 1), ('c', 2), ('d', 1), ('a', 2)]
2026-12-01 ['login', 'logout', 'error']
2026-12-02 ['login']
```

### 6. `product`, `pairwise` and `batched`

```python
from itertools import batched, pairwise, product

for size, color in product(["S", "M"], ["red", "blue"]):
    print(size, color, end=" | ")
print()
print(list(product([0, 1], repeat=3))[:4])

readings = [10, 12, 9, 15]
print([b - a for a, b in pairwise(readings)])

for batch in batched(range(1, 8), 3):
    print(batch)
```

Output:

```text
S red | S blue | M red | M blue | 
[(0, 0, 0), (0, 0, 1), (0, 1, 0), (0, 1, 1)]
[2, -3, 6]
(1, 2, 3)
(4, 5, 6)
(7,)
```

`product` replaces nested loops; `batched` is perfect for sending items to an API in chunks (3.13 added `strict=True` to reject a short final batch).

---

## Notes / Pitfalls

- **Iterators are exhausted after one pass.** `z = zip(a, b); list(z); list(z)` gives `[]` the second time.
- **`groupby` needs sorted input** for "group all equal keys" — it only merges *adjacent* items.
- **Each `groupby` group is invalidated** when you advance to the next key; convert it to a list immediately if you need to keep it.
- **`reversed()` needs a sequence** (or `__reversed__`); it doesn't work on generators — use `list(gen)[::-1]`.
- **`sorted()` vs `.sort()`:** `sorted` returns a new list; `list.sort()` sorts in place and returns `None`.

---

## See also

- [`for` and `range`](./01-for-and-range)
- [Comprehensions and generator expressions](./05-comprehensions-and-generator-expressions)
- [Loop pitfalls](./06-loop-pitfalls) — `range(len(...))` vs `enumerate`

## Official reference

- [`enumerate`](https://docs.python.org/3/library/functions.html#enumerate) · [`zip`](https://docs.python.org/3/library/functions.html#zip) · [`sorted`](https://docs.python.org/3/library/functions.html#sorted)
- [`itertools`](https://docs.python.org/3/library/itertools.html)
- [Sorting HOW TO](https://docs.python.org/3/howto/sorting.html)

Next: [`break`, `continue` and loop `else`](./04-break-continue-and-loop-else)
