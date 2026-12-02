---
title: "Modules, Crates & Visibility"
date: 2026-12-02
description: "How Rust code is organised: packages, crates (lib and bin), modules in files and folders, pub and pub(crate) visibility, use paths with crate/self/super, re-exports with pub use, and the prelude."
tags: [rust, basics, modules, crates, visibility]
lang: rust
topic: fundamentals
---

# Modules, Crates & Visibility

---

## 1. Vocabulary

| Term | Meaning |
|---|---|
| **Package** | A folder with a `Cargo.toml`. Builds one or more crates. |
| **Crate** | A unit of compilation: a **library** (`src/lib.rs`) or a **binary** (`src/main.rs`, `src/bin/*.rs`). |
| **Module** | A namespace inside a crate (`mod name`). Forms a tree rooted at `lib.rs`/`main.rs`. |
| **Path** | How you name an item: `crate::models::Candle`, `std::collections::HashMap`. |

A package can contain one library crate and any number of binaries. FlowLens's chart package has both: `src/lib.rs` (the chart library, also compiled to wasm) and `src/main.rs` (the desktop app), and `main.rs` uses the library by its crate name:

```rust
// src/main.rs
use chart::{AppConfig, Candle, MarketEvent, TradingApplication};
```

---

## 2. Declaring Modules

Three equivalent ways to write module `candles`:

```rust
// (a) inline, in lib.rs
mod candles {
    pub fn count() -> usize { 0 }
}

// (b) lib.rs says `mod candles;` and the body lives in src/candles.rs

// (c) lib.rs says `mod candles;` and the body lives in src/candles/mod.rs
//     (or src/candles.rs + a src/candles/ folder for its children — the newer style)
```

Sub-modules are declared inside their parent:

```text
src/
├── lib.rs              pub mod candles; pub mod rules; pub mod structure_lab; ...
├── candles/
│   ├── mod.rs          pub mod talib; pub mod pairs; pub mod view; ...
│   ├── talib.rs
│   ├── pairs.rs
│   └── view.rs
├── rules/
│   ├── mod.rs          pub mod footprint_rules; pub mod volume_profile_rules;
│   └── ...
└── main.rs
```

> [!NOTE]
> A file is **not** part of the build just because it exists. If no `mod x;` declares it, Cargo ignores it — a common surprise for people coming from languages that glob source folders.

---

## 3. Visibility

Everything is **private by default** — visible only inside its own module and that module's children.

```rust
pub mod depth {
    pub struct MarketDepthEngine {
        pub bin_usd: f64,             // public field
        p98_depth: f64,               // private field: only code in `depth` can touch it
    }

    impl MarketDepthEngine {
        pub fn new() -> Self { Self { bin_usd: 50.0, p98_depth: 0.0 } }
        fn recompute(&mut self) {}    // private helper
    }

    pub(crate) fn internal_helper() {}   // visible anywhere in this crate, not to users of the crate
    pub(super) fn parent_only() {}        // visible to the parent module
}
```

| Modifier | Visible to |
|---|---|
| (none) | this module and its children |
| `pub(super)` | the parent module |
| `pub(crate)` | the whole crate |
| `pub` | everyone, including other crates |

- `pub struct` does **not** make fields public — each field needs its own `pub`. A struct with private fields can only be built inside its module (use a constructor), which is how you protect invariants.
- `pub enum` makes all variants public.

---

## 4. `use` and Paths

```rust
use std::collections::{BTreeMap, HashMap};       // several items from one path
use std::sync::{Arc, OnceLock, RwLock};
use eframe::egui::{self, Color32};                // `self` imports the module itself too
use crate::models::Candle;                        // absolute path from this crate's root
use super::Ohlcv;                                 // the parent module
use crate::structure_lab::{fractal_masks, fractal_pivots};
use std::io::Result as IoResult;                  // rename on import

fn f() {
    let m = std::collections::HashMap::<u8, u8>::new();   // or use a full path inline
}
```

Conventions: import **types** directly (`HashMap`), import **functions** via their module (`mem::swap`, `thread::spawn`) so call sites show where they come from.

### Re-exports: shaping your public API

A large crate can have deep internal modules but a flat public surface:

```rust
// lib.rs
pub mod rules;
pub use rules::*;                 // users write chart::FootprintCandle, not chart::rules::footprint_rules::FootprintCandle

pub mod events { pub enum MarketEvent { /* ... */ } }
pub use events::*;
```

`use super::*;` at the top of a child module (common in `mod tests`) pulls in everything from the parent, including private items.

---

## 5. The Prelude

Some names are always in scope without `use`: `Vec`, `String`, `Option`/`Some`/`None`, `Result`/`Ok`/`Err`, `Box`, `Clone`, `Copy`, `Iterator`, `ToString`, `Into`/`From`, `Drop`, `Fn*`... That's the standard prelude. Many crates offer their own: `use wasm_bindgen::prelude::*;`.

---

## 6. Organising a Growing Crate

- One module per concept (`structure_lab`, `time_tools`, `liq_heatmap`), not per kind of item (avoid `structs.rs`, `functions.rs`).
- Keep pure logic in modules with no UI dependency — they're easy to test and to reuse (FlowLens's `time_tools` calendar maths has no egui in it).
- Put platform-specific modules behind `#[cfg(...)]`:

```rust
#[cfg(not(target_arch = "wasm32"))]
pub mod rules_host;              // native only (uses Extism)
```

- Tests live in a child module `#[cfg(test)] mod tests { use super::*; ... }`, so they can see private items.
- When a single file gets enormous (FlowLens's `lib.rs` is 14k lines), split it along the existing `pub mod` boundaries into files — moving `pub mod config { ... }` into `src/config.rs` changes no paths at all.

## Common Mistakes

- Creating `src/foo.rs` and forgetting `mod foo;` in the parent.
- `error[E0603]: struct ... is private` — add `pub` (and remember fields need it separately).
- Mixing `crate::` and relative paths inconsistently; prefer `crate::` for anything not in the immediate parent.

## Next

- [Cargo: Dependencies, Features & Workspaces](./02-cargo-dependencies-features-and-workspaces)
