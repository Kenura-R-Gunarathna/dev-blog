---
title: "Variables, Types & Strings (String vs &str)"
date: 2026-12-02
description: "Immutability by default with let and let mut, shadowing, numeric types, and understanding String vs &str in Rust."
tags: [rust, basics, strings]
lang: rust
topic: basics
---

# Variables, Types & Strings (`String` vs `&str`)

Variables in Rust are **immutable by default**. You opt into mutability explicitly with `let mut`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>let port: u16 = 8080;</code>
    <span class="syntax-num">(1) Immutable binding</span>
  </div>
  <div class="syntax-row">
    <code>let mut count = 0;</code>
    <span class="syntax-num">(2) Mutable binding</span>
  </div>
  <div class="syntax-row">
    <code>const MAX_RETRIES: usize = 3;</code>
    <span class="syntax-num">(3) Compile-time constant (type required)</span>
  </div>
</div>

---

## Shadowing & Numeric Types

Rust has explicit integer widths (`i8..i128`, `u8..u128`, `isize`, `usize`), `f32`/`f64`, `bool`, and 4-byte Unicode `char`. Conversions are always explicit (`as` or `TryFrom`):

```rust
let raw = "42";
let raw: u32 = raw.parse().unwrap(); // shadowing: reuses name with a new type!

let ratio = raw as f64 / 100.0;
```

---

## `String` vs `&str`

| Type | Lives On | Owned? | Use When |
|---|---|---|---|
| `&str` | Borrowed slice (binary/heap/stack) | No | Function parameters, string literals (`"hello"`), read-only views |
| `String` | Heap (`Vec<u8>` guaranteed valid UTF-8) | Yes | Struct fields, building/mutating strings, returning newly created text |

```rust
fn greet(name: &str) -> String {
    format!("Hello, {name}!") // allocates a new owned String
}

fn main() {
    let literal: &str = "Kenura";
    let mut owned: String = String::from("Hi");
    owned.push_str(", Rust");

    // `&String` auto-derefs to `&str`!
    println!("{}", greet(literal));
    println!("{}", greet(&owned));
}
```

> [!TIP]
> You cannot index a Rust string by integer (`s[0]`) because UTF-8 characters vary in byte length. Use `.chars()` for Unicode scalar values or `.bytes()` for raw bytes.
