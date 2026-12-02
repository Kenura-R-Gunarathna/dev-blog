---
title: "Comments & Doc Comments"
date: 2026-12-02
description: "Line and block comments, /// and //! doc comments, the standard rustdoc sections, intra-doc links, and generating HTML docs with cargo doc."
tags: [rust, basics, documentation]
lang: rust
topic: fundamentals
---

# Comments & Doc Comments

Rust has ordinary comments that the compiler ignores, and **doc comments** that are really attributes: `rustdoc` turns them into HTML documentation, and code blocks inside them are compiled and run as tests. Good doc comments are the reason crates on docs.rs feel consistent.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>// <i>line comment</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>/* <i>block comment</i> /* <i>nested</i> */ */</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>/// <i>outer doc comment</i> (documents the next item)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>//! <i>inner doc comment</i> (documents the enclosing item)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>[`<i>Item</i>`] / [<i>text</i>](<i>path::Item</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** runs to the end of the line. This is the idiomatic choice for almost all comments.
- **(2)** can span lines and — unlike C — **nests**, so you can comment out code that already contains block comments.
- **(3)** `///` is sugar for `#[doc = "…"]` on the item that follows: a function, struct, field, enum variant, trait, module.
- **(4)** `//!` documents the thing it sits *inside*; put it at the top of `lib.rs`/`main.rs` (the crate) or a module file.
- **(5)** intra-doc links: rustdoc resolves item paths in brackets to the right HTML page and warns when they don't resolve.

---

## Explanation

Doc comments are Markdown. By convention the first paragraph is a one-line summary (it appears in search results and module listings), followed by headed sections:

| Section | Use it when |
|---|---|
| `# Examples` | always, for public items — these run as doc tests |
| `# Panics` | the function can panic (say exactly when) |
| `# Errors` | it returns `Result` — list the error cases |
| `# Safety` | it is `unsafe fn` — state what the caller must guarantee |

`cargo doc` builds HTML into `target/doc/`; `cargo doc --open` opens it in a browser and `--no-deps` skips your dependencies. Fenced code in a doc comment defaults to Rust and is compiled by `cargo test` (see [integration and doc tests](../testing/02-integration-and-doc-tests)).

---

## Examples

### 1. Ordinary comments

Comments do not affect output; the nested block comment shows that `/* */` pairs balance.

```rust
fn main() {
    // Single-line comment: explain *why*, not *what*.
    let width = 80; // trailing comments are fine too

    /* A block comment
       /* can contain another block comment */
       and still ends here. */
    let height = /* inline */ 24;

    println!("{width}x{height}");
}
```

Output:

```text
80x24
```

### 2. A documented library crate

`src/lib.rs` of a small crate named `geom`:

````rust
//! # geom
//!
//! Tiny geometry helpers used to demonstrate rustdoc.

/// A point in 2D space.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Point {
    /// Horizontal position.
    pub x: f64,
    /// Vertical position.
    pub y: f64,
}

/// Returns the Euclidean distance between two [`Point`]s.
///
/// # Examples
///
/// ```
/// use geom::{distance, Point};
///
/// let a = Point { x: 0.0, y: 0.0 };
/// let b = Point { x: 3.0, y: 4.0 };
/// assert_eq!(distance(a, b), 5.0);
/// ```
pub fn distance(a: Point, b: Point) -> f64 {
    ((b.x - a.x).powi(2) + (b.y - a.y).powi(2)).sqrt()
}

/// Divides a segment into `parts` equal pieces and returns one piece's length.
///
/// See also [`distance`] and [`f64::sqrt`].
///
/// # Panics
///
/// Panics if `parts` is zero.
pub fn piece_len(a: Point, b: Point, parts: u32) -> f64 {
    assert!(parts > 0, "parts must be non-zero");
    distance(a, b) / parts as f64
}
````

Running `cargo test --doc` compiles and runs the example under `# Examples`:

```text
running 1 test
test src/lib.rs - distance (line 18) ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s
```

### 3. `cargo doc` and broken links

Suppose you add an item whose doc comment links to a misspelled name, `Pointt`. `cargo doc` still succeeds but warns:

```text
$ cargo doc --no-deps
 Documenting geom v0.1.0 (/home/me/geom)
warning: unresolved link to `Pointt`
  --> src/lib.rs:41:40
   |
41 | /// Uses a link that does not exist: [`Pointt`].
   |                                        ^^^^^^ no item named `Pointt` in scope
   |
   = help: to escape `[` and `]` characters, add '\' before them like `\[` or `\]`
   = note: `#[warn(rustdoc::broken_intra_doc_links)]` on by default

warning: `geom` (lib doc) generated 1 warning
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.91s
   Generated /home/me/geom/target/doc/geom/index.html
```

In CI, run `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps` to turn these into errors.

---

## Notes / Pitfalls

- **`///` must precede an item.** A doc comment before a `let` statement or at the end of a block triggers `unused_doc_comments` warnings — use `//` there.
- **`//!` only at the top.** Inner doc comments must come before any items in the file or module.
- **Doc examples are real tests.** If an example is outdated it fails `cargo test`; that is a feature. Hide setup lines by prefixing them with `# ` inside the code block.
- **Lint missing docs.** Add `#![warn(missing_docs)]` to `lib.rs` to get a warning for every undocumented public item.
- **Don't comment out code long-term.** Delete it; version control remembers.

---

## See also

- [Integration and doc tests](../testing/02-integration-and-doc-tests) — `ignore`, `no_run`, `should_panic` in doc examples
- [Modules, crates and visibility](../modules-and-cargo/01-modules-crates-and-visibility) — what counts as a public item
- [Printing and formatting](./02-printing-and-formatting)

Next: [Reading input and command-line arguments](./04-reading-input-and-command-line-args)
