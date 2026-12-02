---
title: "Structs & Methods"
date: 2026-12-02
description: "Defining data with named-field, tuple and unit structs, attaching behaviour with impl blocks, self/&self/&mut self receivers, associated functions and constructors, derives, visibility, and builder methods."
tags: [rust, basics, structs, methods, impl]
lang: rust
topic: fundamentals
---

# Structs & Methods

Rust has no classes. Data lives in **structs**; behaviour is attached separately in **`impl` blocks**; shared behaviour across types comes from **traits** (covered later). There is no inheritance.

---

## 1. Three Kinds of Struct

```rust
// Named fields — the common case
#[derive(Debug, Clone)]
pub struct Candle {
    pub open_time_ms: u64,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub volume: f64,
}

// Tuple struct — fields by position; great for "newtypes"
pub struct Price(pub f64);
pub struct LayerOrder(pub Vec<u8>);

// Unit struct — no data, only behaviour (e.g. a strategy object)
pub struct CandlestickRenderer;
```

Creating and reading:

```rust
let c = Candle { open_time_ms: 0, open: 100.0, high: 105.0, low: 99.0, close: 104.0, volume: 12.5 };
println!("{}", c.close);

let p = Price(97_000.5);
println!("{}", p.0);                 // tuple field by index
```

### Shorthand and update syntax

```rust
fn candle(open_time_ms: u64, price: f64) -> Candle {
    Candle { open_time_ms, open: price, high: price, low: price, close: price, volume: 0.0 }
    //       ^ field init shorthand: same as open_time_ms: open_time_ms
}

let next = Candle { open_time_ms: 60_000, ..c.clone() };   // the rest copied/moved from c
```

---

## 2. Methods with `impl`

```rust
impl Candle {
    // Associated function (no self): a constructor by convention
    pub fn flat(open_time_ms: u64, price: f64) -> Self {
        Self { open_time_ms, open: price, high: price, low: price, close: price, volume: 0.0 }
    }

    // &self: read-only method
    pub fn is_bullish(&self) -> bool {
        self.close >= self.open
    }

    pub fn range(&self) -> f64 {
        self.high - self.low
    }

    // &mut self: mutating method
    pub fn apply_trade(&mut self, price: f64, qty: f64) {
        self.close = price;
        self.high = self.high.max(price);
        self.low = self.low.min(price);
        self.volume += qty;
    }

    // self: consumes the value
    pub fn into_close(self) -> f64 {
        self.close
    }
}

fn main() {
    let mut c = Candle::flat(0, 100.0);       // Type::function for associated fns
    c.apply_trade(101.0, 0.5);                // auto-borrows &mut c
    println!("{} {}", c.is_bullish(), c.range());
    let close = c.into_close();               // c is moved, unusable afterwards
    println!("{close}");
}
```

| Receiver | Means | Like in C++ |
|---|---|---|
| `&self` | borrow immutably | `const` member function |
| `&mut self` | borrow mutably | non-`const` member function |
| `self` | take ownership | `&&`-qualified member / "consume" |
| none | associated function | `static` member function |

`Self` is an alias for the type being implemented. There is no implicit `this`; you always write `self.field`.

There's nothing special about `new` — it is just a naming convention. Types can have several constructors (`new`, `with_config`, `from_candle`, `default`).

---

## 3. Visibility

Everything is **private to its module** by default. `pub` exposes it:

```rust
mod models {
    pub struct Candle {
        pub close: f64,      // readable from outside
        cache: Vec<f64>,     // private: outside code can't construct Candle with literal syntax
    }
    impl Candle {
        pub fn new(close: f64) -> Self { Self { close, cache: Vec::new() } }
    }
}
```

`pub(crate)` makes an item visible inside the current crate only — useful for internals shared between modules but not part of the public API.

---

## 4. Deriving Common Behaviour

```rust
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Tick {
    pub price: f64,
    pub qty: f64,
}

let t = Tick::default();               // price 0.0, qty 0.0
println!("{t:?}");                     // Debug formatting
println!("{:#?}", t);                  // pretty-printed
assert_eq!(t, Tick { price: 0.0, qty: 0.0 });
```

The full list of standard traits is in [Common std Traits](../traits-and-generics/04-common-std-traits).

---

## 5. Builder-Style Methods

Methods that take `self` and return `Self` chain nicely for optional settings:

```rust
pub struct ChartOptions { title: String, show_volume: bool, height: f32 }

impl ChartOptions {
    pub fn new(title: impl Into<String>) -> Self {
        Self { title: title.into(), show_volume: true, height: 400.0 }
    }
    pub fn show_volume(mut self, on: bool) -> Self { self.show_volume = on; self }
    pub fn height(mut self, h: f32) -> Self { self.height = h; self }
}

let opts = ChartOptions::new("BTCUSDT").show_volume(false).height(600.0);
```

egui itself is built this way: `Plot::new("price").height(400.0).show_grid(false)`.

---

## 6. Multiple `impl` Blocks

A type can have many `impl` blocks, even across files in the same crate. Large types often group methods by concern:

```rust
impl TradingApp { /* construction */ }
impl TradingApp { /* history paging */ }
impl eframe::App for TradingApp { /* trait implementation */ }
```

---

## Common Mistakes / Gotchas

- **Calling a `&mut self` method on a non-`mut` binding.** `let c = ...; c.apply_trade(..)` fails; write `let mut c`.
- **Expecting default field values.** Rust has none in struct literals; derive or implement `Default` and use `..Default::default()`.
- **Putting everything behind getters.** Plain `pub` fields are idiomatic for data types; add methods for invariants and computed values.
- **Huge `new` functions with many arguments.** Use a config struct with `Default`, or builder methods.

---

## Where This Shows Up in FlowLens

- `Candle` is a plain data struct with `is_bullish()` and `taker_buy_or_even()` helpers — [Architecture & Event Bus](/projects/flowlens-chart/01-architecture-and-data-flow).
- `TradingApplication::new` / `with_config` / `with_stream_change_handler` show constructors and builder methods — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- Unit structs like `CandlestickVolumeRenderer` carry behaviour only — [Rendering & Navigation](/projects/flowlens-chart/03-rendering-engine-and-navigation).

---

## Next

- [Enums & Pattern Matching](./02-enums-and-pattern-matching)
