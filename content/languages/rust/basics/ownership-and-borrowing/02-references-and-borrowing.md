---
title: "References & Borrowing"
date: 2026-12-02
description: "Using values without taking ownership: shared &T and exclusive &mut T references, the one-writer-or-many-readers rule, slices, and how the borrow checker's non-lexical lifetimes work in practice."
tags: [rust, basics, borrowing, references, borrow-checker]
lang: rust
topic: fundamentals
---

# References & Borrowing

Moving a value every time you call a function would be tedious. A **reference** lets code *use* a value without owning it — this is called **borrowing**. The owner keeps ownership and frees the value later.

| Reference | Syntax | Can read | Can write | How many at once |
|---|---|---|---|---|
| Shared | `&T` | ✅ | ❌ | any number |
| Exclusive (mutable) | `&mut T` | ✅ | ✅ | exactly one, and no `&T` alongside |

That rule — **many readers or one writer, never both** — is enforced at compile time. It is what makes data races impossible in safe Rust.

---

## 1. Shared References

```rust
fn total_volume(volumes: &Vec<f64>) -> f64 {
    volumes.iter().sum()
}

fn main() {
    let v = vec![1.5, 2.0, 0.5];
    let t = total_volume(&v);      // borrow; v is still owned here
    println!("{t} from {} bars", v.len());
}
```

Prefer the **slice** type `&[f64]` over `&Vec<f64>` in parameters — it accepts vectors, arrays and sub-ranges:

```rust
fn total_volume(volumes: &[f64]) -> f64 { volumes.iter().sum() }

let arr = [1.0, 2.0, 3.0];
total_volume(&arr);          // array
total_volume(&v);            // Vec auto-derefs to a slice
total_volume(&v[1..]);       // sub-slice
```

Likewise prefer `&str` over `&String`.

---

## 2. Mutable References

```rust
fn apply_trade(close: &mut f64, price: f64) {
    *close = price;                 // * dereferences to write through
}

fn main() {
    let mut close = 100.0;          // the binding itself must be `mut`
    apply_trade(&mut close, 101.5);
    println!("{close}");
}
```

Method calls auto-borrow, so `v.push(1.0)` is really `Vec::push(&mut v, 1.0)`.

---

## 3. The Rule in Action

```rust
fn main() {
    let mut candles = vec![1.0, 2.0, 3.0];
    let first = &candles[0];        // shared borrow
    candles.push(4.0);              // needs &mut while `first` is alive
    println!("{first}");
}
```

```text
error[E0502]: cannot borrow `candles` as mutable because it is also borrowed as immutable
 --> src/main.rs:4:5
  |
3 |     let first = &candles[0];
  |                  ------- immutable borrow occurs here
4 |     candles.push(4.0);
  |     ^^^^^^^^^^^^^^^^^ mutable borrow occurs here
5 |     println!("{first}");
  |               ------- immutable borrow later used here
```

This isn't pedantry: `push` may reallocate, which would leave `first` dangling — the classic C++ iterator-invalidation bug, caught at compile time.

### Non-lexical lifetimes

A borrow lasts until its **last use**, not until the end of the block. Reordering fixes the example above:

```rust
let first = candles[0];         // copy the f64 instead of borrowing
candles.push(4.0);              // fine

let r = &candles[0];
println!("{r}");                // last use of r
candles.push(5.0);              // fine: r is no longer live
```

---

## 4. Borrowing Struct Fields Separately

The compiler tracks fields independently when you access them directly:

```rust
struct App { candles: Vec<f64>, status: String }

let mut app = App { candles: vec![], status: String::new() };
let c = &mut app.candles;
let s = &mut app.status;       // OK: disjoint fields
c.push(1.0);
s.push_str("ok");
```

But a **method call** borrows the whole struct, so `app.candles_mut()` plus `&mut app.status` would conflict. This is the root of most "cannot borrow `*self` as mutable more than once" errors in GUI code.

---

## 5. The Copy-Out / Write-Back Trick

When an API holds `&mut` to one field for the duration of a closure that also needs `&mut self`, copy the field into a local, lend the local, and write it back:

```rust
let mut show = self.show_inspector;          // copy out (bool is Copy)
egui::Window::new("Inspector")
    .open(&mut show)                         // borrow the local, not self
    .show(ctx, |ui| {
        self.edit_settings(ui);              // closure can borrow self freely
    });
self.show_inspector = show;                  // write back
```

---

## 6. Returning References

You can return a reference into data that the caller lent you:

```rust
fn latest(candles: &[f64]) -> Option<&f64> {
    candles.last()
}
```

But never a reference to a local — it would dangle:

```rust
fn bad() -> &String {
    let s = String::from("x");
    &s
}
```

```text
error[E0106]: missing lifetime specifier
 --> src/lib.rs:1:13
  |
1 | fn bad() -> &String {
  |             ^ expected named lifetime parameter
  = help: this function's return type contains a borrowed value, but there is no value for it to be borrowed from
```

Return the owned `String` instead. How the compiler connects input and output references is the topic of [Lifetimes](./03-lifetimes).

---

## Common Mistakes / Gotchas

- **Forgetting `mut` on the binding.** `&mut x` requires `let mut x`.
- **Holding a reference across a mutation** of the same collection (see section 3). Copy the value out or index again after mutating.
- **Calling `&mut self` methods inside an iteration over `self.items`.** Collect the work first (`let ids: Vec<_> = ...`), then mutate.
- **`&Vec<T>` / `&String` parameters.** Use `&[T]` / `&str`.
- **Interior mutability for everything.** `RefCell`/`Mutex` move checks to runtime; reach for them only when the static rules genuinely can't express the sharing.

---

## Where This Shows Up in FlowLens

- Every renderer takes `&[Candle]`, `&AppConfig` — read-only borrows of the app's state for one frame — [egui_plot for Financial Charts](/languages/rust/egui/02-egui-plot-financial-charts).
- The State Inspector uses the copy-out/write-back trick — [Immediate Mode & the eframe App Loop](/languages/rust/egui/01-immediate-mode-and-eframe-app).
- Disjoint-field borrows let a slider bind `&mut self.visible_candle_span` while reading `self.config.viewport` — [Architecture](/projects/flowlens-chart/01-architecture-and-data-flow).

---

## Next

- [Lifetimes](./03-lifetimes)
