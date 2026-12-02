---
title: "Common std Traits"
date: 2026-12-02
description: "The standard-library traits every Rust type should know about — Debug, Display, Clone, Copy, PartialEq/Eq, PartialOrd/Ord, Hash, Default, From/Into, TryFrom, AsRef, Deref, Iterator, Drop, Send and Sync — what each means, when to derive, and when to implement by hand."
tags: [rust, basics, traits, std, derive]
lang: rust
topic: fundamentals
---

# Common std Traits

Much of Rust's convenience comes from a handful of standard traits. Implement them and your type works with `println!`, `==`, `HashMap`, `sort`, `?`, `for` loops and threads.

| Trait | Gives you | Derive? |
|---|---|---|
| `Debug` | `{:?}` formatting | ✅ almost always |
| `Display` | `{}` formatting, `.to_string()` | ❌ write by hand |
| `Clone` | `.clone()` | ✅ |
| `Copy` | implicit bitwise copy | ✅ small plain types only |
| `PartialEq` / `Eq` | `==`, `!=` | ✅ |
| `PartialOrd` / `Ord` | `<`, `>`, `.sort()`, `BTreeMap` keys | ✅ |
| `Hash` | `HashMap` / `HashSet` keys | ✅ (with `Eq`) |
| `Default` | `T::default()`, `..Default::default()` | ✅ or by hand |
| `From` / `Into` | conversions, `?` error conversion | ❌ by hand |
| `Iterator` | `for` loops and adapters | ❌ by hand |
| `Drop` | cleanup when going out of scope | ❌ by hand |
| `Send` / `Sync` | crossing / sharing between threads | automatic |

---

## 1. `Debug` and `Display`

```rust
use std::fmt;

#[derive(Debug)]
struct Candle { time_ms: u64, close: f64 }

impl fmt::Display for Candle {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} @ {:.2}", self.time_ms, self.close)
    }
}

let c = Candle { time_ms: 60_000, close: 97_000.5 };
println!("{c:?}");      // Candle { time_ms: 60000, close: 97000.5 }
println!("{c:#?}");     // pretty, multi-line
println!("{c}");        // 60000 @ 97000.50
let s = c.to_string();  // via Display
```

`Debug` is for developers, `Display` is for users. Derive `Debug` on nearly everything; write `Display` only when a type has an obvious human form.

---

## 2. `Clone` and `Copy`

```rust
#[derive(Clone, Copy, Debug, PartialEq)]
struct Tick { price: f64, qty: f64 }   // all fields Copy → whole struct can be Copy

#[derive(Clone, Debug)]
struct Book { bids: Vec<Tick> }          // has a Vec → Clone only
```

`Copy` requires `Clone`, and a type can be `Copy` only if all fields are and it has no `Drop`. Making a type `Copy` changes semantics (assignments no longer move), so do it only for small value types.

---

## 3. Equality and Ordering

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
enum Timeframe { M1, M5, M15, H1 }       // ordering follows declaration order

assert!(Timeframe::M1 < Timeframe::H1);
let mut tfs = vec![Timeframe::H1, Timeframe::M1];
tfs.sort();
```

| Trait | Law | Why the "Partial" versions exist |
|---|---|---|
| `PartialEq` | `==` | `f64::NAN != f64::NAN` |
| `Eq` | `x == x` always | marker: required for `HashMap` keys |
| `PartialOrd` | `<` may be undefined | `NAN < 1.0` and `NAN > 1.0` are both false |
| `Ord` | total order | required by `sort()`, `BTreeMap` keys, `max()` |

So `f64` is `PartialEq + PartialOrd` only. To sort floats:

```rust
let mut prices = vec![3.0, 1.0, 2.0];
prices.sort_by(|a, b| a.total_cmp(b));   // total order, NaN placed consistently
```

---

## 4. `Hash`

```rust
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct StreamKey { symbol: String, tf: Timeframe }

let mut subs: HashMap<StreamKey, usize> = HashMap::new();
subs.insert(StreamKey { symbol: "BTCUSDT".into(), tf: Timeframe::M1 }, 1);
```

Rule: if `a == b` then `hash(a) == hash(b)`. Derive both together, or implement both by hand consistently. Floats aren't `Hash`; hash `x.to_bits()` if you must.

---

## 5. `Default`

```rust
#[derive(Debug, Clone, Default)]
struct IndicatorConfig { show_price_ma: bool, period: usize }   // false, 0

#[derive(Debug, Clone)]
struct ViewportConfig { min_visible: f64, max_visible: f64 }

impl Default for ViewportConfig {                 // custom defaults by hand
    fn default() -> Self { Self { min_visible: 10.0, max_visible: 5_000.0 } }
}

let v = ViewportConfig { max_visible: 2_000.0, ..Default::default() };
```

For enums, mark one variant: `#[derive(Default)] enum Mode { #[default] Candles, Footprint }`.

---

## 6. `From` / `Into` and `TryFrom`

Implement `From`; you get `Into` for free:

```rust
#[derive(Debug, Clone, Copy)]
enum BookSide { Bid, Ask }

impl From<bool> for BookSide {
    fn from(is_bid: bool) -> Self { if is_bid { BookSide::Bid } else { BookSide::Ask } }
}

let a = BookSide::from(true);
let b: BookSide = false.into();
```

`From` also powers `?` error conversion ([custom errors](../error-handling/02-custom-errors-thiserror-anyhow)). For conversions that can fail, use `TryFrom`:

```rust
impl TryFrom<&str> for Timeframe {
    type Error = String;
    fn try_from(s: &str) -> Result<Self, Self::Error> {
        match s { "1m" => Ok(Self::M1), "5m" => Ok(Self::M5), "1h" => Ok(Self::H1), _ => Err(format!("bad timeframe {s:?}")) }
    }
}
let tf = Timeframe::try_from("5m")?;
```

Related: `AsRef<str>` (cheap borrow-as), `Deref` (smart pointers like `Box`, `String` → `str`), `FromStr` (powers `"42".parse::<T>()`).

---

## 7. `Iterator` and `IntoIterator`

Implementing `next()` unlocks ~70 adapter methods (`map`, `filter`, `sum`, `collect`, ...):

```rust
struct Bars { next_ms: u64, end_ms: u64, step: u64 }

impl Iterator for Bars {
    type Item = u64;
    fn next(&mut self) -> Option<u64> {
        (self.next_ms < self.end_ms).then(|| { let t = self.next_ms; self.next_ms += self.step; t })
    }
}

let n = Bars { next_ms: 0, end_ms: 300_000, step: 60_000 }.count();   // 5
```

`IntoIterator` is what `for x in thing` calls; `Vec<T>`, `&Vec<T>` and `&mut Vec<T>` each implement it differently (by value, by `&`, by `&mut`).

---

## 8. `Drop`

```rust
struct Timer { label: &'static str, start: std::time::Instant }

impl Drop for Timer {
    fn drop(&mut self) {
        println!("{} took {:?}", self.label, self.start.elapsed());
    }
}

fn work() {
    let _t = Timer { label: "work", start: std::time::Instant::now() };
    // ... prints when `_t` goes out of scope, even on early return
}
```

You can't call `x.drop()` directly; use `drop(x)` to end a value early. Note `let _ = Timer{..}` drops **immediately** (the `_` pattern doesn't bind) while `let _t = ..` lives to the end of scope.

---

## 9. `Send` and `Sync`

Auto traits the compiler implements for you when all fields allow it:

| Trait | Meaning | Not implemented by |
|---|---|---|
| `Send` | can be **moved** to another thread | `Rc<T>`, raw pointers |
| `Sync` | `&T` can be **shared** between threads | `Cell`, `RefCell`, `Rc<T>` |

`thread::spawn`/`tokio::spawn` require `Send`; `Arc<T>` requires `T: Send + Sync` to be sendable. Swap `Rc` → `Arc` and `RefCell` → `Mutex`/`RwLock` when data must cross threads.

```text
error[E0277]: `Rc<String>` cannot be sent between threads safely
```

---

## Common Mistakes / Gotchas

- **Deriving `Copy` on a type that should move** (a handle, a large struct). Moves are a feature.
- **`#[derive(PartialEq)]` and then using it as a `HashMap` key** — also needs `Eq + Hash`.
- **Hand-writing `PartialEq` but deriving `Hash`** — they can disagree; keep both derived or both manual.
- **`let _ = guard;`** drops a lock guard immediately. Use `let _guard = ..`.

---

## Where This Shows Up in FlowLens

- `BookSide` implements `From<bool>` both ways and is checked to be 1 byte — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- `HeatmapTextureCache` implements `Debug` by hand because a GPU texture handle has no useful debug form — [Custom Painting](/languages/rust/egui/03-custom-painting-meshes-and-textures).
- The config tree is all `#[derive(Clone, Debug, Default)]` — [Architecture & Event Bus](/projects/flowlens-chart/01-architecture-and-data-flow).

---

## Next

- [Collections: Vec, HashMap & BTreeMap](../collections-and-iterators/01-vec-hashmap-and-btreemap)
