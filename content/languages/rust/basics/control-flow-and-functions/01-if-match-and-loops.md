---
title: "if, match & Loops"
date: 2026-12-02
description: "Rust control flow as expressions: if/else that returns values, loop/while/for with labels and break values, ranges, match with guards and bindings, if let, while let, and let-else for flat early returns."
tags: [rust, basics, control-flow, match, loops]
lang: rust
topic: fundamentals
---

# `if`, `match` & Loops

The big idea: in Rust, `if`, `match` and `loop` are **expressions** — they produce values. That removes the need for a ternary operator and many temporary `mut` variables.

---

## 1. `if` / `else`

```rust
let change = close - open;
if change > 0.0 {
    println!("up");
} else if change < 0.0 {
    println!("down");
} else {
    println!("flat");
}
```

- The condition must be a `bool` — no truthiness (`if count {}` doesn't compile).
- No parentheses needed around the condition; braces are always required.

### `if` as an expression (Rust's ternary)

```rust
let color = if candle.is_bullish() { theme.bullish } else { theme.bearish };
let sign = if change >= 0.0 { "+" } else { "" };
```

Both branches must have the same type:

```text
error[E0308]: `if` and `else` have incompatible types
```

---

## 2. Loops

### `loop` — forever, until `break`

```rust
let mut attempts = 0;
let result = loop {
    attempts += 1;
    if try_connect() { break attempts; }   // break can carry a value out of the loop
};
```

The reconnect loop in FlowLens's network pipeline is a plain `loop { connect; read until error; sleep 2s }`.

### `while`

```rust
let mut va_cum = poc_volume;
while va_cum < target && (lo > 0 || hi + 1 < n) {
    // expand the value area one level at a time
}
```

### `for` over anything iterable

```rust
for i in 0..5 { }                 // 0,1,2,3,4         (end exclusive)
for i in 0..=5 { }                // 0..5 inclusive
for i in (0..5).rev() { }         // 4,3,2,1,0
for i in (0..100).step_by(10) { } // 0,10,...,90

for candle in &candles { }                  // borrow each element (&Candle)
for candle in &mut candles { candle.close_price *= 1.0; }   // mutable borrow
for candle in candles { }                   // consumes the Vec (moves each element out)

for (i, candle) in candles.iter().enumerate() { let x = i as f64; }
```

The `&` / `&mut` / nothing choice is about ownership — explained in [Ownership & Moves](../ownership-and-borrowing/01-ownership-and-moves).

### Labels: break out of nested loops

```rust
'outer: for row in 0..rows {
    for col in 0..cols {
        if grid[row][col] == target {
            break 'outer;        // leaves both loops
        }
        if skip(col) { continue 'outer; }
    }
}
```

---

## 3. `match`

`match` compares a value against **patterns**, top to bottom, and must be **exhaustive** (every possible value handled):

```rust
let unit_ms = match unit {
    "m" => 60_000,
    "h" => 3_600_000,
    "d" => 86_400_000,
    _ => return None,          // `_` matches anything else
};
```

Pattern features:

```rust
match n {
    0 => "none",
    1 | 2 => "few",                     // or-patterns
    3..=9 => "some",                    // inclusive range
    x if x % 100 == 0 => "round",       // guard: extra condition
    _ => "many",
}

match (bid, ask) {                      // match on a tuple
    (Some(b), Some(a)) => Some((b + a) * 0.5),
    (Some(b), None) => Some(b),
    (None, Some(a)) => Some(a),
    (None, None) => None,
}

match event {
    MarketEvent::LiveCandleTick(c) => handle(c),                     // bind inner data
    MarketEvent::GoToTime { time_ms } => go_to(time_ms),            // struct-variant fields
    MarketEvent::FitTimeRange { from_ms, .. } => start_at(from_ms), // `..` ignores the rest
    _ => {}
}

match candles {                          // slice patterns
    [] => 0,
    [only] => only.open_time_milliseconds,
    [.., prev, last] => last.open_time_milliseconds - prev.open_time_milliseconds,
}

match value {
    n @ 1..=12 => println!("month {n}"),  // `@` binds the matched value
    _ => {}
}
```

Exhaustiveness is a feature: add a new enum variant and the compiler points at every `match` that doesn't handle it yet (unless it has a `_` arm — so avoid `_` on your own enums when you want that safety).

```text
error[E0004]: non-exhaustive patterns: `ChartType::OpenInterest` not covered
```

`matches!` is the boolean shortcut: `matches!(side, BookSide::Bid)`.

---

## 4. `if let`, `while let`, `let ... else`

When you care about **one** pattern, `match` is verbose. These are the shortcuts:

```rust
// if let: run a block only when the pattern matches
if let Some(last) = candles.last() {
    println!("{}", last.close_price);
}

// if let ... else
if let Ok(n) = text.parse::<u32>() { use_it(n) } else { warn() }

// chains of conditions on several Options: match on a tuple
if let (Some(first), Some(last)) = (candles.first(), candles.last()) { }

// while let: loop as long as the pattern matches
while let Ok(event) = receiver.try_recv() {
    apply(event);
}

// let-else: bind or leave (the else block must diverge: return/break/continue/panic)
let Some(step_ms) = timeframe_ms(&tf) else {
    eprintln!("unrecognised timeframe {tf}");
    return;
};
// step_ms is usable here, unwrapped
```

`let ... else` keeps the happy path un-indented — FlowLens uses it constantly when parsing exchange data:

```rust
for row in rows {
    let Ok(row) = row else { continue };
    let Some(price) = parse_price(&row) else { continue };
    book.update_level(side, price, qty);
}
```

---

## 5. Early Return and `?`

Inside a function, `return` exits early; the last expression without `;` is the return value:

```rust
fn mid_price(bid: Option<f64>, ask: Option<f64>) -> Option<f64> {
    let b = bid?;          // `?` on Option: return None if it's None
    let a = ask?;
    Some((b + a) * 0.5)    // final expression = return value
}
```

`?` works the same way on `Result` (returning the error) — covered in [Error Handling](../error-handling/01-panic-result-and-the-question-mark).

---

## Common Mistakes

- Writing `if x = 5` (assignment) — doesn't compile, good. Use `==`.
- Forgetting `match` arms must all return the same type.
- Using `for i in 0..v.len()` + `v[i]` where `for x in &v` or `.iter().enumerate()` is clearer and avoids bounds checks.
- `while let Some(x) = vec.pop()` empties the vec from the back — intended? Use `for x in vec.drain(..)` for front-to-back.

## Next

- [Functions & Closures](./02-functions-and-closures)
