---
title: "loop"
date: 2026-12-02
description: "Rust's unconditional loop: running until break, returning a value with break, and retry-with-backoff patterns."
tags: [rust, basics, loops]
lang: rust
topic: fundamentals
---

# `loop`

`loop` repeats its body forever until something inside it leaves — a `break`, a `return`, a `?`, or a panic. Because `loop` is an **expression**, `break value` hands a value back to whoever is waiting for it. Use it for retries, event loops, and "search until found" logic where the exit condition lives in the middle of the body.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>loop { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>let <i>x</i> = loop { … break <i>value</i>; … };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>'<i>label</i>: loop { … break '<i>label</i> <i>value</i>; … }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** runs `body` repeatedly. A `loop` with no `break` has type `!` ("never"), so it can be used where any type is expected.
- **(2)** `break value` ends the loop and makes the whole `loop` expression evaluate to `value`. All `break`s in the same loop must produce the same type.
- **(3)** a label lets an inner loop break out of (and return a value from) an outer `loop`; see [`break`, `continue` and labels](./04-break-continue-and-labels).

---

## Explanation

1. Execute the body.
2. If a `break` was hit, exit, producing its value (or `()` if none).
3. If `continue` was hit, or the body finished, go back to step 1.

The compiler understands that code after an infinite `loop` without `break` is unreachable, and that a variable assigned before every `break` is definitely initialized afterwards. That makes `loop` the right tool whenever a `while true` would be tempting — in fact, `while true` triggers a lint telling you to use `loop`.

---

## Examples

### 1. Breaking with a value

Find the first power of two above a threshold. The loop *is* the expression that computes the answer, so no `mut` result variable is needed outside it.

```rust
fn main() {
    let threshold = 1000;
    let mut n = 1u32;

    let first = loop {
        n *= 2;
        if n > threshold {
            break n;
        }
    };

    println!("first power of two > {threshold}: {first}");
}
```

Output:

```text
first power of two > 1000: 1024
```

### 2. A simple state machine

A `loop` with `match` inside is a natural way to drive a state machine; `break` exits when a terminal state is reached.

```rust
#[derive(Debug)]
enum State {
    Idle,
    Running(u32),
    Done,
}

fn main() {
    let mut state = State::Idle;
    loop {
        println!("{state:?}");
        state = match state {
            State::Idle => State::Running(0),
            State::Running(n) if n < 2 => State::Running(n + 1),
            State::Running(_) => State::Done,
            State::Done => break,
        };
    }
}
```

Output:

```text
Idle
Running(0)
Running(1)
Running(2)
Done
```

### 3. Retry with backoff, returning a `Result`

A retry loop counts attempts and breaks with either the success value or the last error. Here a fake "connect" succeeds on the third try.

```rust
fn connect(attempt: u32) -> Result<String, String> {
    if attempt < 3 {
        Err(format!("timeout on attempt {attempt}"))
    } else {
        Ok("connected".to_string())
    }
}

fn main() {
    let max_attempts = 5;
    let mut attempt = 0;
    let mut delay_ms = 100;

    let result = loop {
        attempt += 1;
        match connect(attempt) {
            Ok(conn) => break Ok(conn),
            Err(e) if attempt == max_attempts => break Err(e),
            Err(e) => {
                println!("{e}; retrying in {delay_ms} ms");
                // std::thread::sleep(std::time::Duration::from_millis(delay_ms));
                delay_ms *= 2;
            }
        }
    };

    println!("{result:?} after {attempt} attempts");
}
```

Output:

```text
timeout on attempt 1; retrying in 100 ms
timeout on attempt 2; retrying in 200 ms
Ok("connected") after 3 attempts
```

FlowLens's network pipeline uses the same shape for reconnecting: `loop { connect; read until error; sleep; }`.

### 4. Re-prompting until input is valid

```rust
fn main() {
    let inputs = ["", "abc", "-4", "7"]; // stand-in for lines read from stdin
    let mut i = 0;

    let n: u32 = loop {
        let line = inputs[i];
        i += 1;
        match line.trim().parse() {
            Ok(n) => break n,
            Err(e) => println!("{line:?} is not valid: {e}"),
        }
    };
    println!("got {n}");
}
```

Output:

```text
"" is not valid: cannot parse integer from empty string
"abc" is not valid: invalid digit found in string
"-4" is not valid: invalid digit found in string
got 7
```

---

## Notes / Pitfalls

- **Mismatched `break` types** don't compile: `break 1` in one place and `break "x"` in another gives `error[E0308]: mismatched types`.
- **`break value` only works in `loop`.** `while` and `for` may not run at all, so they always evaluate to `()`.
- **Make the exit reachable.** Every retry loop should have a maximum attempt count or a timeout; an unconditional retry can spin forever on a permanent error.
- **Busy loops burn CPU.** A `loop` that polls something should sleep, block on a channel, or `await` between iterations.

---

## See also

- [`while` and `while let`](./02-while-and-while-let)
- [`break`, `continue` and labels](./04-break-continue-and-labels)
- [Loop pitfalls](./05-loop-pitfalls)
- [`if`, `match` and loops](../control-flow-and-functions/01-if-match-and-loops) — overview of all control flow
- [Panic, `Result` and `?`](../error-handling/01-panic-result-and-the-question-mark)

Next: [`while` and `while let`](./02-while-and-while-let)
