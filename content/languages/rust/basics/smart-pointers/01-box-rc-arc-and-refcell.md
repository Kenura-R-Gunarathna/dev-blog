---
title: "Smart Pointers: Box, Rc, Arc & RefCell"
date: 2026-12-02
description: "When a single owner isn't enough: Box for heap allocation and trait objects, Rc and Arc for shared ownership, Cell and RefCell for interior mutability, Mutex and RwLock for thread-safe mutation, Weak references, and a decision table for picking one."
tags: [rust, basics, smart-pointers, box, rc, arc, refcell]
lang: rust
topic: fundamentals
---

# Smart Pointers: `Box`, `Rc`, `Arc` & `RefCell`

Ownership says every value has **one owner**, and borrowing says you get **either many readers or one writer**. Smart pointers are the tools for when those rules are too tight for your data's shape — they move some checks to runtime or allow shared ownership, explicitly.

| Type | Gives you | Thread-safe? | Cost |
|---|---|---|---|
| `Box<T>` | One owner, value on the heap | if `T` is | one allocation |
| `Rc<T>` | Many owners (shared, read-only) | ❌ | refcount (non-atomic) |
| `Arc<T>` | Many owners across threads | ✅ | atomic refcount |
| `Cell<T>` | Mutate a `Copy` value through `&` | ❌ | none |
| `RefCell<T>` | Mutate through `&`, borrow rules checked **at runtime** | ❌ | a borrow flag |
| `Mutex<T>` / `RwLock<T>` | Mutate through `&` across threads | ✅ | a lock |
| `Weak<T>` | Non-owning pointer to an `Rc`/`Arc` value | — | — |

Common combos: `Rc<RefCell<T>>` (shared + mutable, one thread), `Arc<Mutex<T>>` / `Arc<RwLock<T>>` (shared + mutable, many threads).

---

## 1. `Box<T>`: Heap Allocation, One Owner

```rust
let b: Box<[f32]> = vec![0.0; 1_000_000].into_boxed_slice();   // big data on the heap
```

You need `Box` for three things:

**Trait objects** — values of different concrete types behind one interface:

```rust
let renderer: Box<dyn ChartRenderer> = match chart_type {
    ChartType::Candlestick => Box::new(CandlestickVolumeRenderer),
    ChartType::Cvd => Box::new(CvdRenderer),
    // ...
};
let handler: Box<dyn Fn(&str, &str)> = Box::new(|s, tf| println!("{s} {tf}"));
```

**Recursive types** — a type can't contain itself directly (infinite size), but it can contain a `Box` of itself:

```rust
enum Expr { Num(f64), Add(Box<Expr>, Box<Expr>) }
```

**Keeping an enum small** — an enum is as big as its largest variant; boxing a rare, large payload shrinks all the others:

```rust
enum MarketEvent {
    LiveCandleTick(Candle),                       // small and frequent
    SetAnalyticsSnapshot(Box<AnalyticsSnapshot>), // large and rare
}
```

`Box<T>` dereferences to `T` automatically (`*b`, method calls) and frees the heap memory when dropped.

---

## 2. `Rc<T>`: Shared Ownership (Single Thread)

```rust
use std::rc::Rc;

let theme = Rc::new(Theme::default());
let a = Rc::clone(&theme);      // +1 owner — cheap, copies a pointer, NOT the Theme
let b = theme.clone();          // same thing
println!("{}", Rc::strong_count(&theme));   // 3
// Theme is freed when the last Rc is dropped
```

`Rc` gives **shared read-only** access. Write `Rc::clone(&x)` rather than `x.clone()` when you want readers to see "this is a cheap pointer copy".

---

## 3. `Arc<T>`: Shared Ownership Across Threads

Identical API, atomic reference count — required whenever the shared value crosses a thread (or Tokio task):

```rust
use std::sync::Arc;

let candles_axis = Arc::new(candles.clone());
let for_labels = Arc::clone(&candles_axis);
let formatter = move |i: usize| time_label(&for_labels, i);   // closure owns one Arc
```

Using `Rc` across threads is a compile error, not a runtime bug:

```text
error[E0277]: `Rc<Theme>` cannot be sent between threads safely
```

---

## 4. Interior Mutability: `Cell` and `RefCell`

Sometimes you have only `&T` but must change something inside (a cache, a counter, a graph node). `RefCell` moves the borrow rules from compile time to runtime:

```rust
use std::cell::{Cell, RefCell};

let hits = Cell::new(0);           // Copy types: get/set, no references handed out
hits.set(hits.get() + 1);

let log = RefCell::new(Vec::new());
log.borrow_mut().push("connected");      // RefMut: exclusive access
println!("{}", log.borrow().len());      // Ref: shared access
```

Break the rules and it **panics** instead of failing to compile:

```rust
let r1 = log.borrow_mut();
let r2 = log.borrow_mut();   // panic: already mutably borrowed: BorrowError
```

A real-world example: eframe's web runner keeps its state in `Rc<RefCell<..>>`. When a WebGL context was lost and a draw panicked, eframe's cleanup code re-entered and hit exactly this panic — `RefCell already borrowed` — which is why that message showed up in FlowLens's browser console ([the story](../../egui/04-eframe-on-the-web)).

Typical single-threaded shared + mutable state:

```rust
let shared = Rc::new(RefCell::new(Vec::<String>::new()));
let writer = Rc::clone(&shared);
writer.borrow_mut().push("x".into());
assert_eq!(shared.borrow().len(), 1);
```

---

## 5. Thread-Safe Mutation: `Mutex` and `RwLock`

The multi-threaded counterparts of `RefCell`; they block instead of panicking:

```rust
use std::sync::{Arc, RwLock};

let visible_range = Arc::new(RwLock::new((0i64, 0i64)));
let writer = Arc::clone(&visible_range);

*writer.write().unwrap() = (start_ms, end_ms);       // exclusive
let (a, b) = *visible_range.read().unwrap();          // shared
```

`lock()`/`read()`/`write()` return a `Result` because a lock is **poisoned** if a thread panicked while holding it. Full treatment in [Shared State](../concurrency/02-shared-state-mutex-and-atomics).

---

## 6. `Weak<T>`: Breaking Cycles

Two `Rc`s pointing at each other never reach a count of zero → leak. Make one direction `Weak` (doesn't keep the value alive):

```rust
use std::rc::{Rc, Weak};
struct Node { parent: RefCell<Weak<Node>>, children: RefCell<Vec<Rc<Node>>> }

let parent_alive: Option<Rc<Node>> = node.parent.borrow().upgrade();   // None if freed
```

---

## 7. Choosing

```mermaid
flowchart TD
    A["Need more than plain ownership?"] -->|"heap / dyn Trait / recursion"| B["Box"]
    A -->|"several owners"| C{"crosses threads?"}
    C -->|no| D["Rc"]
    C -->|yes| E["Arc"]
    D -->|"and must mutate"| F["Rc + RefCell"]
    E -->|"and must mutate"| G["Arc + Mutex or RwLock<br/>(or atomics for numbers)"]
```

Before reaching for any of these, check whether restructuring helps: passing `&mut` explicitly, using indexes into a `Vec` instead of pointers, or sending messages over a channel (FlowLens's whole UI is fed that way, with no shared mutable state at all).

## Common Mistakes

- `Rc<RefCell<T>>` everywhere "to make the borrow checker go away" — you trade compile errors for runtime panics.
- Holding a `RefCell`/`Mutex` guard longer than needed (keep the borrow in a small scope).
- Cloning the inner data (`(*arc).clone()`) when you meant to clone the pointer (`Arc::clone(&arc)`).
- Reference cycles with `Rc` — use `Weak` for back-pointers.

## Next

- [Modules, Crates & Visibility](../modules-and-cargo/01-modules-crates-and-visibility)
