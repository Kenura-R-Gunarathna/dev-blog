---
title: "Lists"
date: 2026-12-02
description: "Creating, indexing, slicing and mutating Python lists, sort vs sorted with key, shallow vs deep copies, and the list multiplication gotcha."
tags: [python, basics, collections]
lang: python
topic: fundamentals
---

# Lists

A `list` is Python's ordered, mutable, growable sequence — the default container when you need "a bunch of things in order". It can hold any mix of objects, supports fast indexing and appending at the end, and comes with a rich set of methods for inserting, removing and sorting.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>[<i>a</i>, <i>b</i>, <i>c</i>] / list(<i>iterable</i>) / [<i>expr</i> for <i>x</i> in <i>it</i>]</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>xs</i>[<i>i</i>] / <i>xs</i>[<i>start</i>:<i>stop</i>:<i>step</i>]</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>xs</i>.append(<i>x</i>) / .extend(<i>it</i>) / .insert(<i>i</i>, <i>x</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>xs</i>.pop(<i>i</i>=-1) / .remove(<i>x</i>) / del <i>xs</i>[<i>i</i>]</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code><i>xs</i>.sort(key=<i>f</i>, reverse=False) / sorted(<i>xs</i>, key=<i>f</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Literal, conversion from any iterable, or a list comprehension.
- **(2)** Indexing (negative indexes count from the end) and slicing, which always returns a **new** list.
- **(3)** Add one item at the end, add every item of an iterable, or insert before index `i`.
- **(4)** Remove and return by index (default: last), remove the first matching **value**, or delete by index/slice.
- **(5)** Sort in place (returns `None`) or return a new sorted list.

---

## Explanation

- Lists store **references** to objects, not the objects themselves. Two lists can point at the same inner object.
- `append`, `pop()` (from the end) and indexing are O(1). `insert(0, x)`, `pop(0)` and `x in xs` are O(n) — for a queue use `collections.deque`, for fast membership use a `set`.
- Slices use **half-open** ranges: `xs[1:3]` includes index 1 and 2 but not 3. Out-of-range slice bounds are clamped silently; out-of-range **indexes** raise `IndexError`.
- Assignment (`b = a`) never copies — both names refer to the same list.

---

## Examples

### 1. Indexing and slicing

```python
xs = [10, 20, 30, 40, 50]

print(xs[0], xs[-1])     # first, last
print(xs[1:3])           # [start, stop)
print(xs[:2], xs[3:])    # omit start / stop
print(xs[::2])           # every second item
print(xs[::-1])          # reversed copy
print(xs[10:20])         # out-of-range slice -> empty, no error
xs[1:3] = [21, 22, 23]   # slice assignment can change the length
print(xs)
print(xs[99])
```

Output:

```text
10 50
[20, 30]
[10, 20] [40, 50]
[10, 30, 50]
[50, 40, 30, 20, 10]
[]
[10, 21, 22, 23, 40, 50]
Traceback (most recent call last):
  File "example.py", line 11, in <module>
    print(xs[99])
          ~~^^^^
IndexError: list index out of range
```

### 2. Adding and removing items

```python
stack = ["a"]
stack.append("b")
stack.extend(["c", "d"])     # vs append(["c", "d"]), which nests a list
stack.insert(0, "start")
print(stack)

print(stack.pop())           # removes the last item
print(stack.pop(0))          # removes by index
stack.remove("b")            # removes first matching value
print(stack)

nums = [3, 1, 4, 1, 5]
print(nums.index(4), nums.count(1), 5 in nums)
del nums[1:3]
print(nums)
```

Output:

```text
['start', 'a', 'b', 'c', 'd']
d
start
['a', 'c']
2 2 True
[3, 1, 5]
```

### 3. `sort` vs `sorted` with `key`

```python
names = ["bob", "Alice", "dave", "Carol"]

result = names.sort()            # in place
print(result, names)             # sort() returns None!

print(sorted(names, key=str.lower))
print(sorted(names, key=len, reverse=True))
print(names)                     # sorted() left 'names' unchanged

scores = [("ana", 90), ("bo", 75), ("cy", 90)]
print(sorted(scores, key=lambda s: (-s[1], s[0])))   # score desc, name asc
```

Output:

```text
None ['Alice', 'Carol', 'bob', 'dave']
['Alice', 'bob', 'Carol', 'dave']
['Alice', 'Carol', 'dave', 'bob']
['Alice', 'Carol', 'bob', 'dave']
[('ana', 90), ('cy', 90), ('bo', 75)]
```

### 4. Aliasing, shallow copies and deep copies

```python
import copy

a = [[1, 2], [3, 4]]
alias = a                 # same list
shallow = a.copy()        # new outer list, same inner lists (also: a[:] or list(a))
deep = copy.deepcopy(a)   # everything copied recursively

a[0].append(99)
a.append([5])

print(alias)
print(shallow)
print(deep)
print(alias is a, shallow is a, shallow[0] is a[0])
```

Output:

```text
[[1, 2, 99], [3, 4], [5]]
[[1, 2, 99], [3, 4]]
[[1, 2], [3, 4]]
True False True
```

### 5. The list multiplication gotcha

`[x] * n` repeats the **reference** `n` times. That's fine for immutable values, but for nested lists every row is the same object.

```python
grid = [[0] * 3] * 3          # three references to ONE row
grid[0][0] = 1
print(grid)

grid = [[0] * 3 for _ in range(3)]   # three distinct rows
grid[0][0] = 1
print(grid)
```

Output:

```text
[[1, 0, 0], [1, 0, 0], [1, 0, 0]]
[[1, 0, 0], [0, 0, 0], [0, 0, 0]]
```

---

## Notes / Pitfalls

- **Don't modify a list while iterating over it** — removing items shifts indexes and skips elements. Build a new list instead: `xs = [x for x in xs if keep(x)]`.
- **`remove` raises if missing:** `xs.remove(42)` gives `ValueError: list.remove(x): x not in list`. Check with `in` first or catch the error.
- **`extend` with a string** adds each character: `xs.extend("hi")` appends `'h'` and `'i'`.
- **Mutating methods return `None`:** `xs = xs.sort()` or `xs = xs.append(1)` throws your list away.
- **Need a fixed-type numeric array?** Use `array.array` or NumPy; a list of floats stores a full object per element.

---

## See also

- [Tuples & unpacking](./02-tuples-and-unpacking) — the immutable sibling of `list`
- [Lambdas & higher-order functions](../functions/03-lambdas-and-higher-order-functions) — more on `key=` functions
- [The `collections` module](./05-collections-module) — `deque` for fast appends/pops at both ends

Next: [Tuples & unpacking](./02-tuples-and-unpacking)
