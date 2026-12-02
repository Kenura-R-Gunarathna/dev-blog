---
title: "Generics & Trait Bounds"
date: 2026-12-02
description: "Writing code once for many types: generic functions, structs and impls, trait bounds and where clauses, impl Trait in argument and return position, closures as generic parameters, const generics, and monomorphization."
tags: [rust, basics, generics, traits, monomorphization]
lang: rust
topic: fundamentals
---

# Generics & Trait Bounds

**Generics** let one piece of code work for many types. Unlike C++ templates, Rust checks a generic function **once, against its declared bounds** — not per instantiation — so errors point at your signature, not 40 lines deep into a template expansion.

---

## 1. Generic Functions

```rust
fn largest<T: PartialOrd + Copy>(items: &[T]) -> Option<T> {
    let mut best = *items.first()?;
    for &x in items {
        if x > best { best = x; }
    }
    Some(best)
}

fn main() {
    println!("{:?}", largest(&[3, 9, 2]));          // T = i32
    println!("{:?}", largest(&[1.5, 0.2]));         // T = f64
}
```

`T: PartialOrd + Copy` is a **trait bound**: "T can be any type that can be compared and copied". Without it, the body can't use `>`:

```text
error[E0369]: binary operation `>` cannot be applied to type `T`
 --> src/main.rs:4:14
  |
4 |         if x > best { best = x; }
  |            - ^ ---- T
  |            |
  |            T
help: consider restricting type parameter `T` with trait `PartialOrd`
  |
1 | fn largest<T: std::cmp::PartialOrd>(items: &[T]) -> Option<T> {
  |             ++++++++++++++++++++++
```

---

## 2. `where` Clauses

Long bounds read better after the signature:

```rust
use std::fmt::Display;
use std::hash::Hash;
use std::collections::HashMap;

fn count_by<T, K>(items: &[T], key: impl Fn(&T) -> K) -> HashMap<K, usize>
where
    K: Eq + Hash + Display,
{
    let mut counts = HashMap::new();
    for item in items {
        *counts.entry(key(item)).or_insert(0) += 1;
    }
    counts
}
```

---

## 3. `impl Trait`

### In argument position — shorthand for a generic

```rust
fn print_all(items: impl IntoIterator<Item = f64>) {
    for x in items { println!("{x}"); }
}
// same as: fn print_all<I: IntoIterator<Item = f64>>(items: I)

print_all(vec![1.0, 2.0]);
print_all([3.0, 4.0]);
print_all((0..3).map(|i| i as f64));
```

Common in constructors to accept both `&str` and `String`:

```rust
fn new(title: impl Into<String>) -> Self { Self { title: title.into() } }
```

### In return position — "some concrete type I won't name"

```rust
fn closes(candles: &[Candle]) -> impl Iterator<Item = f64> + '_ {
    candles.iter().map(|c| c.close)
}
```

Iterator chains and closures have unnameable types; `impl Trait` returns them without boxing. The function must return **one** concrete type on every path (otherwise use `Box<dyn Trait>`).

---

## 4. Closures Are Generic Parameters

Each closure has its own anonymous type implementing one of three traits:

| Trait | Closure may | Called |
|---|---|---|
| `Fn` | read captured values | many times, even concurrently |
| `FnMut` | mutate captured values | many times, one at a time |
| `FnOnce` | consume captured values | once |

```rust
fn retry<F: FnMut() -> Result<u32, String>>(mut attempt: F, times: usize) -> Result<u32, String> {
    let mut last = Err("never tried".to_string());
    for _ in 0..times {
        last = attempt();
        if last.is_ok() { break; }
    }
    last
}

let mut calls = 0;
let r = retry(|| { calls += 1; if calls < 3 { Err("busy".into()) } else { Ok(calls) } }, 5);
```

egui is built on this: `ui.horizontal(|ui| { ... })` takes `impl FnOnce(&mut Ui) -> R`.

---

## 5. Generic Structs and `impl` Blocks

```rust
#[derive(Debug)]
pub struct Ring<T> {
    items: Vec<T>,
    cap: usize,
}

impl<T> Ring<T> {
    pub fn new(cap: usize) -> Self { Self { items: Vec::with_capacity(cap), cap } }
    pub fn push(&mut self, x: T) {
        if self.items.len() == self.cap { self.items.remove(0); }
        self.items.push(x);
    }
    pub fn latest(&self) -> Option<&T> { self.items.last() }
}

// Methods only for some T
impl Ring<f64> {
    pub fn mean(&self) -> f64 { self.items.iter().sum::<f64>() / self.items.len().max(1) as f64 }
}

let mut r: Ring<f64> = Ring::new(3);
r.push(1.0); r.push(2.0);
println!("{}", r.mean());
```

You can also add methods conditionally with bounds: `impl<T: Display> Ring<T> { fn render(&self) -> String { ... } }`.

---

## 6. Const Generics

Types can be parameterized by **values**, typically array sizes:

```rust
fn average<const N: usize>(window: [f64; N]) -> f64 {
    window.iter().sum::<f64>() / N as f64
}

let a = average([1.0, 2.0, 3.0]);          // N = 3 inferred
```

---

## 7. Turbofish: Telling the Compiler `T`

When inference can't work it out, specify the type with `::<>`:

```rust
let n = "42".parse::<u64>()?;
let v = (0..5).collect::<Vec<_>>();
let ok = Ok::<_, reqwest::Error>((a, b));
```

---

## 8. Monomorphization

The compiler generates a separate copy of each generic function for every concrete type used (like C++ templates). Result: **zero-cost** — `largest::<i32>` is as fast as a hand-written `i32` version. Trade-off: more types → bigger binaries and longer compiles. When that matters (wasm size), consider [trait objects](./03-trait-objects-and-dyn).

---

## Common Mistakes / Gotchas

- **Bounds on the struct definition** (`struct Ring<T: Clone>`) force every user to repeat them. Put bounds on the `impl` or functions that need them.
- **Returning different types from `impl Trait`.** All paths must return the same concrete type.
- **Asking for `FnMut`/`FnOnce` when `Fn` would do** (or vice versa). Take the most permissive trait the body allows: `FnOnce` if called once.
- **Over-generic code.** If a function is only used with `f64`, take `f64`.

---

## Where This Shows Up in FlowLens

- `with_stream_change_handler(handler: impl Fn(&str, &str) + 'static)` — a generic closure parameter, stored as a trait object — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- `show_card(.., add_contents: impl FnOnce(&mut egui::Ui))` and egui's `ui.collapsing(.., |ui| ..)` — [Immediate Mode & the eframe App Loop](/languages/rust/egui/01-immediate-mode-and-eframe-app).
- Turbofish in `serde_json::from_str::<AnalyticsSnapshot>(..)` and `Ok::<_, reqwest::Error>` — [serde JSON patterns](/languages/rust/serde/01-json-patterns-for-real-apis).

---

## Next

- [Trait Objects & `dyn`](./03-trait-objects-and-dyn)
