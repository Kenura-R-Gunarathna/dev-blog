---
title: "Traits"
date: 2026-12-02
description: "Traits as Rust's way to share behaviour: defining and implementing them, default methods, associated types and constants, supertraits, the orphan rule, and how traits compare to C++ abstract classes, Go interfaces and Python protocols."
tags: [rust, basics, traits, interfaces, polymorphism]
lang: rust
topic: fundamentals
---

# Traits

A **trait** names a set of methods a type can provide. It's Rust's answer to interfaces:

| Language | Closest concept | Key difference in Rust |
|---|---|---|
| C++ | abstract base class / C++20 concept | no inheritance of data; used both statically (like concepts) and dynamically (like virtual) |
| Go | interface | implementation is **explicit** (`impl Trait for Type`), not structural |
| Python | `Protocol` / ABC | checked at compile time |

---

## 1. Define and Implement

```rust
pub trait Indicator {
    /// Short label for the legend
    fn name(&self) -> String;

    /// One value per candle (NaN where not enough data yet)
    fn compute(&self, closes: &[f64]) -> Vec<f64>;
}

pub struct Sma { pub period: usize }

impl Indicator for Sma {
    fn name(&self) -> String { format!("SMA {}", self.period) }

    fn compute(&self, closes: &[f64]) -> Vec<f64> {
        let mut out = vec![f64::NAN; closes.len()];
        for i in self.period.saturating_sub(1)..closes.len() {
            let w = &closes[i + 1 - self.period..=i];
            out[i] = w.iter().sum::<f64>() / self.period as f64;
        }
        out
    }
}

pub struct Ema { pub period: usize }

impl Indicator for Ema {
    fn name(&self) -> String { format!("EMA {}", self.period) }
    fn compute(&self, closes: &[f64]) -> Vec<f64> {
        let alpha = 2.0 / (self.period as f64 + 1.0);
        let mut ema = closes.first().copied().unwrap_or(0.0);
        closes.iter().map(|&c| { ema = c * alpha + ema * (1.0 - alpha); ema }).collect()
    }
}
```

Missing a method is a compile error:

```text
error[E0046]: not all trait items implemented, missing: `compute`
 --> src/lib.rs:20:1
   |
6  |     fn compute(&self, closes: &[f64]) -> Vec<f64>;
   |     ---------------------------------------------- `compute` from trait
...
20 | impl Indicator for Ema {
   | ^^^^^^^^^^^^^^^^^^^^^^ missing `compute` in implementation
```

To call trait methods, the trait must be **in scope** (`use crate::Indicator;`) — a common "method not found" surprise.

---

## 2. Default Methods

A trait can provide method bodies that implementors may override:

```rust
pub trait Indicator {
    fn name(&self) -> String;
    fn compute(&self, closes: &[f64]) -> Vec<f64>;

    /// Default: the last computed value
    fn latest(&self, closes: &[f64]) -> Option<f64> {
        self.compute(closes).last().copied().filter(|v| v.is_finite())
    }

    /// Opt-in hook that does nothing unless overridden
    fn shift_x(&mut self, _by: f64) {}
}
```

Defaults let you grow a trait without breaking every implementor.

---

## 3. Associated Types and Constants

Some traits have a type "slot" each implementor fills in. `Iterator` is the classic one:

```rust
pub trait Iterator {
    type Item;                                    // associated type
    fn next(&mut self) -> Option<Self::Item>;
}

struct Countdown(u32);

impl Iterator for Countdown {
    type Item = u32;
    fn next(&mut self) -> Option<u32> {
        if self.0 == 0 { None } else { self.0 -= 1; Some(self.0 + 1) }
    }
}

for n in Countdown(3) { println!("{n}"); }   // 3 2 1 — and all iterator adapters work too
```

Associated constants work the same way:

```rust
trait Timeframe { const MS: u64; }
struct M1;
impl Timeframe for M1 { const MS: u64 = 60_000; }
```

---

## 4. Supertraits

A trait can require another:

```rust
use std::fmt::Display;

trait Labeled: Display {                 // anything Labeled must also be Display
    fn badge(&self) -> String { format!("[{self}]") }
}
```

`Send + Sync` as supertraits is common for things stored in shared registries:

```rust
pub trait CustomDrawingAlgorithm: Send + Sync {
    fn id(&self) -> &str;
    fn evaluate(&self, closes: &[f64]) -> Vec<(f64, f64)>;
}
```

---

## 5. Implementing Traits for Types You Don't Own

You can implement **your** trait for **any** type, including std types:

```rust
pub trait EguiInspect {
    fn inspect(&self, label: &str) -> String;
}

impl EguiInspect for f64 {
    fn inspect(&self, label: &str) -> String { format!("{label}: {self:.4}") }
}
impl EguiInspect for bool {
    fn inspect(&self, label: &str) -> String { format!("{label}: {}", if *self { "on" } else { "off" }) }
}
```

And **std** traits for **your** types (`impl Display for Candle`). What you can't do is implement a foreign trait for a foreign type (`impl Display for Vec<f64>`) — the **orphan rule**:

```text
error[E0117]: only traits defined in the current crate can be implemented for types defined outside of the crate
```

Workaround: wrap it in a newtype, `struct Prices(Vec<f64>);`, then `impl Display for Prices`.

---

## 6. Using Traits: Static or Dynamic

Two ways to write code that accepts "anything that is an `Indicator`":

```rust
// Static dispatch: compiled separately for each concrete type (like C++ templates)
fn print_latest(ind: &impl Indicator, closes: &[f64]) {
    println!("{}: {:?}", ind.name(), ind.latest(closes));
}

// Dynamic dispatch: one compiled function, method looked up at runtime (like virtual)
fn print_all(inds: &[Box<dyn Indicator>], closes: &[f64]) {
    for ind in inds { println!("{}: {:?}", ind.name(), ind.latest(closes)); }
}
```

These are the subjects of the next two pages: [Generics & Trait Bounds](./02-generics-and-trait-bounds) and [Trait Objects & `dyn`](./03-trait-objects-and-dyn).

---

## Common Mistakes / Gotchas

- **"no method named `x` found"** for a trait method → the trait isn't imported (`use path::Trait;`).
- **Designing deep trait hierarchies** like class trees. Prefer small traits composed with `+`.
- **Putting data in traits.** Traits have no fields; require a getter method if needed.
- **Default method calling an overridden one** works as you'd hope (dispatch goes to the override) — but defaults can't access fields directly.

---

## Where This Shows Up in FlowLens

- `ChartRenderer` (one impl per chart type) and `CustomDrawingAlgorithm` (a `Send + Sync` supertrait, a default `shift_x`) — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- `EguiInspect` is implemented for `f64`, `bool`, `Color32`, `Candle` and `Theme` — [Immediate Mode & the eframe App Loop](/languages/rust/egui/01-immediate-mode-and-eframe-app).
- `eframe::App` is a trait the whole chart implements with one `update` method — same page.

---

## Next

- [Generics & Trait Bounds](./02-generics-and-trait-bounds)
