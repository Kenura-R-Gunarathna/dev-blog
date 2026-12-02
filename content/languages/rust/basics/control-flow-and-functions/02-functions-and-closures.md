---
title: "Functions & Closures"
date: 2026-12-02
description: "Defining functions, parameters and return values, methods vs associated functions, closures and how they capture (borrow, mutably borrow, move), the Fn/FnMut/FnOnce traits, passing and returning closures, and function pointers."
tags: [rust, basics, functions, closures]
lang: rust
topic: fundamentals
---

# Functions & Closures

---

## 1. Functions

```rust
fn candle_step_ms(first_ms: u64, second_ms: u64) -> u64 {
    second_ms.saturating_sub(first_ms)      // last expression, no `;` = return value
}

fn log(msg: &str) {                          // no `-> T` means it returns `()`
    eprintln!("[chart] {msg}");
}
```

- Parameter types are **always** written out; only local variables get inferred.
- Naming: `snake_case` for functions and variables, `CamelCase` for types, `SCREAMING_SNAKE_CASE` for constants.
- Order in a file doesn't matter — a function can call one defined later.
- No overloading and no default arguments. Use different names, `Option` parameters, or a config struct with `Default`.

### Returning several values

Return a tuple or a small struct:

```rust
fn autoscale(candles: &[Candle], x_min: f64, x_max: f64) -> (f64, f64) {
    let lo = /* ... */ 0.0;
    let hi = /* ... */ 1.0;
    (lo, hi)
}
let (y_min, y_max) = autoscale(&candles, 0.0, 100.0);
```

### Functions that never return

```rust
fn fatal(msg: &str) -> ! {      // `!` = "never": panics, exits or loops forever
    panic!("{msg}");
}
```

---

## 2. Methods and Associated Functions

Defined in an `impl` block for a type. The first parameter decides how the method uses the value:

```rust
impl LiveOrderBook {
    pub fn new() -> Self { Self::default() }          // associated fn: no self → called as LiveOrderBook::new()

    pub fn best_bid(&self) -> Option<f64> { /* ... */ None }   // borrows: read-only
    pub fn update_level(&mut self, side: BookSide, p: f64, q: f64) { }  // borrows mutably
    pub fn into_snapshot(self) -> Snapshot { /* ... */ todo!() }        // takes ownership: consumes the book
}

let mut book = LiveOrderBook::new();
book.update_level(BookSide::Bid, 97_000.0, 1.5);   // auto-borrows &mut book
let best = book.best_bid();                         // auto-borrows &book
```

| Receiver | Meaning | Typical use |
|---|---|---|
| `&self` | read | getters, computations |
| `&mut self` | modify in place | setters, `push`, `update` |
| `self` | consume / transform | builders (`with_x(self) -> Self`), `into_*` conversions |

Details on structs and `impl`: [Structs & Methods](../structs-and-enums/01-structs-and-methods).

---

## 3. Closures

A closure is an anonymous function that can **capture** variables from where it's defined:

```rust
let bin_usd = 50.0;
let bucket = |price: f64| (price / bin_usd).round() * bin_usd;   // captures bin_usd
bucket(97_023.0);   // 97000.0

let add = |a, b| a + b;              // types inferred from first use
let noisy = |x: i32| -> i32 {        // block body, explicit return type
    println!("{x}");
    x * 2
};
```

Closures are everywhere in idiomatic Rust: iterator adapters, sorting, callbacks, UI code.

```rust
candles.iter().map(|c| c.close_price).collect::<Vec<_>>();
values.sort_by(|a, b| a.total_cmp(b));
ui.horizontal(|ui| { ui.label("Price"); });
```

### How closures capture

The compiler picks the least powerful capture that works:

| Closure body does | Captures by | Closure implements |
|---|---|---|
| Only reads the variable | shared reference `&x` | `Fn` (callable many times, even concurrently) |
| Modifies the variable | mutable reference `&mut x` | `FnMut` (callable many times, not concurrently) |
| Moves the variable out / drops it | value | `FnOnce` (callable once) |

```rust
let mut count = 0;
let mut inc = || count += 1;     // FnMut: borrows count mutably
inc(); inc();
// println!("{count}");          // error while `inc` is still alive and used later
drop(inc);
println!("{count}");             // 2
```

### `move` closures

`move` forces capture **by value** — required when the closure outlives the current scope (threads, async tasks, stored callbacks):

```rust
let tx = sender.clone();
std::thread::spawn(move || {           // tx is moved into the thread
    tx.send(MarketEvent::ClearCandles).ok();
});
```

Without `move`:

```text
error[E0373]: closure may outlive the current function, but it borrows `tx`,
which is owned by the current function
help: to force the closure to take ownership of `tx`, use the `move` keyword
```

Pattern: **clone first, then move the clone** in, so the original stays usable:

```rust
let stream_change_tx = stream_change_tx.clone();
app.with_stream_change_handler(move |symbol, tf| {
    let _ = stream_change_tx.send((symbol.to_string(), tf.to_string()));
});
```

---

## 4. Taking Closures as Parameters

```rust
// Generic: monomorphised, zero-cost, most common
fn apply_to_all<F: Fn(f64) -> f64>(values: &mut [f64], f: F) {
    for v in values { *v = f(*v); }
}

// Same thing, shorter syntax
fn apply_to_all2(values: &mut [f64], f: impl Fn(f64) -> f64) { /* ... */ }

// Trait object: when you need to STORE closures of different types
pub type StreamChangeHandler = Box<dyn Fn(&str, &str)>;
struct App { handler: Option<StreamChangeHandler> }
```

Ask for the **least** you need: `FnOnce` if you call it once (accepts everything), `FnMut` if you call it repeatedly and allow mutation, `Fn` only if it must be shareable.

```rust
pub fn show_card(ctx: &egui::Context, add_contents: impl FnOnce(&mut egui::Ui)) {
    // called exactly once → FnOnce is the most flexible bound
}
```

### Returning closures

```rust
fn make_bucketer(bin: f64) -> impl Fn(f64) -> f64 {
    move |p| (p / bin).round() * bin     // `move`: bin must live inside the closure
}

// a factory used to build one closure per plot (each plot needs its own instance)
let make_x_spacer = || {
    let candles = candles_axis.clone();
    move |input: GridInput| -> Vec<GridMark> { /* uses candles */ vec![] }
};
```

---

## 5. Function Pointers

A plain function name is a value of type `fn(Args) -> Ret`, and it implements all three `Fn*` traits:

```rust
fn double(x: f64) -> f64 { x * 2.0 }
let f: fn(f64) -> f64 = double;
apply_to_all(&mut values, double);       // pass a named function where a closure is expected
let lens: Vec<usize> = names.iter().map(String::len).collect();   // method as a function
```

---

## Common Mistakes

- Forgetting `move` on thread/async closures (E0373).
- Moving a value into a closure and then trying to use it afterwards — clone before the closure.
- Over-constraining with `Fn` when `FnMut`/`FnOnce` would accept more callers.
- Closure parameter types that must work for any lifetime (callbacks receiving references) sometimes need explicit annotations: `|mark: GridMark, range: &RangeInclusive<f64>|` — the [egui_plot guide](../../egui/02-egui-plot-financial-charts) shows the "implementation of `Fn` is not general enough" error this fixes.

## Next

- [Ownership & Moves](../ownership-and-borrowing/01-ownership-and-moves)
