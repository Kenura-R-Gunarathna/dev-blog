---
title: "Functions, Structs & Enums"
date: 2026-12-02
description: "Expression-based function returns, structs with impl blocks, tagged enums carrying data, Option<T>, and Result<T, E>."
tags: [rust, basics, functions, structs, enums]
lang: rust
topic: basics
---

# Functions, Structs & Enums

## 1. Functions (Implicit Final Expression Return)

The final expression without a semicolon is the return value (use `return` only for early exits):

```rust
fn clamp(val: f64, lo: f64, hi: f64) -> f64 {
    if val < lo { return lo; }
    if val > hi { return hi; }
    val // no semicolon -> returned!
}
```

---

## 2. Structs & `impl` Blocks

```rust
#[derive(Debug, Clone)]
struct Spacer {
    od_mm: f64,
    id_mm: f64,
    height_mm: f64,
}

impl Spacer {
    fn new(od_mm: f64, id_mm: f64, height_mm: f64) -> Self {
        Self { od_mm, id_mm, height_mm }
    }

    fn wall_thickness(&self) -> f64 {
        (self.od_mm - self.id_mm) / 2.0
    }
}
```

---

## 3. Enums With Data, `Option<T>` & `Result<T, E>`

Rust has **no `null` and no exceptions**. Missing values use `Option<T>` (`Some(v)` / `None`), and fallible operations use `Result<T, E>` (`Ok(v)` / `Err(e)`):

```rust
enum LedCmd {
    On { color: String },
    Off,
    Blink(u32),
}

fn find_port(env: Option<&str>) -> u16 {
    env.and_then(|s| s.parse().ok()).unwrap_or(8080)
}
```
