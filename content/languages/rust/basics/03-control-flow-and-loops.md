---
title: "Control Flow, Loops & Iterators"
date: 2026-12-02
description: "Rust if expressions, loop/while/for, exhaustive match, if let, and zero-cost iterator pipelines (.iter, .map, .filter, .collect)."
tags: [rust, basics, loops, iterators]
lang: rust
topic: basics
---

# Control Flow, Loops & Iterators

## 1. `if` and `match` Are Expressions

Almost everything in Rust returns a value:

```rust
let status = if temp > 80 { "hot" } else { "ok" };

let label = match code {
    200..=299 => "success",
    404       => "not found",
    500..=599 => "server error",
    _         => "other",
};

// `if let` when you only care about one pattern
if let Some(port) = maybe_port {
    println!("listening on {port}");
}
```

---

## 2. `loop`, `while`, and `for`

```rust
// `loop` can return a value via `break val;`
let mut tries = 0;
let result = loop {
    tries += 1;
    if tries == 3 {
        break "connected";
    }
};

// Exclusive (0..5) and inclusive (0..=5) ranges
for i in 0..5 {
    println!("{i}");
}

// Iterate by reference so the Vec isn't moved/consumed
let names = vec!["go", "rust", "cpp"];
for (i, name) in names.iter().enumerate() {
    println!("{i}: {name}");
}
```

---

## 3. Zero-Cost Iterator Chains

Rust iterators are lazy and compile down to tight loops with no intermediate allocations:

```rust
let nums = [1, 2, 3, 4, 5, 6];
let evens_sq: Vec<i32> = nums
    .iter()
    .filter(|&&n| n % 2 == 0)
    .map(|&n| n * n)
    .collect(); // [4, 16, 36]
```
