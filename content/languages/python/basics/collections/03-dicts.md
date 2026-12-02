---
title: "Dicts"
date: 2026-12-02
description: "Creating and querying Python dictionaries with get and setdefault, merging with update and |, iterating, dict comprehensions, insertion order, and defaultdict."
tags: [python, basics, collections]
lang: python
topic: fundamentals
---

# Dicts

A `dict` maps **keys** to **values** with average O(1) lookup, insertion and deletion. It is the workhorse of Python: JSON objects, keyword arguments, object attributes, caches and counters are all dicts underneath. Keys must be **hashable** (strings, numbers, tuples of hashables, frozensets); values can be anything.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>{<i>k</i>: <i>v</i>, ...} / dict(<i>k</i>=<i>v</i>) / {<i>k</i>: <i>v</i> for <i>x</i> in <i>it</i>}</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>d</i>[<i>k</i>] / <i>d</i>.get(<i>k</i>, <i>default</i>) / <i>k</i> in <i>d</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>d</i>.setdefault(<i>k</i>, <i>default</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>d</i>.update(<i>other</i>) / <i>d1</i> | <i>d2</i> / <i>d1</i> |= <i>d2</i></code>
    <span class="syntax-num">(4) <span class="std-badge">| since 3.9</span></span>
  </div>
  <div class="syntax-row">
    <code><i>d</i>.keys() / .values() / .items() / .pop(<i>k</i>, <i>default</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Literal, keyword constructor, or dict comprehension.
- **(2)** `d[k]` raises `KeyError` when missing; `get` returns `default` (or `None`) instead; `in` checks **keys**.
- **(3)** Returns `d[k]` if present; otherwise inserts `default` and returns it.
- **(4)** Merge another mapping in place, or build a new merged dict. On key conflicts, the **right-hand** side wins.
- **(5)** Live **views** over keys, values and `(key, value)` pairs; `pop` removes and returns a value.

---

## Explanation

- Since Python 3.7, dicts **preserve insertion order**: iteration returns keys in the order they were first added. Updating an existing key keeps its position.
- Iterating a dict directly yields its **keys**. Use `.items()` to get key/value pairs.
- Views reflect later changes to the dict, but you can't add or remove keys while iterating over it (`RuntimeError: dictionary changed size during iteration`). Iterate over `list(d)` if you need to delete.
- `collections.defaultdict(factory)` calls `factory()` to create a value the first time a missing key is accessed — ideal for grouping.

---

## Examples

### 1. Lookup: `[]`, `get` and `in`

```python
ports = {"http": 80, "https": 443}
ports["ssh"] = 22                    # insert
ports["http"] = 8080                 # update keeps original position

print(ports)
print(ports.get("ftp"), ports.get("ftp", 21))
print("ssh" in ports, 22 in ports)   # 'in' checks keys, not values
print(ports.pop("ssh"), len(ports))
print(ports["ftp"])
```

Output:

```text
{'http': 8080, 'https': 443, 'ssh': 22}
None 21
True False
22 2
Traceback (most recent call last):
  File "example.py", line 9, in <module>
    print(ports["ftp"])
          ~~~~~^^^^^^^
KeyError: 'ftp'
```

### 2. Iterating keys, values and items

```python
stock = {"apple": 3, "pear": 0, "plum": 7}

for name in stock:
    print(name, end=" ")
print()

for name, qty in stock.items():
    if qty:
        print(f"{name}={qty}")

print(list(stock.values()), sum(stock.values()))

for name in list(stock):          # copy keys so we can delete safely
    if stock[name] == 0:
        del stock[name]
print(stock)
```

Output:

```text
apple pear plum 
apple=3
plum=7
[3, 0, 7] 10
{'apple': 3, 'plum': 7}
```

### 3. Merging with `update` and `|`

```python
defaults = {"host": "localhost", "port": 8000, "debug": False}
user = {"port": 9000, "debug": True}

config = defaults | user          # new dict, right side wins
print(config)
print(defaults)                   # unchanged

defaults |= {"port": 1}           # in-place merge (same as update)
defaults.update(timeout=30)       # update also takes keywords
print(defaults)

print({**defaults, "host": "0.0.0.0"})   # older unpacking style
```

Output:

```text
{'host': 'localhost', 'port': 9000, 'debug': True}
{'host': 'localhost', 'port': 8000, 'debug': False}
{'host': 'localhost', 'port': 1, 'debug': False, 'timeout': 30}
{'host': '0.0.0.0', 'port': 1, 'debug': False, 'timeout': 30}
```

### 4. Comprehensions, inverting and grouping

```python
from collections import defaultdict

words = ["apple", "avocado", "banana", "blueberry", "cherry"]

lengths = {w: len(w) for w in words if len(w) > 5}
print(lengths)

codes = {"a": 1, "b": 2}
print({v: k for k, v in codes.items()})       # invert a dict

groups: dict[str, list[str]] = {}
for w in words:
    groups.setdefault(w[0], []).append(w)       # setdefault style
print(groups)

by_letter = defaultdict(list)                   # defaultdict style
for w in words:
    by_letter[w[0]].append(w)
print(dict(by_letter))
print(by_letter["z"])                           # missing key -> creates []
print(dict(zip(["x", "y"], [1, 2])))            # build from two sequences
```

Output:

```text
{'avocado': 7, 'banana': 6, 'blueberry': 9, 'cherry': 6}
{1: 'a', 2: 'b'}
{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}
{'a': ['apple', 'avocado'], 'b': ['banana', 'blueberry'], 'c': ['cherry']}
[]
{'x': 1, 'y': 2}
```

---

## Notes / Pitfalls

- **Unhashable keys:** `{[1, 2]: "x"}` raises `TypeError: unhashable type: 'list'`. Use a tuple instead.
- **`1`, `1.0` and `True` are the same key** because they compare equal and hash the same: `{1: "a", True: "b"}` is `{1: 'b'}`.
- **`get` hides typos.** If a key *must* exist, use `d[k]` so a mistake fails loudly instead of quietly returning `None`.
- **`setdefault` always builds the default**, even when the key exists. For expensive defaults use `defaultdict` or an explicit `if k not in d`.
- **Reading a `defaultdict` inserts keys.** Even a lookup like `if by_letter["z"]:` adds `"z"`. Use `in` or `.get` to test without inserting.
- **Insertion order is not sorted order:** use `dict(sorted(d.items()))` to get a key-sorted copy.

---

## See also

- [Sets](./04-sets) — keys without values
- [The `collections` module](./05-collections-module) — `Counter`, `defaultdict`, `ChainMap`
- [Tuples & unpacking](./02-tuples-and-unpacking) — tuples as composite keys

Next: [Sets](./04-sets)
