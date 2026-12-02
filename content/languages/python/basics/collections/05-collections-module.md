---
title: "The collections module"
date: 2026-12-02
description: "Specialised containers from the standard library: Counter, deque, defaultdict, OrderedDict and ChainMap, plus heapq and bisect for priority queues and sorted lists."
tags: [python, basics, collections]
lang: python
topic: fundamentals
---

# The `collections` module

The built-in `list`, `dict`, `set` and `tuple` cover most needs, but the standard library's `collections` module adds purpose-built containers for common patterns: counting things, fast queues, grouping, layered configuration and more. Two neighbouring modules, `heapq` and `bisect`, add priority queues and binary search on top of plain lists.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>Counter(<i>iterable</i>).most_common(<i>n</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>deque(<i>iterable</i>, maxlen=<i>n</i>).appendleft(<i>x</i>) / .popleft()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>defaultdict(<i>factory</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>OrderedDict().move_to_end(<i>k</i>, last=True) / .popitem(last=True)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>ChainMap(<i>first</i>, <i>second</i>, ...)</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>heapq.heappush(<i>h</i>, <i>x</i>) / heapq.heappop(<i>h</i>) / bisect.insort(<i>xs</i>, <i>x</i>)</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

- **(1)** A dict subclass mapping item → count. Missing items count as `0`.
- **(2)** A double-ended queue with O(1) appends and pops at **both** ends; `maxlen` turns it into a ring buffer.
- **(3)** A dict that calls `factory()` to create values for missing keys.
- **(4)** A dict with extra ordering operations — handy for LRU-style caches.
- **(5)** A single view over several dicts; lookups search them left to right.
- **(6)** Min-heap operations on a plain list, and keeping a list sorted while inserting.

---

## Explanation

| Need | Use |
|---|---|
| Count occurrences, top-N | `Counter` |
| Queue / stack / sliding window | `deque` |
| Group values by key | `defaultdict(list)` |
| Reorder keys, pop oldest | `OrderedDict` |
| Layered lookup (CLI > env > defaults) | `ChainMap` |
| Always get the smallest item next | `heapq` |
| Insert into / search a sorted list | `bisect` |

`list.pop(0)` and `list.insert(0, x)` shift every element (O(n)); `deque.popleft()` and `deque.appendleft(x)` don't. Since regular dicts became ordered in 3.7, `OrderedDict` is only needed for its extra methods and order-sensitive equality.

---

## Examples

### 1. `Counter`

```python
from collections import Counter

words = "the cat and the hat and the bat".split()
counts = Counter(words)

print(counts.most_common(2))
print(counts["the"], counts["dog"])    # missing -> 0, no KeyError
counts.update(["cat", "cat"])
print(counts["cat"])

a = Counter("aabbbc")
b = Counter("abd")
print(a + b)
print(a - b)                           # drops zero/negative counts
print(sum(a.values()), a.total())      # total() is 3.10+
```

Output:

```text
[('the', 3), ('and', 2)]
3 0
3
Counter({'b': 4, 'a': 3, 'c': 1, 'd': 1})
Counter({'b': 2, 'a': 1, 'c': 1})
6 6
```

### 2. `deque` as a queue and a sliding window

```python
from collections import deque

queue = deque(["job1", "job2"])
queue.append("job3")            # enqueue at the right
queue.appendleft("urgent")      # jump the line
print(queue.popleft(), queue.popleft())
print(queue)

recent = deque(maxlen=3)        # keeps only the last 3 items
for reading in [10, 11, 12, 13, 14]:
    recent.append(reading)
    print(list(recent), sum(recent) / len(recent))

d = deque([1, 2, 3, 4])
d.rotate(1)
print(d)
```

Output:

```text
urgent job1
deque(['job2', 'job3'])
[10] 10.0
[10, 11] 10.5
[10, 11, 12] 11.0
[11, 12, 13] 12.0
[12, 13, 14] 13.0
deque([4, 1, 2, 3])
```

### 3. `defaultdict` and `OrderedDict`

```python
from collections import defaultdict, OrderedDict

edges = [("a", "b"), ("a", "c"), ("b", "c")]
graph = defaultdict(set)
for src, dst in edges:
    graph[src].add(dst)
    graph[dst]                      # touch to make sure the node exists
print({k: sorted(v) for k, v in graph.items()})

word_count = defaultdict(int)       # int() == 0
for w in "a b a".split():
    word_count[w] += 1
print(dict(word_count))

lru = OrderedDict(a=1, b=2, c=3)
lru.move_to_end("a")                # mark 'a' as most recently used
print(list(lru))
print(lru.popitem(last=False))      # evict the oldest
```

Output:

```text
{'a': ['b', 'c'], 'b': ['c'], 'c': []}
{'a': 2, 'b': 1}
['b', 'c', 'a']
('b', 2)
```

### 4. `ChainMap` for layered settings

```python
from collections import ChainMap

defaults = {"color": "blue", "size": "M", "debug": False}
env = {"size": "L"}
cli = {"debug": True}

settings = ChainMap(cli, env, defaults)   # first match wins
print(settings["color"], settings["size"], settings["debug"])
settings["color"] = "red"                 # writes go to the first map only
print(cli)
print(dict(settings))
```

Output:

```text
blue L True
{'debug': True, 'color': 'red'}
{'color': 'red', 'size': 'L', 'debug': True}
```

### 5. `heapq` and `bisect` in brief

```python
import heapq
import bisect

tasks = []
heapq.heappush(tasks, (3, "write docs"))
heapq.heappush(tasks, (1, "fix prod bug"))
heapq.heappush(tasks, (2, "review PR"))
while tasks:
    priority, name = heapq.heappop(tasks)   # always the smallest first
    print(priority, name)

print(heapq.nlargest(2, [5, 1, 8, 3]), heapq.nsmallest(2, [5, 1, 8, 3]))

scores = [10, 20, 30, 40]
bisect.insort(scores, 25)                   # insert keeping order
print(scores, bisect.bisect_left(scores, 30))

grades = "FDCBA"
cutoffs = [60, 70, 80, 90]
print([grades[bisect.bisect(cutoffs, s)] for s in [55, 72, 90, 99]])
```

Output:

```text
1 fix prod bug
2 review PR
3 write docs
[8, 5] [1, 3]
[10, 20, 25, 30, 40] 3
['F', 'C', 'A', 'A']
```

---

## Notes / Pitfalls

- **`Counter` subtraction drops non-positive counts**; use `a.subtract(b)` if you need to keep negatives.
- **`deque` indexing in the middle is O(n).** It's built for the ends; use a list for random access.
- **`defaultdict` inserts on read**, which can silently grow the dict. Use `key in d` to test.
- **`heapq` is a min-heap only.** For a max-heap push negated priorities: `heappush(h, (-priority, item))`.
- **Heap tie-breaking compares the next tuple field**, so items must be comparable — add a counter as a tiebreaker if they aren't: `(priority, next(counter), item)`.
- **`bisect` assumes the list is already sorted**; it won't check.

---

## See also

- [Dicts](./03-dicts) — the base that `Counter`, `defaultdict` and `OrderedDict` extend
- [Tuples & unpacking](./02-tuples-and-unpacking) — `namedtuple` also lives in `collections`
- [Generators & `yield`](../functions/05-generators-and-yield) — pairing `deque(maxlen=n)` with streams

Next: [Classes & objects](../classes/01-classes-and-objects)
