---
title: "Trait Objects & dyn"
date: 2026-12-02
description: "Runtime polymorphism in Rust: Box<dyn Trait>, &dyn Trait and Arc<dyn Trait>, how vtables and fat pointers work, dyn compatibility (object safety) rules, Send/Sync bounds on trait objects, and when to choose dyn over generics or enums."
tags: [rust, basics, traits, dyn, polymorphism, vtable]
lang: rust
topic: fundamentals
---

# Trait Objects & `dyn`

Generics resolve the concrete type at **compile time**. Sometimes you need to decide at **runtime** — a list of mixed shapes, a renderer picked from a dropdown, a plugin registered by the user. That's what **trait objects** (`dyn Trait`) are for: Rust's equivalent of calling through a C++ base-class pointer with virtual methods.

---

## 1. A Heterogeneous Collection

```rust
trait Shape {
    fn area(&self) -> f64;
    fn name(&self) -> &str;
}

struct Rect { w: f64, h: f64 }
struct Circle { r: f64 }

impl Shape for Rect {
    fn area(&self) -> f64 { self.w * self.h }
    fn name(&self) -> &str { "rect" }
}
impl Shape for Circle {
    fn area(&self) -> f64 { std::f64::consts::PI * self.r * self.r }
    fn name(&self) -> &str { "circle" }
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![
        Box::new(Rect { w: 2.0, h: 3.0 }),
        Box::new(Circle { r: 1.0 }),
    ];
    for s in &shapes {
        println!("{} {:.2}", s.name(), s.area());
    }
}
```

A `Vec<T>` must hold one type. `Box<dyn Shape>` erases the concrete type: every element is "some heap-allocated thing implementing `Shape`".

---

## 2. Pointer Kinds

`dyn Trait` has no known size, so it always lives behind a pointer:

| Form | Owns? | Typical use |
|---|---|---|
| `&dyn Trait` | borrows | function parameters |
| `&mut dyn Trait` | borrows mutably | parameters that mutate |
| `Box<dyn Trait>` | owns, single owner | collections, struct fields, return values |
| `Arc<dyn Trait + Send + Sync>` | shared, thread-safe | registries shared across threads |
| `Rc<dyn Trait>` | shared, single-thread | GUI trees, graphs |

---

## 3. How It Works: Fat Pointers and Vtables

```mermaid
flowchart LR
    P["Box dyn Shape<br/>(2 words)"] --> D["data pointer → Circle r=1.0"]
    P --> V["vtable pointer"]
    V --> T["vtable for Circle as Shape:<br/>drop, size, align, area, name"]
```

A trait-object pointer is **two words**: one to the data, one to a per-(type, trait) **vtable** of function pointers. A method call is one indirect jump — cheap, but the optimizer can't inline across it the way it does with generics.

---

## 4. Choosing the Renderer at Runtime

```rust
trait ChartRenderer {
    fn render(&self, candles: &[f64]) -> String;
}
struct Candlestick;
struct Footprint;
impl ChartRenderer for Candlestick { fn render(&self, c: &[f64]) -> String { format!("{} candles", c.len()) } }
impl ChartRenderer for Footprint  { fn render(&self, c: &[f64]) -> String { format!("{} ladders", c.len()) } }

#[derive(Clone, Copy)]
enum ChartType { Candlestick, Footprint }

fn renderer_for(t: ChartType) -> Box<dyn ChartRenderer> {
    match t {
        ChartType::Candlestick => Box::new(Candlestick),
        ChartType::Footprint => Box::new(Footprint),
    }
}
```

Boxing a zero-sized struct doesn't even allocate.

### Storing callbacks

```rust
pub type StreamChangeHandler = Box<dyn Fn(&str, &str)>;

struct App { on_change: Option<StreamChangeHandler> }

let app = App { on_change: Some(Box::new(|sym, tf| println!("{sym} {tf}"))) };
if let Some(h) = &app.on_change { h("ETHUSDT", "5m"); }
```

Every closure has a unique type, so a struct field that holds "some closure" is usually `Box<dyn Fn..>`.

---

## 5. Thread-Safety Bounds

`Box<dyn Trait>` is not automatically `Send`. If it must cross threads, say so:

```rust
let job: Box<dyn FnOnce() + Send + 'static> = Box::new(|| println!("work"));
std::thread::spawn(job);
```

or make `Send + Sync` a supertrait so every implementor must comply (`trait Plugin: Send + Sync { .. }`).

---

## 6. `dyn` Compatibility (Object Safety)

Not every trait can be made into `dyn Trait`. The vtable needs one concrete function per method, so these are not allowed on a dyn-compatible trait (unless the method is marked `where Self: Sized`, which excludes it from the vtable):

- methods returning `Self` (`fn clone(&self) -> Self`),
- generic methods (`fn map<T>(&self, ..)`),
- associated functions without `self` (`fn new() -> Self`).

```rust
trait Bad { fn duplicate(&self) -> Self; }
fn take(x: &dyn Bad) {}
```

```text
error[E0038]: the trait `Bad` is not dyn compatible
 --> src/lib.rs:2:16
  |
2 | fn take(x: &dyn Bad) {}
  |                ^^^ `Bad` is not dyn compatible
  |
note: for a trait to be dyn compatible it needs to allow building a vtable
1 | trait Bad { fn duplicate(&self) -> Self; }
  |                                    ^^^^ ...because method `duplicate` references the `Self` type in its return type
```

This is why `Clone` itself can't be a trait object; crates like `dyn-clone` work around it.

---

## 7. Generics vs `dyn` vs Enum

| | Generics (`impl Trait`) | `dyn Trait` | `enum` |
|---|---|---|---|
| Resolved | compile time | runtime | runtime (by `match`) |
| Mixed types in one `Vec` | ❌ | ✅ | ✅ |
| Open to new types (plugins, other crates) | ✅ | ✅ | ❌ (closed set) |
| Inlining / speed | best | one indirect call | a `match` |
| Binary size | grows per type | one copy | one copy |
| Exhaustiveness checking | — | — | ✅ |

Rule of thumb: a **closed** set you own → enum. An **open** set (user scripts, other crates) or many types in one container → `dyn`. Hot inner loops with a known type → generics.

---

## Common Mistakes / Gotchas

- **`Vec<dyn Trait>`** — unsized; you need `Vec<Box<dyn Trait>>`.
- **Forgetting `+ Send`** on a boxed trait object moved into `thread::spawn` or `tokio::spawn`.
- **Downcasting all the time.** If you keep converting back to concrete types (`as_any().downcast_ref`), an enum probably fits better.
- **Lifetimes on trait objects.** `Box<dyn Trait>` means `Box<dyn Trait + 'static>`; borrowing trait objects need an explicit lifetime: `Box<dyn Trait + 'a>`.

---

## Where This Shows Up in FlowLens

- `Box<dyn ChartRenderer>` picks the chart type every frame — [Rendering & Navigation](/projects/flowlens-chart/03-rendering-engine-and-navigation).
- The Script API stores user drawings as `Box<dyn CustomDrawingAlgorithm>` (a `Send + Sync` trait) — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- eframe takes your app as `Box<dyn eframe::App>` — [eframe on the Web](/languages/rust/egui/04-eframe-on-the-web).

---

## Next

- [Common std Traits](./04-common-std-traits)
