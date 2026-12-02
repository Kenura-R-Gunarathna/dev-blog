---
title: "for and range"
date: 2026-12-02
description: "Iterating over sequences, dicts, files and other iterables with for, and generating number sequences with range(start, stop, step)."
tags: [python, basics, loops]
lang: python
topic: fundamentals
---

# `for` and `range`

Python's `for` is a **for-each** loop: it walks over the items of any **iterable** — a list, string, dict, file, generator — binding each item to a name in turn. There is no C-style `for (i = 0; i < n; ++i)`; when you need numbers, `range()` produces them lazily.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for <i>target</i> in <i>iterable</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>body</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>range(<i>stop</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>range(<i>start</i>, <i>stop</i>[, <i>step</i>])</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>for <i>a</i>, <i>b</i> in <i>iterable_of_pairs</i>:</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** `target` is usually a name but can be any assignment target. The body is indented; the loop ends when the iterable is exhausted.
- **(2)** `0, 1, …, stop - 1`. `range(0)` and negative stops produce nothing.
- **(3)** From `start` up to (but **not including**) `stop`, moving by `step`. A negative step counts down; `step` can't be `0`.
- **(4)** Each item is unpacked into several names, like tuple assignment.

---

## Explanation

1. Python calls `iter(iterable)` to get an **iterator**.
2. It calls `next()` on the iterator; the result is assigned to `target`.
3. The body runs.
4. Steps 2–3 repeat until the iterator raises `StopIteration`, which ends the loop silently.

`range` is a lightweight, immutable sequence: `range(10**12)` uses the same tiny amount of memory as `range(3)`, supports `len()`, indexing, slicing and fast `in` checks. Wrap it in `list()` to see the values.

The loop variable **remains defined after the loop** with its last value (Python has function scope, not block scope). If the iterable was empty, the name is never assigned.

Iterating a **dict** yields its **keys**; use `.values()` or `.items()` for the others.

---

## Examples

### 1. Iterating over different iterables

```python
for fruit in ["apple", "banana", "cherry"]:
    print(fruit, end=" ")
print()

for ch in "hey":
    print(ch.upper(), end=" ")
print()

prices = {"tea": 2.5, "cake": 4.0}
for name in prices:
    print(name, end=" ")
print()
for name, price in prices.items():
    print(f"{name}={price}", end=" ")
print()
```

Output:

```text
apple banana cherry 
H E Y 
tea cake 
tea=2.5 cake=4.0 
```

### 2. `range` forms

```python
print(list(range(5)))
print(list(range(2, 8)))
print(list(range(0, 20, 5)))
print(list(range(10, 0, -3)))
print(list(range(5, 2)))           # empty: start >= stop with positive step
r = range(0, 100, 7)
print(r, len(r), r[3], r[-1], 49 in r, 50 in r)
```

Output:

```text
[0, 1, 2, 3, 4]
[2, 3, 4, 5, 6, 7]
[0, 5, 10, 15]
[10, 7, 4, 1]
[]
range(0, 100, 7) 15 21 98 True False
```

### 3. Counting loops and accumulators

```python
total = 0
for n in range(1, 101):
    total += n
print(total, sum(range(1, 101)))

for i in range(3):
    print(f"attempt {i + 1}/3")

for row in range(1, 4):
    print(" ".join(f"{row * col:2}" for col in range(1, 6)))
```

Output:

```text
5050 5050
attempt 1/3
attempt 2/3
attempt 3/3
 1  2  3  4  5
 2  4  6  8 10
 3  6  9 12 15
```

### 4. Unpacking and the throwaway `_`

```python
points = [(0, 0), (3, 4), (6, 8)]
for x, y in points:
    print(f"({x}, {y}) -> {(x**2 + y**2) ** 0.5}")

for _ in range(2):                 # value not needed
    print("ping")

for i in range(3):
    pass
print("after loop, i =", i)
```

Output:

```text
(0, 0) -> 0.0
(3, 4) -> 5.0
(6, 8) -> 10.0
ping
ping
after loop, i = 2
```

### 5. Iterating over a file and the iterator protocol

```python
from pathlib import Path

Path("todo.txt").write_text("buy milk\nwrite docs\n", encoding="utf-8")
with open("todo.txt", encoding="utf-8") as f:
    for line_no, line in enumerate(f, start=1):
        print(line_no, line.rstrip())
Path("todo.txt").unlink()

it = iter([10, 20])
print(next(it), next(it))
print(next(it, "exhausted"))
```

Output:

```text
1 buy milk
2 write docs
10 20
exhausted
```

Files are read **lazily** line by line, so this works for files larger than memory.

---

## Notes / Pitfalls

- **`range(len(items))` is usually a smell.** Iterate directly, or use `enumerate()` when you need the index — see [enumerate, zip and itertools](./03-enumerate-zip-and-itertools).
- **`range` only takes integers.** `range(0, 1, 0.1)` raises `TypeError: 'float' object cannot be interpreted as an integer`; compute floats from ints (`i / 10`) instead.
- **Reassigning the loop variable doesn't affect iteration** — the next `next()` call overwrites it.
- **Iterators are single-use.** Looping twice over a generator or `zip` object yields nothing the second time.
- **Don't modify a list while looping over it** — see [loop pitfalls](./06-loop-pitfalls).

---

## See also

- [`while` loops](./02-while-loops) — when you don't know the number of iterations
- [`break`, `continue` and loop `else`](./04-break-continue-and-loop-else)
- [Comprehensions and generator expressions](./05-comprehensions-and-generator-expressions)

## Official reference

- [The `for` statement](https://docs.python.org/3/reference/compound_stmts.html#the-for-statement)
- [`range`](https://docs.python.org/3/library/stdtypes.html#ranges)
- [Iterator types](https://docs.python.org/3/library/stdtypes.html#iterator-types)

Next: [`while` loops](./02-while-loops)
