---
title: "Ownership & Moves"
date: 2026-12-02
description: "Rust's core memory rule — every value has exactly one owner — explained for C++, Go and Python developers: moves, Copy types, clone, drop order and scope."
tags: [rust, basics, ownership, memory]
lang: rust
topic: fundamentals
---

# Ownership & Moves

Rust has no garbage collector and no manual `free`. Instead, the compiler tracks **who owns each value** and frees it exactly once, when the owner goes out of scope. Three rules cover it:

1. Every value has **one owner** (a variable, a struct field, a vector slot...).
2. There is only **one owner at a time**.
3. When the owner goes **out of scope**, the value is **dropped** (its memory and resources are released).

| Coming from | Closest mental model |
|---|---|
| C++ | Every non-trivial type behaves like `std::unique_ptr`: assignment is `std::move`, and the moved-from object becomes unusable (enforced at compile time) |
| Go / Python | Like a GC'd reference, except the compiler decides *statically* when it dies — there is no runtime collector |

---

## 1. Scope and Drop

```rust
fn main() {
    {
        let s = String::from("hello");   // s owns a heap buffer
        println!("{s}");
    }                                    // s goes out of scope: buffer freed here
    // println!("{s}");                  // error: s no longer exists
}
```

Drop happens in **reverse declaration order** within a scope, deterministically — the same RAII idea as C++ destructors. Files close, locks unlock and sockets shut the moment their owner ends.

---

## 2. Moves

Assigning or passing a heap-owning value **moves** it. The old binding can no longer be used:

```rust
fn main() {
    let a = String::from("BTCUSDT");
    let b = a;                 // ownership moves from a to b
    println!("{b}");
    println!("{a}");           // compile error
}
```

```text
error[E0382]: borrow of moved value: `a`
 --> src/main.rs:5:16
  |
2 |     let a = String::from("BTCUSDT");
  |         - move occurs because `a` has type `String`, which does not implement the `Copy` trait
3 |     let b = a;
  |             - value moved here
4 |     println!("{b}");
5 |     println!("{a}");
  |                ^^^ value borrowed here after move
```

Only the small stack header (pointer, length, capacity) is copied; the heap buffer is not duplicated, and only `b` will free it. That is why there is no double-free.

Passing to a function moves too:

```rust
fn consume(s: String) {
    println!("consumed {s}");
}                                  // s dropped here

fn main() {
    let symbol = String::from("ETHUSDT");
    consume(symbol);               // moved into the function
    // consume(symbol);            // error[E0382]: use of moved value
}
```

Returning a value moves it **out** to the caller:

```rust
fn make_symbol() -> String {
    String::from("SOLUSDT")        // ownership goes to the caller
}
```

---

## 3. `Copy` Types

Small, plain values that live entirely on the stack implement the `Copy` trait. Assigning them copies the bits and **both** bindings stay valid:

```rust
let price: f64 = 97_000.5;
let p2 = price;                    // copy, not move
println!("{price} {p2}");          // fine
```

| `Copy` (copied) | Not `Copy` (moved) |
|---|---|
| integers, floats, `bool`, `char` | `String`, `Vec<T>`, `Box<T>` |
| shared references `&T` | `HashMap`, most structs with heap data |
| tuples/arrays of `Copy` types | anything implementing `Drop` |

Your own types can be `Copy` if all their fields are:

```rust
#[derive(Clone, Copy, Debug)]
struct Tick { price: f64, qty: f64 }
```

---

## 4. `clone()` — An Explicit Deep Copy

When you really want two independent values, say so:

```rust
let a = String::from("BTCUSDT");
let b = a.clone();                 // new heap allocation
println!("{a} {b}");               // both valid
```

`clone()` is visible in the code on purpose: expensive copies never happen by accident, unlike C++ copy constructors.

---

## 5. Moves into Closures and Threads

```rust
use std::thread;

fn main() {
    let symbol = String::from("BTCUSDT");
    let handle = thread::spawn(move || {
        println!("streaming {symbol}");   // `move` transfers ownership into the thread
    });
    handle.join().unwrap();
}
```

Without `move`, the closure would borrow `symbol`, and the compiler rejects it because the thread might outlive `main`'s stack frame.

---

## 6. Partial Moves and Taking Out of Options

```rust
struct Order { symbol: String, qty: f64 }

let o = Order { symbol: "BTCUSDT".into(), qty: 1.0 };
let s = o.symbol;          // moves just this field out
println!("{}", o.qty);     // still fine: qty is Copy
// println!("{}", o.symbol); // error: partially moved
```

To move a value out of something you only have `&mut` to, swap a replacement in:

```rust
let mut slot: Option<String> = Some("pending".into());
let taken = slot.take();             // slot is now None, you own the String
let old = std::mem::replace(&mut slot, Some("new".into()));
```

---

## Common Mistakes / Gotchas

- **Using a value after passing it to a function.** Pass a reference (`&s`) if the function only needs to read it — see [References & Borrowing](./02-references-and-borrowing).
- **Sprinkling `.clone()` to silence the compiler.** It works, but often hides a design that should borrow instead. Clone deliberately (cheap `Arc` clones are fine).
- **Moving inside a loop.** `for x in v` moves `v`; use `for x in &v` to keep it.
- **Expecting Python-style shared mutation.** Two variables can't own the same `String`. For shared ownership use `Rc<T>` (single thread) or `Arc<T>` (multi-thread).

---

## Where This Shows Up in FlowLens

- The Tokio pipeline spawns tasks with **owned clones** (`http_client.clone()`, `symbol.clone()`) because `tokio::spawn` requires `'static` data — [Resilient WebSocket Pipeline](/languages/rust/tokio/01-resilient-websocket-pipeline).
- `Option::take()` gives the chart's "read-and-clear" event slots their semantics — [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).
- Messages are **moved** into a channel and out again in the UI thread — [Architecture & Event Bus](/projects/flowlens-chart/01-architecture-and-data-flow).

---

## Next

- [References & Borrowing](./02-references-and-borrowing)
