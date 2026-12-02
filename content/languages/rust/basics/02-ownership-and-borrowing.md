---
title: "Ownership, Borrowing & Slices"
date: 2026-12-02
description: "Move semantics, Copy types, immutable (&T) vs mutable (&mut T) borrowing rules, and slices in Rust."
tags: [rust, basics, ownership, borrowing]
lang: rust
topic: basics
---

# Ownership, Borrowing & Slices

Rust guarantees memory safety with **zero garbage collector** using three compile-time rules:
1. Every value has a single **owner**.
2. Assigning or passing a heap value **moves** ownership (unless the type implements `Copy`, like integers/floats/bools).
3. At any point, you may have **either** many immutable borrows (`&T`) **or** exactly one mutable borrow (`&mut T`) — never both at the same time.

---

## Move vs Borrow

```rust
fn print_len(s: &str) {
    println!("len = {}", s.len()); // borrows without taking ownership
}

fn append_bang(s: &mut String) {
    s.push('!'); // exclusive mutable borrow
}

fn main() {
    let mut msg = String::from("hello");

    print_len(&msg);         // shared borrow OK
    append_bang(&mut msg);   // exclusive mutable borrow OK (previous borrow ended)
    println!("{msg}");       // still owned by main -> "hello!"

    let moved = msg;         // ownership moves to `moved`; `msg` is no longer usable
    println!("{moved}");
}
```

---

## Slices (`&[T]` and `&str`)

Slices borrow a contiguous view into a `Vec<T>`, array, or `String` without copying:

```rust
fn sum(slice: &[i32]) -> i32 {
    slice.iter().sum()
}

fn main() {
    let nums = vec![10, 20, 30, 40];
    println!("{}", sum(&nums));       // entire Vec as &[i32]
    println!("{}", sum(&nums[1..3])); // [20, 30] -> 50
}
```

> [!TIP]
> Accept `&str` instead of `&String`, and `&[T]` instead of `&Vec<T>` in function signatures — they work on both owned containers and slices!
