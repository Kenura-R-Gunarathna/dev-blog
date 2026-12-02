---
title: "while & while let"
date: 2026-12-02
description: "Condition-driven loops with while, and pattern-driven loops with while let for draining stacks, queues, iterators and channels."
tags: [rust, basics, loops]
lang: rust
topic: fundamentals
---

# `while` & `while let`

`while` repeats its body as long as a `bool` condition is `true`, checking it **before** each pass. `while let` repeats as long as a value **matches a pattern** — the idiomatic way to keep taking items out of something until it returns `None`. Use them when the number of iterations isn't known up front and there is no collection to `for` over.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>while <i>condition</i> { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>while let <i>pattern</i> = <i>expression</i> { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>while let <i>pat</i> = <i>expr</i> &amp;&amp; <i>condition</i> { <i>body</i> }</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since 1.88, edition 2024</span>
  </div>
</div>

- **(1)** `condition` must be a `bool` — there is no "truthy" integer or `Option`. Parentheses are not needed.
- **(2)** `expression` is evaluated before each pass. If it matches `pattern`, the bindings are available in `body`; if not, the loop ends.
- **(3)** let chains: combine a pattern with extra `bool` conditions (or more `let`s) using `&&`.

---

## Explanation

**`while`:**

1. Evaluate `condition`. If `false`, exit.
2. Run `body`.
3. Go back to step 1.

**`while let`:** it is shorthand for

```rust
loop {
    match expression {
        pattern => { body }
        _ => break,
    }
}
```

Both forms evaluate to `()` — you cannot `break` with a value from them (use [`loop`](./01-loop) for that). `break` and `continue` work as usual.

---

## Examples

### 1. Countdown and a convergence loop

```rust
fn main() {
    let mut n = 3;
    while n > 0 {
        print!("{n}... ");
        n -= 1;
    }
    println!("liftoff!");

    // Halve until below a tolerance: iteration count is not known up front
    let mut x = 100.0_f64;
    let mut steps = 0;
    while x >= 1.0 {
        x /= 2.0;
        steps += 1;
    }
    println!("{steps} halvings -> {x}");
}
```

Output:

```text
3... 2... 1... liftoff!
7 halvings -> 0.78125
```

### 2. Draining a stack with `while let`

`Vec::pop` returns `Option<T>`: `Some(item)` while there are items, `None` when empty. That is exactly what `while let` is for.

```rust
fn main() {
    let mut stack = vec!["a", "b", "c"];
    while let Some(top) = stack.pop() {
        println!("popped {top}, {} left", stack.len());
    }
    println!("stack empty: {}", stack.is_empty());
}
```

Output:

```text
popped c, 2 left
popped b, 1 left
popped a, 0 left
stack empty: true
```

Mutating `stack` inside the body is fine here: the `pop()` borrow ends before the body runs.

### 3. Breadth-first traversal with a `VecDeque`

A work queue that grows while you process it can't be a `for` loop, but it's a natural `while let`.

```rust
use std::collections::VecDeque;

fn main() {
    // children of node i
    let tree: Vec<Vec<usize>> = vec![vec![1, 2], vec![3], vec![4, 5], vec![], vec![], vec![]];
    let mut queue = VecDeque::from([0]);
    let mut order = Vec::new();

    while let Some(node) = queue.pop_front() {
        order.push(node);
        queue.extend(&tree[node]);
    }
    println!("{order:?}");
}
```

Output:

```text
[0, 1, 2, 3, 4, 5]
```

### 4. Stepping an iterator manually, and let chains

Calling `next()` yourself lets you consume extra items mid-loop — here, a `-o` flag eats the following argument. The second loop uses a 2024-edition let chain to stop at the first negative number.

```rust
fn main() {
    let args = ["-v", "-o", "out.txt", "input.rs"];
    let mut it = args.iter();
    while let Some(arg) = it.next() {
        match *arg {
            "-o" => println!("output = {:?}", it.next()),
            "-v" => println!("verbose on"),
            other => println!("file {other}"),
        }
    }

    let readings = [3, 8, -1, 5];
    let mut i = 0;
    while let Some(&r) = readings.get(i) && r >= 0 {
        println!("reading {r}");
        i += 1;
    }
}
```

Output:

```text
verbose on
output = Some("out.txt")
file input.rs
reading 3
reading 8
```

---

## Notes / Pitfalls

- **Forgetting to update the condition** is the classic infinite `while`. If the loop variable is changed only in some branches, consider a `for` over a range instead.
- **`while true` → `loop`.** The compiler warns: `denote infinite loops with loop { ... }`.
- **No `do … while`.** For "run at least once", write `loop { body; if !cond { break; } }`.
- **Index loops are a smell.** `while i < v.len() { … v[i] … i += 1 }` works but a `for` over `&v` is clearer and has no bounds checks — see [loop pitfalls](./05-loop-pitfalls).
- **Let chains need edition 2024.** On older editions write `while let Some(&r) = readings.get(i) { if r < 0 { break; } … }`.

---

## See also

- [`loop`](./01-loop) — when you need `break value`
- [`for` and ranges](./03-for-and-ranges)
- [Enums and pattern matching](../structs-and-enums/02-enums-and-pattern-matching) — the patterns `while let` accepts
- [Vec, HashMap and BTreeMap](../collections-and-iterators/01-vec-hashmap-and-btreemap)

Next: [`for` and ranges](./03-for-and-ranges)
