---
title: "for & Ranges"
date: 2026-12-02
description: "Iterating ranges, collections by value, by reference and by mutable reference, with rev, step_by, enumerate, string chars and bytes, and maps."
tags: [rust, basics, loops]
lang: rust
topic: fundamentals
---

# `for` & Ranges

Rust has exactly one `for` loop: **for each item an iterator produces**. There is no C-style `for (i = 0; i < n; i++)`; counting is done by iterating a *range*. What you write after `in` decides whether you get owned values, shared references or mutable references.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for <i>pattern</i> in <i>expression</i> { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for i in <i>start</i>..<i>end</i>        for i in <i>start</i>..=<i>end</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for x in &amp;<i>v</i>     for x in &amp;mut <i>v</i>     for x in <i>v</i></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** `expression` must implement `IntoIterator`. `pattern` can destructure, e.g. `(i, x)` or `(key, value)`.
- **(2)** `a..b` is half-open (excludes `b`); `a..=b` includes `b`. If `a >= b` (or `a > b` for `..=`), the loop runs zero times.
- **(3)** `&v` yields `&T` (read), `&mut v` yields `&mut T` (modify in place), `v` yields `T` and **moves** `v` — it can't be used afterwards.

---

## Explanation

`for pat in expr { body }` is sugar for:

```rust
let mut iter = IntoIterator::into_iter(expr);
while let Some(pat) = iter.next() {
    body
}
```

So everything you know about iterators applies: adapters like `.rev()`, `.step_by(n)`, `.enumerate()`, `.zip(..)`, `.skip(n)` and `.take(n)` all slot in after `in`. Iterating with an iterator (rather than indexing `v[i]`) avoids bounds checks and can't go out of range.

---

## Examples

### 1. Ranges, `rev` and `step_by`

```rust
fn main() {
    for i in 0..5 { print!("{i} "); }
    println!();
    for i in 1..=5 { print!("{i} "); }
    println!();
    for i in (0..5).rev() { print!("{i} "); }
    println!();
    for i in (0..=20).step_by(5) { print!("{i} "); }
    println!();
    for i in (0..10).rev().step_by(3) { print!("{i} "); }
    println!();
    for c in 'a'..='e' { print!("{c}"); }
    println!();
}
```

Output:

```text
0 1 2 3 4 
1 2 3 4 5 
4 3 2 1 0 
0 5 10 15 20 
9 6 3 0 
abcde
```

Note the parentheses: `0..5.rev()` would call `.rev()` on `5`.

### 2. By reference, by mutable reference, by value

```rust
fn main() {
    let mut scores = vec![70, 85, 92];

    for s in &scores {          // s: &i32
        print!("{s} ");
    }
    println!();

    for s in &mut scores {      // s: &mut i32
        *s += 5;
    }
    println!("{scores:?}");

    for s in scores {           // s: i32, scores is moved
        print!("{s} ");
    }
    println!();
    // println!("{scores:?}"); // error[E0382]: borrow of moved value: `scores`
}
```

Output:

```text
70 85 92 
[75, 90, 97]
75 90 97 
```

`for s in &scores` is the same as `for s in scores.iter()`, and `&mut scores` the same as `scores.iter_mut()`.

### 3. `enumerate` and `zip`

```rust
fn main() {
    let names = ["Ada", "Linus", "Grace"];
    let ages = [36, 28, 85];

    for (i, name) in names.iter().enumerate() {
        println!("{i}: {name}");
    }
    for (name, age) in names.iter().zip(ages) {
        println!("{name} is {age}");
    }
}
```

Output:

```text
0: Ada
1: Linus
2: Grace
Ada is 36
Linus is 28
Grace is 85
```

### 4. Strings: `chars`, `char_indices`, `bytes`

A `String` itself is not iterable — you choose the unit. `chars()` yields Unicode scalar values; `bytes()` yields raw UTF-8 bytes.

```rust
fn main() {
    let word = "héllo";
    for c in word.chars() { print!("[{c}]"); }
    println!(" {} chars", word.chars().count());

    for b in word.bytes() { print!("{b:02x} "); }
    println!("({} bytes)", word.len());

    for (i, c) in word.char_indices().filter(|(_, c)| !c.is_ascii()) {
        println!("non-ASCII {c:?} at byte {i}");
    }
    for line in "one\ntwo".lines() { println!("line: {line}"); }
}
```

Output:

```text
[h][é][l][l][o] 5 chars
68 c3 a9 6c 6c 6f (6 bytes)
non-ASCII 'é' at byte 1
line: one
line: two
```

### 5. Maps

Iterating a `HashMap` yields `(&K, &V)` pairs in an **unspecified** order; use `BTreeMap` (or sort) when order matters.

```rust
use std::collections::BTreeMap;

fn main() {
    let mut stock = BTreeMap::from([("pear", 3), ("apple", 5), ("fig", 0)]);

    for (fruit, qty) in &stock {
        println!("{fruit:>6}: {qty}");
    }
    for qty in stock.values_mut() {
        *qty += 10;
    }
    let keys: Vec<_> = stock.keys().collect();
    println!("{keys:?} {:?}", stock.values().collect::<Vec<_>>());
}
```

Output:

```text
 apple: 5
   fig: 0
  pear: 3
["apple", "fig", "pear"] [15, 10, 13]
```

---

## Notes / Pitfalls

- **Loops over `v` consume it.** If you still need the collection, iterate `&v`. The compiler error is `borrow of moved value`.
- **`step_by(0)` panics.** The step must be at least 1.
- **Descending ranges are empty.** `for i in 5..0` runs zero times; write `(0..5).rev()`.
- **`for` is not an expression with a value.** To compute a result, use iterator methods like `sum`, `max`, `find` or `collect` (see [iterators](../collections-and-iterators/02-iterators)).
- **Don't index strings by position** with `s[i]` — it doesn't compile; use `chars()` or `char_indices()`.

---

## See also

- [Iterators](../collections-and-iterators/02-iterators) — the adapters you can put after `in`
- [References and borrowing](../ownership-and-borrowing/02-references-and-borrowing) — why `&v` vs `v` matters
- [Strings and slices](../variables-and-types/03-strings-and-slices) — UTF-8 details
- [Operators](../program-structure/05-operators) — range expressions
- [Loop pitfalls](./05-loop-pitfalls)

Next: [`break`, `continue` and labels](./04-break-continue-and-labels)
