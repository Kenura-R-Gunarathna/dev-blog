---
title: "Sets"
date: 2026-12-02
description: "Unordered collections of unique items: set operations, frozenset, fast membership tests, and removing duplicates while preserving order."
tags: [python, basics, collections]
lang: python
topic: fundamentals
---

# Sets

A `set` is an unordered collection of **unique**, hashable items. It answers "is `x` in here?" in O(1) average time and supports the mathematical operations you'd expect — union, intersection, difference and symmetric difference. `frozenset` is the immutable (and therefore hashable) version.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>{<i>a</i>, <i>b</i>} / set(<i>iterable</i>) / set() / {<i>expr</i> for <i>x</i> in <i>it</i>}</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.add(<i>x</i>) / .discard(<i>x</i>) / .remove(<i>x</i>) / .pop()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>a</i> | <i>b</i> / <i>a</i> &amp; <i>b</i> / <i>a</i> - <i>b</i> / <i>a</i> ^ <i>b</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>a</i> &lt;= <i>b</i> / <i>a</i> &lt; <i>b</i> / <i>a</i>.isdisjoint(<i>b</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>frozenset(<i>iterable</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Literal, conversion (duplicates dropped), empty set, or set comprehension. Note `{}` is an empty **dict**, not a set.
- **(2)** Add an item; remove it silently (`discard`) or with `KeyError` if missing (`remove`); `pop` removes an arbitrary item.
- **(3)** Union, intersection, difference, symmetric difference (in one but not both). Each has an in-place form (`|=`, `&=`, `-=`, `^=`) and a method form (`union`, `intersection`, …) that accepts any iterable.
- **(4)** Subset, proper subset, and "no items in common".
- **(5)** An immutable set — can be a dict key or a member of another set.

---

## Explanation

- Sets are backed by a hash table, like dict keys. Membership (`x in s`) hashes `x` and checks one bucket, so it stays fast no matter how big the set is — unlike `x in some_list`, which scans every element.
- Iteration order is **arbitrary** and can differ between runs for strings (hash randomization). Never rely on set order; sort when you need a stable display.
- Items must be hashable: no lists, dicts or regular sets inside a set.

---

## Examples

### 1. Building sets and set operations

```python
backend = {"python", "go", "rust", "sql"}
frontend = {"typescript", "css", "sql"}

print(sorted(backend | frontend))   # union
print(backend & frontend)           # intersection
print(sorted(backend - frontend))   # difference
print(sorted(backend ^ frontend))   # in exactly one

print({"go", "rust"} <= backend)    # subset
print(backend.isdisjoint({"java"}))
print(sorted(backend.union(["c", "go"])))   # methods accept any iterable
```

Output:

```text
['css', 'go', 'python', 'rust', 'sql', 'typescript']
{'sql'}
['go', 'python', 'rust']
['css', 'go', 'python', 'rust', 'typescript']
True
True
['c', 'go', 'python', 'rust', 'sql']
```

### 2. Adding, removing and the empty-set trap

```python
empty = {}
print(type(empty), type(set()))

tags = set()
tags.add("new")
tags.add("new")                 # duplicates ignored
tags.update(["sale", "hot"])
print(len(tags), sorted(tags))

tags.discard("missing")         # no error
tags.remove("missing")
```

Output:

```text
<class 'dict'> <class 'set'>
3 ['hot', 'new', 'sale']
Traceback (most recent call last):
  File "example.py", line 11, in <module>
    tags.remove("missing")
KeyError: 'missing'
```

### 3. Membership speed: set vs list

```python
import timeit

items_list = list(range(100_000))
items_set = set(items_list)

t_list = timeit.timeit(lambda: 99_999 in items_list, number=200)
t_set = timeit.timeit(lambda: 99_999 in items_set, number=200)

print(f"set is faster: {t_set < t_list}")
print(f"roughly {t_list / t_set:,.0f}x" if t_list / t_set > 100 else "small difference")
```

Output:

```text
set is faster: True
roughly 6,424x
```

*(The exact ratio varies by machine and run.)*

### 4. Deduplicating — with and without order

```python
emails = ["b@x.io", "a@x.io", "b@x.io", "c@x.io", "a@x.io"]

print(sorted(set(emails)))            # unique, order lost (so sort)
print(list(dict.fromkeys(emails)))    # unique, first-seen order kept

seen: set[str] = set()
unique = []
for e in emails:                      # explicit version, e.g. to dedupe by a key
    if e not in seen:
        seen.add(e)
        unique.append(e)
print(unique)
```

Output:

```text
['a@x.io', 'b@x.io', 'c@x.io']
['b@x.io', 'a@x.io', 'c@x.io']
['b@x.io', 'a@x.io', 'c@x.io']
```

### 5. `frozenset` as a key

```python
edges = {frozenset({"A", "B"}): 5, frozenset({"B", "C"}): 2}
print(edges[frozenset({"B", "A"})])   # order inside doesn't matter

fs = frozenset([1, 2])
print({fs, frozenset([2, 1])})         # sets of frozensets work
fs.add(3)
```

Output:

```text
5
{frozenset({1, 2})}
Traceback (most recent call last):
  File "example.py", line 6, in <module>
    fs.add(3)
    ^^^^^^
AttributeError: 'frozenset' object has no attribute 'add'
```

---

## Notes / Pitfalls

- **`{}` is a dict.** Write `set()` for an empty set.
- **`set("hello")`** gives the set of characters `{'h', 'e', 'l', 'o'}`, not `{'hello'}`. Use `{"hello"}` for a one-item set.
- **Don't print sets in tests or docs** without sorting — string order can change between runs.
- **Converting just to check membership once is wasteful:** `x in set(big_list)` is O(n) to build. It pays off only when you test many times.
- **Operators need sets on both sides** (`{1} | [2]` is a `TypeError`); the method forms (`s.union([2])`) accept any iterable.

---

## See also

- [Dicts](./03-dicts) — `dict.fromkeys` and hash-table rules for keys
- [Lists](./01-lists) — ordered, allows duplicates
- [The `collections` module](./05-collections-module) — `Counter` when you need counts, not just uniqueness

Next: [The `collections` module](./05-collections-module)
