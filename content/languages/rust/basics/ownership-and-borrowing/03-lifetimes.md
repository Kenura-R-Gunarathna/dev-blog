---
title: "Lifetimes"
date: 2026-12-02
description: "What lifetime annotations like 'a actually mean, the elision rules that let you skip them most of the time, structs that hold references, 'static, and how to read lifetime errors."
tags: [rust, basics, lifetimes, borrowing]
lang: rust
topic: fundamentals
---

# Lifetimes

A **lifetime** is the region of code during which a reference is valid. Every reference has one; most of the time the compiler infers it. You write lifetime annotations (`'a`) only when the compiler needs to know **how the lifetimes of several references relate**.

> [!TIP]
> Lifetime annotations never change how long anything lives. They are *descriptions* that let the compiler check your code — like type annotations for "how long".

---

## 1. Why the Compiler Asks

```rust
fn longer(a: &str, b: &str) -> &str {
    if a.len() >= b.len() { a } else { b }
}
```

```text
error[E0106]: missing lifetime specifier
 --> src/lib.rs:1:33
  |
1 | fn longer(a: &str, b: &str) -> &str {
  |              ----     ----     ^ expected named lifetime parameter
  |
  = help: this function's return type contains a borrowed value, but the signature does not say whether it is borrowed from `a` or `b`
```

The returned reference comes from `a` *or* `b`. The caller needs to know how long it may use it. Say so:

```rust
fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}
```

Read it as: "for some region `'a` in which both inputs are valid, the output is valid in that region too". In practice the output lives as long as the **shorter** of the two inputs:

```rust
fn main() {
    let outer = String::from("BTCUSDT");
    let result;
    {
        let inner = String::from("ETH");
        result = longer(&outer, &inner);
        println!("{result}");        // OK: inner still alive
    }
    // println!("{result}");         // error: `inner` does not live long enough
}
```

---

## 2. Elision: When You Can Skip Them

The compiler fills lifetimes in automatically using three rules:

| Rule | Meaning |
|---|---|
| 1 | Each reference parameter gets its own lifetime |
| 2 | If there is exactly **one** input lifetime, the output gets it |
| 3 | If one input is `&self` or `&mut self`, the output gets `self`'s lifetime |

So these need no annotations:

```rust
fn first_word(s: &str) -> &str { s.split(' ').next().unwrap_or("") }   // rule 2

impl OrderBook {
    fn best_bid(&self) -> Option<&Level> { self.bids.last() }          // rule 3
}
```

Only functions with **several reference inputs and a reference output** (and no `self`) usually need explicit lifetimes.

---

## 3. Structs That Hold References

A struct that stores a reference must declare a lifetime, so the compiler can stop the struct from outliving the data:

```rust
struct CandleView<'a> {
    candles: &'a [f64],
    from: usize,
}

impl<'a> CandleView<'a> {
    fn visible(&self) -> &'a [f64] {
        &self.candles[self.from..]
    }
}

fn main() {
    let data = vec![1.0, 2.0, 3.0];
    let view = CandleView { candles: &data, from: 1 };
    println!("{:?}", view.visible());
    // drop(data); // error: cannot move out of `data` because it is borrowed
}
```

In newer code you can write the anonymous lifetime `'_` when you don't need to name it: `impl ChartRenderer for OpenInterestRenderer<'_>`.

::: tip Owned vs borrowed fields
Long-lived structs (application state, config) should usually **own** their data (`String`, `Vec<T>`). Borrowing structs are for short-lived views built for one computation or one frame.
:::

---

## 4. `'static`

`'static` means "valid for the whole program":

```rust
let s: &'static str = "hello";             // string literals live in the binary
static LABELS: [&str; 2] = ["Bid", "Ask"];
```

As a **bound** (`T: 'static`) it means "contains no non-static borrows" — owned values like `String` satisfy it. That's why `std::thread::spawn` and `tokio::spawn` require `'static` closures: the task might outlive the current stack frame, so it must own everything it uses.

```rust
let symbol = String::from("BTCUSDT");
std::thread::spawn(move || println!("{symbol}"));   // owned: OK
```

---

## 5. Lifetimes in Closures Stored for Later

Callbacks kept inside a struct often need `'static` too:

```rust
pub type StreamChangeHandler = Box<dyn Fn(&str, &str)>;   // implicitly + 'static

fn with_handler(handler: impl Fn(&str, &str) + 'static) -> StreamChangeHandler {
    Box::new(handler)
}
```

If the closure captured a reference to a local, it couldn't satisfy `'static`; capture owned clones (or `Arc`s) with `move` instead.

---

## 6. Reading Lifetime Errors

| Error | Usually means | Typical fix |
|---|---|---|
| `does not live long enough` | A reference outlives its owner | Move the owner to an outer scope, or return owned data |
| `borrowed value does not live long enough` in `spawn` | Closure borrows a local | `move` + owned clones |
| `lifetime may not live long enough` | Signature promises more than the body delivers | Tie output to the right input lifetime |
| `missing lifetime specifier` | Ambiguous output reference | Add `'a` relating output to inputs |

---

## Common Mistakes / Gotchas

- **Adding `'a` everywhere** to "fix" errors. Most functions need none; start without and add only what the compiler asks for.
- **Storing references in app state** (`struct App<'a>`). It spreads lifetimes through every type that touches it. Own the data or use indices/IDs.
- **Confusing `&'static T` with `T: 'static`.** The first is a reference that lives forever; the second just means "no short-lived borrows inside".

---

## Where This Shows Up in FlowLens

- `OpenInterestRenderer<'a> { samples: &'a [OiSample] }` borrows data for one frame — [Rendering & Navigation](/projects/flowlens-chart/03-rendering-engine-and-navigation).
- egui_plot axis formatters must be `'static`, so they own an `Arc` of the candles — [egui_plot for Financial Charts](/languages/rust/egui/02-egui-plot-financial-charts).
- Gap-backfill tasks take owned `String`s and a cloned client because `tokio::spawn` needs `'static` — [Resilient WebSocket Pipeline](/languages/rust/tokio/01-resilient-websocket-pipeline).

---

## Next

- [Structs & Methods](../structs-and-enums/01-structs-and-methods)
