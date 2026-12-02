---
title: "Enums & Pattern Matching"
date: 2026-12-02
description: "Rust enums as tagged unions that carry data, exhaustive match, destructuring, guards, bindings, if let / let else / while let, and matches! — with comparisons to C++ std::variant and Go/Python switch."
tags: [rust, basics, enums, pattern-matching, match]
lang: rust
topic: fundamentals
---

# Enums & Pattern Matching

A Rust `enum` is a **tagged union**: a value is exactly one of several variants, and each variant can carry its own data. Think C++ `std::variant` with names and first-class syntax, or a sealed class hierarchy without inheritance. `match` takes it apart, and the compiler checks you handled every case.

---

## 1. Simple and Data-Carrying Variants

```rust
// Like a C enum
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Side { Bid, Ask }

// Variants with different payloads
#[derive(Debug)]
enum MarketEvent {
    Clear,                                         // unit variant
    Tick(f64),                                     // tuple variant
    Trade { price: f64, qty: f64, buy: bool },     // struct variant
    Batch(Vec<f64>),
}

let e = MarketEvent::Trade { price: 97_000.0, qty: 0.25, buy: true };
```

Each variant is a constructor; `MarketEvent::Tick` is even a function `fn(f64) -> MarketEvent`, so `prices.into_iter().map(MarketEvent::Tick)` works.

The enum's size is its largest variant plus a tag. If one variant is huge and rare, `Box` it to keep the others small: `Snapshot(Box<BigSnapshot>)`.

---

## 2. `match` Is Exhaustive

```rust
fn describe(e: &MarketEvent) -> String {
    match e {
        MarketEvent::Clear => "clear".to_string(),
        MarketEvent::Tick(p) => format!("tick at {p}"),
        MarketEvent::Trade { price, qty, buy: true } => format!("buy {qty} @ {price}"),
        MarketEvent::Trade { price, qty, .. } => format!("sell {qty} @ {price}"),
        MarketEvent::Batch(v) if v.is_empty() => "empty batch".into(),
        MarketEvent::Batch(v) => format!("{} prices", v.len()),
    }
}
```

Forget a variant and you get:

```text
error[E0004]: non-exhaustive patterns: `&MarketEvent::Batch(_)` not covered
 --> src/main.rs:2:11
  |
2 |     match e {
  |           ^ pattern `&MarketEvent::Batch(_)` not covered
```

That's the killer feature: add a variant, and the compiler lists every `match` that needs updating.

`match` is an **expression**: every arm returns a value of the same type.

---

## 3. Pattern Syntax Cheat Sheet

| Pattern | Matches |
|---|---|
| `42`, `"m"`, `Side::Bid` | a literal / constant / variant |
| `x` | anything, binding it to `x` |
| `_` | anything, ignored |
| `1..=9`, `'a'..='z'` | inclusive ranges |
| `A \| B` | either pattern |
| `Some(x)`, `Trade { price, .. }` | destructure, `..` ignores the rest |
| `(a, b)`, `[first, .., last]` | tuples and slices |
| `ref x` / `&x` | bind by reference / dereference |
| `n @ 1..=9` | bind *and* test |
| `x if x > 0.0` | a guard (extra condition) |

```rust
fn unit_ms(unit: &str) -> Option<u64> {
    match unit {
        "m" => Some(60_000),
        "h" => Some(3_600_000),
        "d" | "D" => Some(86_400_000),
        _ => None,
    }
}

fn step(candles: &[u64]) -> u64 {
    match candles {
        [.., a, b] => b - a,       // at least two elements
        _ => 0,
    }
}
```

---

## 4. Shorter Forms

### `if let` — one pattern, ignore the rest

```rust
if let MarketEvent::Tick(p) = e {
    println!("tick {p}");
}
```

### `let ... else` — bind or bail

```rust
fn parse_level(raw: &[String; 2]) -> Option<(f64, f64)> {
    let Ok(price) = raw[0].parse::<f64>() else { return None };
    let Ok(qty) = raw[1].parse::<f64>() else { return None };
    Some((price, qty))
}
```

The `else` branch must diverge (`return`, `continue`, `break`, `panic!`).

### `while let` — loop while a pattern matches

```rust
while let Ok(event) = receiver.try_recv() {
    handle(event);
}
```

### `matches!` — a boolean test

```rust
let is_trade = matches!(e, MarketEvent::Trade { .. });
let is_bid = matches!(side, Side::Bid);
```

---

## 5. Methods on Enums

Enums get `impl` blocks like structs:

```rust
impl Side {
    pub const fn opposite(self) -> Self {
        match self { Side::Bid => Side::Ask, Side::Ask => Side::Bid }
    }
    pub fn label(&self) -> &'static str {
        match self { Side::Bid => "Bid", Side::Ask => "Ask" }
    }
}
```

Converting a number or string from outside (JS, JSON, a config file) into an enum is a `match` with a fallback:

```rust
fn chart_type(n: u8) -> ChartType {
    match n { 1 => ChartType::Footprint, 2 => ChartType::Cvd, _ => ChartType::Candlestick }
}
```

---

## 6. Enums vs Booleans vs Strings

A field like `is_buyer_maker: bool` is easy to read backwards. An enum names the meaning, and costs nothing (`size_of::<Side>() == 1`):

```rust
enum AggressiveSide { Buy, Sell }   // instead of a confusing bool
```

Likewise prefer `enum Timeframe { M1, M5, H1 }` over passing `"1m"` strings deep into your code — convert once at the edge.

---

## Common Mistakes / Gotchas

- **Using `_ =>` too eagerly.** A wildcard arm silences the exhaustiveness check, so new variants slip through unhandled. List variants explicitly where it matters.
- **Matching on `e` when you meant `&e`.** `match e` on an owned value moves data-carrying fields out. Match on a reference (`match &e`) to just inspect.
- **Shadowing by accident.** In `match x { MAX => ... }`, if `MAX` isn't an in-scope constant it becomes a catch-all binding (the compiler warns: "unreachable pattern").
- **Giant enums with huge variants.** Box the big payloads.

---

## Where This Shows Up in FlowLens

- `MarketEvent`, ~70 variants, is the chart's entire input API — [Architecture & Event Bus](/projects/flowlens-chart/01-architecture-and-data-flow).
- `BookSide`/`AggressiveSide` replace bools at zero cost — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- `ChartType` and `FootprintMode` select renderers with nested matches — [Rendering & Navigation](/projects/flowlens-chart/03-rendering-engine-and-navigation).

---

## Next

- [Option & Result](./03-option-and-result-types)
