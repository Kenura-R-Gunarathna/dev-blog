---
title: "Generators & yield"
date: 2026-12-02
description: "Writing lazy generator functions with yield, how generators keep state, delegating with yield from, send() in brief, and building pipelines with itertools."
tags: [python, basics, functions]
lang: python
topic: fundamentals
---

# Generators & `yield`

A **generator function** is any function that contains `yield`. Calling it doesn't run the body — it returns a **generator object**, an iterator that runs the body step by step, pausing at each `yield` and resuming where it left off on the next `next()` call. Generators produce values **lazily**, one at a time, so they can process huge files or infinite sequences in constant memory.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>def <i>gen</i>(...): ... yield <i>value</i> ...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>(<i>expr</i> for <i>item</i> in <i>iterable</i> if <i>cond</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>yield from <i>iterable</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>received</i> = yield <i>value</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** A generator function. Annotate it as `Iterator[T]` (or `Generator[Yield, Send, Return]`) from `collections.abc`.
- **(2)** A **generator expression** — like a list comprehension in parentheses, but lazy.
- **(3)** Yields every item from another iterable (or sub-generator) in turn.
- **(4)** `yield` is also an expression: it evaluates to whatever the caller passes in with `gen.send(x)`.

---

## Explanation

1. Calling `gen()` creates a generator object; no code in the body has run yet.
2. `next(g)` runs the body until the next `yield`, hands back the yielded value, and **freezes** the function — local variables and the current position are kept.
3. The following `next(g)` resumes right after that `yield`.
4. When the body finishes (or hits `return`), the generator raises `StopIteration`. A `for` loop catches this for you and simply ends.
5. A generator can be iterated **once**. To loop again, call the generator function again.

---

## Examples

### 1. Pausing and resuming

```python
def countdown(n: int):
    print("starting")
    while n > 0:
        yield n
        n -= 1
    print("done")

g = countdown(3)
print(g)           # nothing printed yet: body hasn't started
print(next(g))
print(next(g))
for value in g:    # continues from where it paused
    print("loop:", value)
```

Output:

```text
<generator object countdown at 0x...>
starting
3
2
loop: 1
done
```

*(The address after `0x` varies per run.)*

### 2. Exhausting a generator

```python
def two():
    yield 1
    yield 2

g = two()
print(list(g))
print(list(g))     # already exhausted
next(g)
```

Output:

```text
[1, 2]
[]
Traceback (most recent call last):
  File "example.py", line 8, in <module>
    next(g)
StopIteration
```

### 3. Lazy pipelines and memory

Each stage pulls one item at a time from the previous stage, so no intermediate lists are built.

```python
import sys
from collections.abc import Iterator

def read_lines(lines: list[str]) -> Iterator[str]:
    for line in lines:
        yield line.strip()

def non_comments(lines: Iterator[str]) -> Iterator[str]:
    return (ln for ln in lines if ln and not ln.startswith("#"))

def parse(lines: Iterator[str]) -> Iterator[tuple[str, int]]:
    for ln in lines:
        key, _, value = ln.partition("=")
        yield key.strip(), int(value)

raw = ["# config", "width = 80", "", "height=24", "# end"]
print(dict(parse(non_comments(read_lines(raw)))))

squares_list = [n * n for n in range(1_000_000)]
squares_gen = (n * n for n in range(1_000_000))
print(sys.getsizeof(squares_list) > 1_000_000, sys.getsizeof(squares_gen) < 500)
print(sum(squares_gen))
```

Output:

```text
{'width': 80, 'height': 24}
True True
333332833333500000
```

### 4. `yield from` and infinite generators with `itertools`

```python
import itertools

def flatten(nested):
    for item in nested:
        if isinstance(item, list):
            yield from flatten(item)     # delegate to a recursive sub-generator
        else:
            yield item

print(list(flatten([1, [2, [3, 4]], 5])))

def naturals():
    n = 0
    while True:          # infinite — safe because it's lazy
        yield n
        n += 1

evens = (n for n in naturals() if n % 2 == 0)
print(list(itertools.islice(evens, 5)))
print(list(itertools.takewhile(lambda n: n < 4, naturals())))
print(list(itertools.batched("abcdefg", 3)))     # 3.12+
```

Output:

```text
[1, 2, 3, 4, 5]
[0, 2, 4, 6, 8]
[0, 1, 2, 3]
[('a', 'b', 'c'), ('d', 'e', 'f'), ('g',)]
```

### 5. Sending values in (briefly)

`send()` resumes the generator *and* makes the paused `yield` expression evaluate to the sent value. You must prime the generator with `next()` first.

```python
def running_average():
    total, count, average = 0.0, 0, None
    while True:
        value = yield average
        total += value
        count += 1
        average = total / count

avg = running_average()
next(avg)                 # advance to the first yield
print(avg.send(10))
print(avg.send(20))
print(avg.send(60))
```

Output:

```text
10.0
15.0
30.0
```

---

## Notes / Pitfalls

- **One pass only.** Passing a generator to two consumers (e.g. `sum(g)` then `max(g)`) gives the second one nothing. Materialize with `list(g)` if you need it twice.
- **`len()` doesn't work** on generators — they don't know their length until exhausted.
- **Parentheses can be dropped** when a generator expression is the only argument: `sum(x * x for x in xs)`.
- **Laziness delays errors.** An exception in a pipeline stage only surfaces when that item is pulled, possibly far from where the generator was created.
- **`itertools.batched`** needs Python 3.12+; on older versions use `islice` in a loop.
- **`send()` is niche** in modern code; `async`/`await` replaced most coroutine-style generator uses.

---

## See also

- [Lambdas & higher-order functions](./03-lambdas-and-higher-order-functions) — `map` and `filter` are lazy too
- [Lists](../collections/01-lists) — when you do want everything in memory
- [The `collections` module](../collections/05-collections-module) — `deque(maxlen=n)` for sliding windows over a stream

Next: [Lists](../collections/01-lists)
