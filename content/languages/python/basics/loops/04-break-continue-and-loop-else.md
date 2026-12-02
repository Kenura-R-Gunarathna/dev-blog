---
title: "break, continue and loop else"
date: 2026-12-02
description: "Leaving a loop early with break, skipping an iteration with continue, using the for/while else clause for search loops, and escaping nested loops."
tags: [python, basics, loops]
lang: python
topic: fundamentals
---

# `break`, `continue` and loop `else`

`break` stops the innermost loop immediately; `continue` skips the rest of the current iteration and moves on to the next one. Python also has an unusual **`else` clause on loops**: it runs only when the loop finishes **without** hitting `break` — perfect for "search, and do something if not found".

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for <i>x</i> in <i>items</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;if <i>cond</i>: break</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for <i>x</i> in <i>items</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;if <i>cond</i>: continue<br>&nbsp;&nbsp;&nbsp;&nbsp;...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for <i>x</i> in <i>items</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>else:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>runs if no break</i></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** `break` exits the **innermost** enclosing `for` or `while`. Execution continues after the loop (skipping any `else`).
- **(2)** `continue` jumps straight to the next iteration (`for` fetches the next item; `while` re-tests its condition).
- **(3)** The `else` block runs when the loop ends **normally** — the iterable was exhausted, or the `while` condition became false — including when the loop ran zero times.

---

## Explanation

Read loop `else` as **"no break"**:

```text
for item in items:
    if matches(item):
        handle(item)
        break          ──► skips else
else:
    not_found()        ◄── reached only if the loop never broke
```

Without it, you need a flag variable (`found = False … if not found:`). The clause is the same for `while`.

`break` and `continue` only affect the loop they're **directly inside**. Python has no labelled break; to exit several nested loops, move them into a function and `return`, or use `for … else` cleverly (example 4).

Inside a `try` / `finally` block, `break` and `continue` still run the `finally` clause before leaving.

---

## Examples

### 1. `break` — stop at the first match

```python
readings = [12, 15, 11, -1, 18, 20]
for i, value in enumerate(readings):
    if value < 0:
        print(f"sensor error at index {i}, stopping")
        break
    print("ok", value)
```

Output:

```text
ok 12
ok 15
ok 11
sensor error at index 3, stopping
```

### 2. `continue` — skip what you don't want

```python
lines = ["# config", "host = db", "", "port = 5432", "  # disabled"]
for line in lines:
    line = line.strip()
    if not line or line.startswith("#"):
        continue                      # guard clause instead of deep nesting
    key, _, value = line.partition("=")
    print(f"{key.strip()!r} -> {value.strip()!r}")
```

Output:

```text
'host' -> 'db'
'port' -> '5432'
```

Using `continue` as an early "guard" keeps the main logic at one indentation level.

### 3. `for … else` — search with a not-found branch

```python
def find_divisor(n: int) -> None:
    for d in range(2, int(n ** 0.5) + 1):
        if n % d == 0:
            print(f"{n} = {d} x {n // d}")
            break
    else:
        print(f"{n} is prime")


for n in (91, 97, 2):
    find_divisor(n)
```

Output:

```text
91 = 7 x 13
97 is prime
2 is prime
```

For `n = 2` the range is empty, the loop body never runs, and `else` still fires.

### 4. Breaking out of nested loops

```python
grid = [[1, 2, 3], [4, 99, 6], [7, 8, 9]]


def find(grid: list[list[int]], target: int) -> tuple[int, int] | None:
    for r, row in enumerate(grid):
        for c, value in enumerate(row):
            if value == target:
                return r, c           # return exits both loops at once
    return None


print(find(grid, 99), find(grid, 5))

for r, row in enumerate(grid):        # the for/else trick, no function
    for c, value in enumerate(row):
        if value == 99:
            break
    else:
        continue                      # inner loop didn't break: next row
    break                             # inner loop broke: stop outer too
print("found at", r, c)
```

Output:

```text
(1, 1) None
found at 1 1
```

The function version is much easier to read — prefer it.

### 5. `while … else` and `finally`

```python
attempts = 0
while attempts < 3:
    attempts += 1
    try:
        if attempts == 2:
            continue
        print("attempt", attempts)
    finally:
        print("  cleanup", attempts)
else:
    print("loop finished without break")
```

Output:

```text
attempt 1
  cleanup 1
  cleanup 2
attempt 3
  cleanup 3
loop finished without break
```

---

## Notes / Pitfalls

- **Loop `else` is not "if the loop was empty".** It runs after *every* normal completion; it's skipped only by `break` (or `return`/exceptions).
- **Indentation decides ownership.** An `else` aligned with `if` belongs to the `if`; aligned with `for`, it belongs to the loop. Double-check after refactoring.
- **`continue` in a `while` can skip your increment**, causing an infinite loop — update counters before `continue`.
- **Don't overuse loop `else`.** Many readers find it surprising; a short comment like `# no break` helps, and `any()` / `next(..., default)` often express searches better.
- **`break` inside a comprehension is impossible** — use a plain loop or `itertools.takewhile`.

---

## See also

- [`for` and `range`](./01-for-and-range) · [`while` loops](./02-while-loops)
- [Bool, None and truthiness](../variables-and-types/03-bool-none-and-truthiness) — `any()` for simple searches
- [Loop pitfalls](./06-loop-pitfalls)

## Official reference

- [`break` and `continue` statements, and `else` clauses on loops](https://docs.python.org/3/tutorial/controlflow.html#break-and-continue-statements)
- [`itertools.takewhile`](https://docs.python.org/3/library/itertools.html#itertools.takewhile)

Next: [Comprehensions and generator expressions](./05-comprehensions-and-generator-expressions)
