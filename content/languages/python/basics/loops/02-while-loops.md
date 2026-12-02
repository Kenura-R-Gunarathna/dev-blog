---
title: "while loops"
date: 2026-12-02
description: "Repeating code while a condition holds, infinite loops with break, sentinel loops with the walrus operator, and retry/backoff patterns."
tags: [python, basics, loops]
lang: python
topic: fundamentals
---

# `while` loops

`while` repeats its body as long as a condition is truthy. Use it when the number of iterations isn't known in advance — waiting for input, retrying an operation, consuming a queue, or running an algorithm until it converges. When you *are* walking over a collection or a known count, prefer `for`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>while <i>condition</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>body</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>while True:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>&nbsp;&nbsp;&nbsp;&nbsp;if <i>done</i>: break</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>while (<i>item</i> := <i>get_next</i>()) is not None:</code>
    <span class="syntax-num">(3) <span class="std-badge">since 3.8</span></span>
  </div>
  <div class="syntax-row">
    <code>while <i>condition</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;...<br>else:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>no_break_body</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** `condition` is evaluated **before** every pass, using normal [truthiness](../variables-and-types/03-bool-none-and-truthiness). If it's falsy at the start, the body never runs.
- **(2)** The "loop and a half": an infinite loop with an exit check in the middle. Python's replacement for `do … while`.
- **(3)** Assign and test in one expression — reads a value, stops at a sentinel.
- **(4)** The `else` block runs if the loop ended because the condition became false, **not** via `break` (see [loop `else`](./04-break-continue-and-loop-else)).

---

## Explanation

1. Evaluate `condition`.
2. If falsy, leave the loop (running `else`, if present).
3. Run the body. `continue` jumps back to step 1; `break` leaves immediately, skipping `else`.
4. Go to step 1.

Something inside the body must eventually make the condition false (or `break`), otherwise the loop runs forever. Press <kbd>Ctrl</kbd>+<kbd>C</kbd> to interrupt a runaway loop; it raises `KeyboardInterrupt`.

Python has **no `do … while`**. When the body must run at least once, use `while True:` with a `break` at the bottom.

---

## Examples

### 1. Condition-controlled loop

```python
n = 27
steps = 0
while n != 1:                      # Collatz sequence
    n = n // 2 if n % 2 == 0 else 3 * n + 1
    steps += 1
print(f"reached 1 after {steps} steps")

balance, years = 1000.0, 0
while balance < 2000:
    balance *= 1.07
    years += 1
print(years, round(balance, 2))
```

Output:

```text
reached 1 after 111 steps
11 2104.85
```

### 2. Consuming a collection until empty

```python
tasks = ["build", "test", "deploy"]
while tasks:                       # empty list is falsy
    task = tasks.pop(0)
    print("running", task)
print("queue empty:", tasks)
```

Output:

```text
running build
running test
running deploy
queue empty: []
```

For real queues use `collections.deque.popleft()` — `list.pop(0)` is O(n).

### 3. Loop and a half (do-while style)

```python
responses = iter(["", "maybe", "yes"])   # stands in for input()
while True:
    answer = next(responses)
    print(f"got {answer!r}")
    if answer in {"yes", "no"}:
        break
    print("please answer yes or no")
print("final:", answer)
```

Output:

```text
got ''
please answer yes or no
got 'maybe'
please answer yes or no
got 'yes'
final: yes
```

### 4. Sentinel loops with `:=`

```python
import io

stream = io.BytesIO(b"abcdefghij")
while chunk := stream.read(4):     # b"" is falsy -> stop at EOF
    print(chunk)

stack = [1, 2, 3]
while (top := stack.pop() if stack else None) is not None:
    print("popped", top)
```

Output:

```text
b'abcd'
b'efgh'
b'ij'
popped 3
popped 2
popped 1
```

### 5. Retry with backoff and a limit

```python
def flaky_call(attempt: int) -> bool:
    return attempt >= 4              # pretend the server recovers on try 4


for max_attempts in (5, 3):
    attempt, delay = 0, 0.1
    while attempt < max_attempts:
        attempt += 1
        ok = flaky_call(attempt)
        print(f"attempt {attempt}: {'ok' if ok else 'failed'}")
        if ok:
            break
        delay *= 2                   # time.sleep(delay) in real code
    else:
        print(f"giving up after {attempt} attempts (last delay {delay:.1f}s)")
    print("---")
```

Output:

```text
attempt 1: failed
attempt 2: failed
attempt 3: failed
attempt 4: ok
---
attempt 1: failed
attempt 2: failed
attempt 3: failed
giving up after 3 attempts (last delay 0.8s)
---
```

Always cap retries; an unbounded `while True` around a network call can hang forever.

---

## Notes / Pitfalls

- **Forgetting to update the condition variable** is the classic infinite loop — especially when a `continue` skips the line that increments a counter.
- **Floating-point conditions:** `while x != 1.0: x += 0.1` never stops; use `<` or `math.isclose`.
- **Busy-waiting** (`while not ready: pass`) burns a CPU core. Sleep, or use `threading.Event.wait()` / `asyncio` primitives.
- **Prefer `for` for counting.** `i = 0; while i < n: ...; i += 1` is longer and easier to get wrong than `for i in range(n)`.
- **Mutating the list you test** (`while items:` + `pop`) is fine; mutating a list you `for`-loop over is not — see [loop pitfalls](./06-loop-pitfalls).

---

## See also

- [`for` and `range`](./01-for-and-range)
- [`break`, `continue` and loop `else`](./04-break-continue-and-loop-else)
- [Operators](../program-structure/05-operators) — the walrus operator `:=`

## Official reference

- [The `while` statement](https://docs.python.org/3/reference/compound_stmts.html#the-while-statement)
- [`collections.deque`](https://docs.python.org/3/library/collections.html#collections.deque)

Next: [`enumerate`, `zip` and itertools](./03-enumerate-zip-and-itertools)
