---
title: "Loop Pitfalls"
date: 2026-12-02
description: "Common loop bugs in Rust: mutating a Vec while iterating it, off-by-one ranges, usize underflow when counting down, index loops, accidental infinite loops, and borrows that outlive an iteration."
tags: [rust, basics, loops]
lang: rust
topic: fundamentals
---

# Loop Pitfalls

Rust catches many classic loop bugs at compile time (mutating a collection mid-iteration, dangling references) and turns others into immediate panics (out-of-bounds indexing, integer underflow in debug builds). This page collects the ones beginners hit most, the exact message you will see, and the idiomatic fix.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for x in &amp;v { v.push(…) }</code>
    <span class="syntax-num">(1)</span>
    <span class="std-badge">compile error</span>
  </div>
  <div class="syntax-row">
    <code>for i in 0..=v.len() { v[i] }</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">panic</span>
  </div>
  <div class="syntax-row">
    <code>let mut i: usize = n - 1; while i &gt;= 0 { …; i -= 1 }</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">panic</span>
  </div>
  <div class="syntax-row">
    <code>for … { let s = …; refs.push(&amp;s); }</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">compile error</span>
  </div>
</div>

- **(1)** mutating a collection while borrowing it for iteration — rejected by the borrow checker.
- **(2)** using an inclusive range up to `len()` — the last index is `len() - 1`.
- **(3)** counting down with an unsigned index — `usize` can never be negative, so the loop subtracts past zero.
- **(4)** storing a reference to a value that is dropped at the end of each iteration.

---

## Explanation

Most of these share a root cause: thinking in **indices** instead of **iterators**. Iterators know their own length, never go out of bounds, and make the borrow relationships explicit, so the compiler can check them. Reach for `for x in &v`, `.rev()`, `.enumerate()`, `retain`, and `windows` before writing `v[i]`.

---

## Examples

### 1. Modifying a `Vec` while iterating over it

```rust
fn main() {
    let mut v = vec![1, 2, 3];
    for x in &v {
        if *x == 2 {
            v.push(20);
        }
    }
}
```

```text
error[E0502]: cannot borrow `v` as mutable because it is also borrowed as immutable
 --> src/main.rs:5:13
  |
3 |     for x in &v {
  |              --
  |              |
  |              immutable borrow occurs here
  |              immutable borrow later used here
4 |         if *x == 2 {
5 |             v.push(20);
  |             ^^^^^^^^^^ mutable borrow occurs here
```

In C++ this would be iterator invalidation (undefined behavior). Fix it by collecting changes first, or by using a method designed for in-place edits:

```rust
fn main() {
    let mut v = vec![1, 2, 3, 4, 5, 6];

    let extra: Vec<i32> = v.iter().filter(|&&x| x % 2 == 0).map(|x| x * 10).collect();
    v.extend(extra);
    println!("{v:?}");

    v.retain(|&x| x < 10 || x == 40); // remove while "iterating"
    println!("{v:?}");
}
```

Output:

```text
[1, 2, 3, 4, 5, 6, 20, 40, 60]
[1, 2, 3, 4, 5, 6, 40]
```

### 2. Off-by-one with ranges

`0..=v.len()` visits one index too many, which panics at runtime:

```rust
fn main() {
    let v = [10, 20, 30];
    for i in 0..=v.len() {
        println!("{}", v[i]);
    }
}
```

Output (exit code `101`):

```text
10
20
30

thread 'main' (31270079) panicked at src/main.rs:4:24:
index out of bounds: the len is 3 but the index is 3
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

Use `0..v.len()` — or better, `for x in &v` / `for (i, x) in v.iter().enumerate()`, which cannot be off by one. For pairs of neighbours use `v.windows(2)` instead of `v[i]` and `v[i + 1]`.

### 3. `usize` underflow when counting down

```rust
fn main() {
    let v = vec![10, 20, 30];
    let mut i = v.len() - 1;
    while i >= 0 {
        println!("{}", v[i]);
        i -= 1;
    }
}
```

The compiler warns that `i >= 0` is always true, then the program panics in a debug build (in release it would wrap to `usize::MAX` and panic on the index instead):

```text
warning: comparison is useless due to type limits
 --> src/main.rs:4:11
  |
4 |     while i >= 0 {
  |           ^^^^^^
  |
  = note: `#[warn(unused_comparisons)]` on by default

30
20
10

thread 'main' (31270079) panicked at src/main.rs:6:9:
attempt to subtract with overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

Also, `v.len() - 1` itself panics when `v` is empty. The fix is a reversed range, which handles empty collections too:

```rust
fn main() {
    let v = vec![10, 20, 30];
    for i in (0..v.len()).rev() {
        print!("{i}:{} ", v[i]);
    }
    println!();
    for x in v.iter().rev() {
        print!("{x} ");
    }
    println!();
}
```

Output:

```text
2:30 1:20 0:10 
30 20 10 
```

### 4. References that don't outlive the iteration

```rust
fn main() {
    let mut names: Vec<&str> = Vec::new();
    for i in 0..3 {
        let s = format!("item{i}");
        names.push(&s);
    }
    println!("{names:?}");
}
```

```text
error[E0597]: `s` does not live long enough
 --> src/main.rs:5:20
  |
2 |     let mut names: Vec<&str> = Vec::new();
  |         --------- variable `names` declared here
3 |     for i in 0..3 {
4 |         let s = format!("item{i}");
  |             - binding `s` declared here
5 |         names.push(&s);
  |                    ^^ borrowed value does not live long enough
6 |     }
  |     - `s` dropped here while still borrowed
7 |     println!("{names:?}");
  |                ----- borrow later used here
  |
  = note: `names` is a collection that stores borrowed references, but `s` does not live long enough to be stored in it
  = help: buffer reuse with borrowed references requires unsafe code or restructuring
```

`s` is created and destroyed every iteration. Store owned values instead: `let mut names: Vec<String>` and `names.push(s)` (a move, no copy).

### 5. Accidental infinite loops with floats

Floating-point steps rarely land exactly on a target, so `while x != 1.0` can spin forever. Compare with `<`, or loop over integers and compute the float.

```rust
fn main() {
    let mut x = 0.0_f64;
    let mut steps = 0;
    while x != 1.0 && steps < 20 { // the cap is the only thing that stops it
        x += 0.1;
        steps += 1;
    }
    println!("stopped after {steps} steps, x = {x}");

    for i in 0..=10 {
        let x = i as f64 / 10.0; // exact enough, always terminates
        if i == 10 { println!("last x = {x}"); }
    }
}
```

Output:

```text
stopped after 20 steps, x = 2.0000000000000004
last x = 1
```

---

## Notes / Pitfalls

- **Index loops over a single `Vec` are rarely needed.** `for x in &v`, `iter_mut()`, `enumerate()`, `zip()`, `windows()` and `chunks()` cover almost every case — and are often faster, because bounds checks disappear.
- **Calling `.len()` in a `while` condition** while removing elements is fine in Rust (it's re-evaluated), but `retain`, `drain` or `swap_remove` usually express the intent better.
- **Release builds wrap on overflow** instead of panicking unless you set `overflow-checks = true` in `[profile.release]`.
- **Holding a `RefCell` borrow or `MutexGuard` across a whole loop** blocks other borrowers; scope the guard tightly inside the body.

---

## See also

- [`for` and ranges](./03-for-and-ranges)
- [References and borrowing](../ownership-and-borrowing/02-references-and-borrowing) — why rule (1) exists
- [Lifetimes](../ownership-and-borrowing/03-lifetimes) — why rule (4) exists
- [Iterators](../collections-and-iterators/02-iterators)
- [Operators](../program-structure/05-operators) — `checked_sub` and friends

Next: [String methods cookbook](../strings/01-string-methods-cookbook)
