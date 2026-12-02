---
title: "Variables, Mutability & Shadowing"
date: 2026-12-02
description: "How let, mut, const and static work in Rust, why variables are immutable by default, what shadowing is and when to use it, and how type inference fills in the rest."
tags: [rust, basics, variables, mutability]
lang: rust
topic: fundamentals
---

# Variables, Mutability & Shadowing

Rust variables are **immutable by default**. You opt in to change with `mut`. This sounds strict, but it means that when you read a function, any binding without `mut` is guaranteed not to change — a big help when reasoning about code, and the foundation the borrow checker builds on.

---

## 1. `let` and `let mut`

```rust
fn main() {
    let price = 97_000.5;         // immutable, type inferred as f64
    let mut count = 0;            // mutable, inferred as i32

    count += 1;                   // ok
    // price = 98_000.0;          // error, see below

    println!("{price} {count}");
}
```

```text
error[E0384]: cannot assign twice to immutable variable `price`
  |
2 |     let price = 97_000.5;
  |         ----- first assignment to `price`
...
6 |     price = 98_000.0;
  |     ^^^^^^^^^^^^^^^^ cannot assign twice to immutable variable
  |
help: consider making this binding mutable: `mut price`
```

- Underscores in number literals (`97_000.5`, `86_400_000`) are just for readability.
- `{price}` inside `println!` captures the variable by name (Rust 2021+).

### Type annotations

Inference works from how a value is *used*, so annotations are mostly optional. Add one when the compiler can't decide, or to document intent:

```rust
let bars: u32 = 1500;
let ratio: f64 = 3.0;
let parsed: f64 = "97000.5".parse().unwrap();   // parse::<T> needs to know T
let parsed = "97000.5".parse::<f64>().unwrap(); // same, with the "turbofish" ::<>
```

### Declare now, assign later

```rust
let label;                        // no value yet, type decided by the assignment
if count > 0 { label = "live"; } else { label = "idle"; }
println!("{label}");
```

The compiler checks every path assigns exactly once before use. (Usually an `if` expression is cleaner — see [control flow](../control-flow-and-functions/01-if-match-and-loops).)

---

## 2. Shadowing

You can declare a **new** variable with the same name. The old one is hidden from that point on:

```rust
let input = "  1500 ";            // &str
let input = input.trim();         // still &str, new binding
let input: u32 = input.parse().unwrap();  // now a u32 — different type, same name
```

Shadowing vs `mut`:

| | `let mut x` then `x = ...` | `let x = ...` again (shadowing) |
|---|---|---|
| Same variable? | Yes | No, a new one |
| Can change type? | No | Yes |
| Old value | Overwritten | Still exists, just unreachable by that name |
| Result mutable after? | Yes | Only if the new `let` says `mut` |

Shadowing is idiomatic for **step-by-step transformations** (parse → validate → convert) where the intermediate names would just be noise. Shadowing is also scoped:

```rust
let x = 5;
{
    let x = x * 2;     // 10 inside the block
    println!("{x}");   // 10
}
println!("{x}");       // 5 — the outer x was never changed
```

---

## 3. `const` and `static`

```rust
const MS_PER_DAY: u64 = 86_400_000;           // compile-time constant, inlined at each use
const MAX_HELD_CANDLES: usize = 20_000;

static APP_NAME: &str = "FlowLens";           // one fixed memory location for the whole program
```

| | `const` | `static` |
|---|---|---|
| Type annotation | Required | Required |
| Value | Computed at compile time | Computed at compile time |
| Memory | Copied into each use site | Single address, lives for the whole program (`'static`) |
| Mutable? | Never | `static mut` exists but is `unsafe`; use `OnceLock`/atomics/`Mutex` instead |
| Naming | `SCREAMING_SNAKE_CASE` | `SCREAMING_SNAKE_CASE` |

Constants can live in `impl` blocks too:

```rust
impl TradingApplication {
    pub const MAX_HELD_CANDLES: usize = 20_000;
}
// use: TradingApplication::MAX_HELD_CANDLES
```

For a global that must be **initialised at runtime** (a locale table loaded from JSON, a config), use `std::sync::OnceLock` — shown in [Rust Patterns §3](../01-patterns-from-a-real-codebase).

---

## 4. Unused Variables and `_`

```rust
let _unused = expensive_setup();   // leading underscore: no "unused variable" warning, value kept alive
let _ = sender.send(event);        // bare `_`: value dropped immediately, result ignored on purpose
```

The difference matters for values whose `Drop` does something (a lock guard, a timer): `let _guard = lock()` holds the lock until the end of scope; `let _ = lock()` releases it **immediately**.

---

## 5. Scope and Blocks Are Expressions

A `{ }` block evaluates to its last expression (no semicolon):

```rust
let range = {
    let hi = 97_100.0;
    let lo = 96_950.0;
    hi - lo                 // no `;` → this is the block's value
};
```

Adding a `;` turns it into a statement and the block's value becomes `()` ("unit") — a very common beginner error:

```text
error[E0308]: mismatched types
  |     hi - lo;
  |            - help: remove this semicolon to return this value
```

---

## Common Mistakes

- **Making everything `mut`.** Start immutable; add `mut` when the compiler asks. Fewer moving parts.
- **Confusing shadowing with mutation** inside loops: `let total = total + x;` inside a loop body creates a new `total` each iteration and the outer one never changes. Use `let mut total` outside and `total += x` inside.
- **`let _ = guard`** when you meant to keep a guard alive. Use `let _guard`.
- **Trailing `;` on the value you meant to return** from a block or function.

---

## Where This Shows Up in FlowLens

- Immutable bindings with shadowing during parsing: [Tokio pipeline — REST backfill](../../tokio/01-resilient-websocket-pipeline).
- `const` tuning values (`LIVE_TICK_RECOMPUTE_S`, `MAX_HELD_CANDLES`) and `let _ = sender.send(..)` for fire-and-forget messages throughout [the architecture](/projects/flowlens-chart/01-architecture-and-data-flow).

## Next

- [Scalar & Compound Types](./02-scalar-and-compound-types)
