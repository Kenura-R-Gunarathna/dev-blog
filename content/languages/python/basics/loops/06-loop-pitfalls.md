---
title: "Loop pitfalls"
date: 2026-12-02
description: "Common Python loop bugs — modifying a list or dict while iterating, late-binding closures, range off-by-one errors and index loops — and the idiomatic fixes."
tags: [python, basics, loops]
lang: python
topic: fundamentals
---

# Loop pitfalls

Most Python loop bugs don't crash — they silently skip items, capture the wrong value, or stop one element early. This page collects the classic traps, shows the surprising output, and gives the idiomatic fix for each.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>items</i> = [<i>x</i> for <i>x</i> in <i>items</i> if <i>keep</i>(<i>x</i>)]</code>
    <span class="syntax-num">(1) filter by rebuilding</span>
  </div>
  <div class="syntax-row">
    <code>for <i>key</i> in list(<i>d</i>): ...</code>
    <span class="syntax-num">(2) iterate over a snapshot</span>
  </div>
  <div class="syntax-row">
    <code>lambda <i>i</i>=<i>i</i>: ... &nbsp;&nbsp; functools.partial(<i>f</i>, <i>i</i>)</code>
    <span class="syntax-num">(3) bind the current value</span>
  </div>
  <div class="syntax-row">
    <code>for <i>i</i>, <i>x</i> in enumerate(<i>items</i>): ...</code>
    <span class="syntax-num">(4) index without range(len(...))</span>
  </div>
</div>

- **(1)** Build a new list instead of removing from the one you're iterating.
- **(2)** `list(d)` copies the keys first, so deleting from `d` inside the loop is safe.
- **(3)** A default argument (or `partial`) captures the value **now**, not when the function is called later.
- **(4)** `enumerate` gives the index and the item, with no off-by-one risk.

---

## Explanation

A `for` loop over a list keeps an internal **index**. Removing an element shifts everything after it left by one, so the loop skips the next item. Inserting can make the loop run forever. Dicts and sets detect size changes and raise `RuntimeError` instead.

Closures (functions defined inside a loop, including `lambda`s) look up loop variables **when they are called**, not when they are created. By then the loop has finished, so they all see the final value — "late binding".

`range(a, b)` **excludes** `b`. Most off-by-one errors come from writing `range(len(x) - 1)` or `range(1, n)` when you meant something else.

---

## Examples

### 1. Removing from a list while iterating

```python
nums = [1, 2, 2, 3, 4, 4, 5]
for n in nums:
    if n % 2 == 0:
        nums.remove(n)
print("buggy:", nums)                       # some evens survive!

nums = [1, 2, 2, 3, 4, 4, 5]
nums = [n for n in nums if n % 2 != 0]      # fix: rebuild
print("fixed:", nums)

nums = [1, 2, 2, 3, 4, 4, 5]
nums[:] = [n for n in nums if n % 2 != 0]   # fix in place (other references see it)
print("in place:", nums)
```

Output:

```text
buggy: [1, 2, 3, 4, 5]
fixed: [1, 3, 5]
in place: [1, 3, 5]
```

### 2. Mutating a dict during iteration

```python
stock = {"apple": 0, "pear": 3, "fig": 0}
for name in list(stock):                    # snapshot of keys
    if stock[name] == 0:
        del stock[name]
print(stock)

stock = {"apple": 0, "pear": 3, "fig": 0}
stock = {k: v for k, v in stock.items() if v}   # or rebuild
print(stock)

for name, qty in stock.items():
    if qty == 3:
        stock["kiwi"] = 1                   # adding a key also counts
```

Output:

```text
{'pear': 3}
{'pear': 3}
Traceback (most recent call last):
  File "example.py", line 11, in <module>
    for name, qty in stock.items():
                     ~~~~~~~~~~~^^
RuntimeError: dictionary changed size during iteration
```

Changing the **value** of an existing key (`stock[name] += 1`) during iteration is fine; only adding or removing keys is not.

### 3. Late-binding closures in loops

```python
from functools import partial

callbacks = [lambda: i * 10 for i in range(3)]
print([cb() for cb in callbacks])           # all see the final i

callbacks = [lambda i=i: i * 10 for i in range(3)]
print([cb() for cb in callbacks])           # default arg binds now


def times10(i: int) -> int:
    return i * 10


callbacks = [partial(times10, i) for i in range(3)]
print([cb() for cb in callbacks])
```

Output:

```text
[20, 20, 20]
[0, 10, 20]
[0, 10, 20]
```

The same bug appears when registering button handlers or scheduling tasks in a loop.

### 4. `range` off-by-one

```python
items = ["a", "b", "c", "d"]
print([items[i] for i in range(len(items) - 1)])     # misses the last item
print([items[i] for i in range(1, len(items))])      # misses the first item
print(list(range(1, 10)))                            # 1..9, not 1..10
print(list(range(1, 10 + 1)))                        # inclusive 1..10
print([(items[i], items[i + 1]) for i in range(len(items) - 1)])  # correct use
```

Output:

```text
['a', 'b', 'c']
['b', 'c', 'd']
[1, 2, 3, 4, 5, 6, 7, 8, 9]
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
[('a', 'b'), ('b', 'c'), ('c', 'd')]
```

The last line is a legitimate `len - 1` loop, but `itertools.pairwise(items)` says the same thing with no arithmetic.

### 5. Index loops instead of `enumerate` / `zip`

```python
names = ["ada", "linus", "grace"]
scores = [90, 75, 88]

# C-style: works, but noisy and easy to get wrong
for i in range(len(names)):
    print(i + 1, names[i], scores[i])

# Idiomatic
for rank, (name, score) in enumerate(zip(names, scores, strict=True), start=1):
    print(rank, name, score)
```

Output:

```text
1 ada 90
2 linus 75
3 grace 88
1 ada 90
2 linus 75
3 grace 88
```

### 6. Reusing an exhausted iterator

```python
squares = (n * n for n in range(4))
print(sum(squares))
print(sum(squares))                         # already consumed

pairs = zip("ab", [1, 2])
print(list(pairs), list(pairs))
```

Output:

```text
14
0
[('a', 1), ('b', 2)] []
```

Materialise with `list(...)` if you need more than one pass.

---

## Notes / Pitfalls

- **Iterate backwards to delete by index** if you must mutate in place: `for i in reversed(range(len(xs))): if bad(xs[i]): del xs[i]`.
- **Rebinding the loop variable doesn't change the list:** `for x in xs: x = x * 2` leaves `xs` untouched — use a comprehension or `xs[i] = ...` with `enumerate`.
- **Accumulating strings with `+=`** in a long loop is quadratic in the worst case; collect parts and `"".join()` them.
- **Calling `len()` or doing lookups inside the loop condition** of a `while` is fine, but repeated `list.index()` / `x in list` inside a loop is O(n²) — convert to a `set` or `dict` first.
- **Floating-point counters drift:** prefer `for i in range(n): x = start + i * step` over `x += step`.

---

## See also

- [`for` and `range`](./01-for-and-range)
- [`enumerate`, `zip` and itertools](./03-enumerate-zip-and-itertools)
- [Comprehensions and generator expressions](./05-comprehensions-and-generator-expressions)
- [Variables and dynamic typing](../variables-and-types/01-variables-and-dynamic-typing) — aliasing and `xs[:] = ...`

## Official reference

- [Programming FAQ — why do lambdas defined in a loop all return the same result?](https://docs.python.org/3/faq/programming.html#why-do-lambdas-defined-in-a-loop-with-different-values-all-return-the-same-result)
- [The `for` statement](https://docs.python.org/3/reference/compound_stmts.html#the-for-statement)

Next: [Defining functions and arguments](../functions/01-defining-functions-and-arguments)
