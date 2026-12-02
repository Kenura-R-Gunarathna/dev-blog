---
title: "break, continue & Labels"
date: 2026-12-02
description: "Skipping iterations with continue, exiting with break, using loop labels to control nested loops, and breaking out of labeled blocks."
tags: [rust, basics, loops]
lang: rust
topic: fundamentals
---

# `break`, `continue` & Labels

`break` exits a loop immediately; `continue` skips the rest of the current pass and starts the next one. By default both apply to the **innermost** loop. A **label** — a name starting with an apostrophe, like `'outer` — lets them target any enclosing loop, which replaces the "found flag" variables and `goto`s of other languages.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>break;     break <i>value</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>continue;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>'<i>label</i>: for … { … break '<i>label</i>; … continue '<i>label</i>; … }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>let <i>x</i> = '<i>label</i>: { … break '<i>label</i> <i>value</i>; … <i>tail</i> };</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">since 1.65</span>
  </div>
</div>

- **(1)** exits the innermost loop. A value is allowed only when that loop is a `loop`.
- **(2)** jumps to the next iteration: for `for`, the next item; for `while`, the condition check.
- **(3)** labels go on `loop`, `while` or `for`; `break 'label` / `continue 'label` act on that loop, from any depth.
- **(4)** a labeled **block** (not a loop) can be exited early with `break 'label value`; otherwise it evaluates to its tail expression. `continue` is not allowed for blocks.

---

## Explanation

- `break` and `continue` are expressions of type `!` (never), so they fit anywhere a value is expected, e.g. `let n = match s.parse() { Ok(n) => n, Err(_) => continue };`.
- Labels are scoped to the loop they annotate. Using an undeclared label is a compile error (`use of undeclared label`).
- Unused labels produce a warning (`unused_labels`), so a stray label can't hide a logic error.

---

## Examples

### 1. `continue` to skip, `break` to stop

```rust
fn main() {
    for n in 1..=20 {
        if n % 3 != 0 {
            continue; // not a multiple of 3
        }
        if n > 12 {
            break;
        }
        print!("{n} ");
    }
    println!();
}
```

Output:

```text
3 6 9 12 
```

### 2. `continue` in a `match` to skip bad data

Because `continue` has type `!`, it can sit in a `match` arm that otherwise must produce a number.

```rust
fn main() {
    let raw = ["10", "x", "25", "", "7"];
    let mut sum = 0;
    for s in raw {
        let n: i32 = match s.parse() {
            Ok(n) => n,
            Err(_) => {
                println!("skipping {s:?}");
                continue;
            }
        };
        sum += n;
    }
    println!("sum = {sum}");
}
```

Output:

```text
skipping "x"
skipping ""
sum = 42
```

### 3. Breaking out of nested loops with a label

Without a label, `break` would only leave the inner loop and the search would continue.

```rust
fn main() {
    let grid = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
    let target = 5;
    let mut found = None;

    'rows: for (r, row) in grid.iter().enumerate() {
        for (c, &cell) in row.iter().enumerate() {
            if cell == target {
                found = Some((r, c));
                break 'rows;
            }
        }
    }
    println!("{found:?}");
}
```

Output:

```text
Some((1, 1))
```

### 4. `continue 'outer` and `break 'label value`

`continue 'outer` abandons the rest of the inner loop *and* moves the outer loop on. A labeled `loop` can also return a value from deep inside.

```rust
fn main() {
    let words = ["apple", "sky", "rhythm", "tree"];
    'words: for w in words {
        for c in w.chars() {
            if "aeiou".contains(c) {
                continue 'words; // has a vowel: skip this word
            }
        }
        println!("no vowels: {w}");
    }

    let mut x = 0;
    let pair = 'search: loop {
        x += 1;
        for y in 1..x {
            if x * x + y * y == 100 {
                break 'search (x, y);
            }
        }
    };
    println!("{pair:?}");
}
```

Output:

```text
no vowels: sky
no vowels: rhythm
(8, 6)
```

### 5. Labeled blocks for early exit without a loop

A labeled block is useful for "validate, bail out early with a fallback" logic that isn't a loop and isn't worth its own function.

```rust
fn classify(input: &str) -> &'static str {
    let kind = 'check: {
        if input.is_empty() {
            break 'check "empty";
        }
        if input.parse::<f64>().is_ok() {
            break 'check "number";
        }
        "text"
    };
    kind
}

fn main() {
    for s in ["", "3.5", "hi"] {
        println!("{s:?} -> {}", classify(s));
    }
}
```

Output:

```text
"" -> empty
"3.5" -> number
"hi" -> text
```

---

## Notes / Pitfalls

- **Unlabeled `break` inside `match` inside a loop** breaks the loop (there is no `switch` fall-through to break out of).
- **`continue` in a `while` loop** skips any manual counter update at the bottom of the body; put the increment first or use `for`.
- **Labels are not `goto`.** You can only jump *out* of enclosing loops/blocks, never into one or sideways.
- **Prefer iterator methods** when the loop is really a search: `grid.iter().flatten().position(|&c| c == target)` or `find` often replaces a labeled break.
- **Closures don't see outer labels.** `break` inside a closure passed to `for_each` is an error; use a real `for` loop or `try_for_each`.

---

## See also

- [`loop`](./01-loop) — `break value`
- [`for` and ranges](./03-for-and-ranges)
- [Loop pitfalls](./05-loop-pitfalls)
- [Iterators](../collections-and-iterators/02-iterators) — `find`, `position`, `any`, `take_while`

Next: [Loop pitfalls](./05-loop-pitfalls)
