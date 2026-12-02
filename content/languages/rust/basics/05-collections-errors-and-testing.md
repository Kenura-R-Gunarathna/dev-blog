---
title: "Collections, ? Error Handling & Testing"
date: 2026-12-02
description: "Working with Vec and HashMap, propagating errors cleanly with ?, and writing unit tests with #[test] and cargo test."
tags: [rust, basics, testing, collections]
lang: rust
topic: basics
---

# Collections, `?` Error Handling & Testing

## 1. `Vec<T>` and `HashMap<K, V>`

```rust
use std::collections::HashMap;

let mut nums = Vec::with_capacity(16);
nums.push(10);
nums.push(20);
let first: Option<&i32> = nums.first(); // safe, never panics

let mut counts: HashMap<&str, u32> = HashMap::new();
*counts.entry("rust").or_insert(0) += 1;
```

---

## 2. Propagating Errors with `?`

The `?` operator unwraps `Ok(val)` or immediately returns `Err(e.into())` from the enclosing function:

```rust
use std::fs;
use std::io;

fn read_port(path: &str) -> Result<u16, Box<dyn std::error::Error>> {
    let text = fs::read_to_string(path)?;   // returns Err on I/O failure
    let port: u16 = text.trim().parse()?;   // returns Err on parse failure
    Ok(port)
}
```

---

## 3. Built-In Unit Testing (`#[test]` & `cargo test`)

Put unit tests directly inside a `#[cfg(test)] mod tests` block at the bottom of the same file — they can test private functions and are stripped from release binaries:

```rust
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_numbers() {
        assert_eq!(add(2, 3), 5);
        assert_eq!(add(-4, 4), 0);
    }

    #[test]
    #[should_panic]
    fn panics_on_divide_by_zero() {
        let _ = 1 / 0;
    }
}
```

Run tests:

```bash
cargo test                  # run all unit, integration, and doc tests
cargo test adds_numbers     # filter by test name
cargo test -- --nocapture   # show println! output
```
