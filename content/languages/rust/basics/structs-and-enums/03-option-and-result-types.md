---
title: "Option & Result"
date: 2026-12-02
description: "Rust's replacements for null and exceptions: Option<T> and Result<T, E> as ordinary enums, and the combinators (map, and_then, unwrap_or, ok_or, ok, filter, take) that make working with them concise."
tags: [rust, basics, option, result, error-handling]
lang: rust
topic: fundamentals
---

# Option & Result

Rust has **no null** and **no exceptions**. Two ordinary enums from the standard library take their place:

```rust
enum Option<T> { Some(T), None }          // a value that may be absent
enum Result<T, E> { Ok(T), Err(E) }       // an operation that may fail
```

Because they are types, the compiler forces you to deal with absence and failure before you can touch the value inside.

| Situation | Go | Python | C++ | Rust |
|---|---|---|---|---|
| maybe a value | `*T`, `nil` | `None` | `std::optional<T>` | `Option<T>` |
| may fail | `(T, error)` | exceptions | exceptions / `std::expected` | `Result<T, E>` |

---

## 1. Option

```rust
fn best_bid(bids: &[f64]) -> Option<f64> {
    bids.iter().copied().fold(None, |best, p| match best {
        Some(b) if b >= p => Some(b),
        _ => Some(p),
    })
}

fn main() {
    match best_bid(&[97_000.0, 97_001.5]) {
        Some(p) => println!("best bid {p}"),
        None => println!("empty book"),
    }
}
```

You cannot use an `Option<f64>` as an `f64`:

```text
error[E0369]: cannot add `{float}` to `Option<f64>`
 --> src/main.rs:3:20
  |
3 |     let x = best + 1.0;
  |             ---- ^ --- {float}
  |             |
  |             Option<f64>
```

Many std methods return `Option`: `v.first()`, `v.last()`, `v.get(i)`, `map.get(&k)`, `s.find(':')`, `iter.next()`, `x.checked_sub(y)`.

---

## 2. Result

```rust
fn parse_price(s: &str) -> Result<f64, std::num::ParseFloatError> {
    s.parse::<f64>()
}

fn main() {
    match parse_price("97000.5") {
        Ok(p) => println!("price {p}"),
        Err(e) => eprintln!("bad price: {e}"),
    }
}
```

Ignoring a `Result` triggers a warning, because it's marked `#[must_use]`:

```text
warning: unused `Result` that must be used
  |
4 |     tx.send(event);
  |     ^^^^^^^^^^^^^^
  = note: this `Result` may be an `Err` variant, which should be handled
```

When you genuinely don't care, say so explicitly: `let _ = tx.send(event);`.

---

## 3. Combinators

Matching every time gets verbose. These methods cover most cases:

| Method | On | Does |
|---|---|---|
| `unwrap_or(v)` | both | value or a default |
| `unwrap_or_else(f)` | both | value or a computed default (lazy) |
| `unwrap_or_default()` | both | value or `T::default()` |
| `map(f)` | both | transform the inner value |
| `and_then(f)` | both | chain another fallible step |
| `ok_or(e)` / `ok_or_else(f)` | Option | `Option` → `Result` |
| `ok()` | Result | `Result` → `Option` (drop the error) |
| `map_err(f)` | Result | transform the error |
| `filter(p)` | Option | keep only if predicate holds |
| `or_else(f)` | both | try an alternative |
| `is_some_and(p)` | Option | test without unwrapping |
| `take()` | Option | move out, leave `None` |
| `as_ref()` / `as_mut()` | both | `&Option<T>` → `Option<&T>` |

```rust
// Parse a field that may be a string or a number in JSON
fn json_f64(v: &serde_json::Value) -> Option<f64> {
    v.as_str().and_then(|s| s.parse().ok()).or_else(|| v.as_f64())
}

// Fallback for a missing optional field
let taker_buy = row.get(9)
    .and_then(|v| v.as_str())
    .and_then(|s| s.parse::<f64>().ok())
    .unwrap_or(volume * 0.5);

// Option -> Result with context
let mid = book.mid_price().ok_or("order book is empty")?;

// Test without unwrapping
let over_axis = hover_pos.is_some_and(|p| axis_rect.contains(p));
```

---

## 4. `unwrap` and `expect`

```rust
let n: u32 = "42".parse().unwrap();                     // panics on Err
let cfg = load().expect("config.json must be valid");   // panics with your message
```

These **crash the program** on `None`/`Err`. Fine for tests, prototypes, and states that truly can't happen (document why in the `expect` message). Not fine for network input, user input, or files.

---

## 5. Option in Structs: Absent ≠ Zero

```rust
struct Candle {
    close: f64,
    taker_buy: Option<f64>,     // None = the exchange didn't send it
}
```

`Option<f64>` makes "unknown" unmistakable. `0.0` would claim "no buying at all" — a different, wrong statement. (Floats offer a second choice, `NaN`, but `Option` makes the compiler enforce the check.)

`Option<Box<T>>`, `Option<&T>` and `Option` of most enums cost **no extra space** — Rust stores `None` in an otherwise invalid bit pattern (the "niche").

---

## 6. Converting Between Them with `?`

Inside a function returning `Option`, `?` on an `Option` returns `None` early; inside one returning `Result`, `?` on a `Result` returns the `Err` early:

```rust
fn timeframe_ms(tf: &str) -> Option<u64> {
    let (digits, unit) = tf.split_at(tf.len().checked_sub(1)?);
    let n: u64 = digits.parse().ok()?;
    let unit_ms = match unit { "m" => 60_000, "h" => 3_600_000, _ => return None };
    Some(n * unit_ms)
}
```

`?` is covered fully in [Panic, Result & the `?` Operator](../error-handling/01-panic-result-and-the-question-mark).

---

## Common Mistakes / Gotchas

- **`unwrap()` on input data.** Use `?`, `unwrap_or`, or `let ... else`.
- **`unwrap_or(expensive())`** evaluates `expensive()` every time. Use `unwrap_or_else(|| expensive())`.
- **`if x.is_some() { x.unwrap() }`.** Write `if let Some(v) = x` instead.
- **`Option<Option<T>>` / `Result<Option<T>, E>` confusion.** Both are legitimate ("lookup may fail, and may find nothing"); `.transpose()` swaps them, `.flatten()` merges nested options.

---

## Where This Shows Up in FlowLens

- `tokio::time::timeout(..)` around a request gives `Result<Result<T, E>, Elapsed>` — three cases matched explicitly — [Resilient WebSocket Pipeline](/languages/rust/tokio/01-resilient-websocket-pipeline).
- The Extism host returns `Option` at every step so a missing module degrades gracefully — [Hosting a C++ Rules Engine](/languages/rust/extism/01-hosting-wasm-plugins).
- Read-and-clear slots use `Option::take()` — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).

---

## Next

- [Panic, Result & the `?` Operator](../error-handling/01-panic-result-and-the-question-mark)
