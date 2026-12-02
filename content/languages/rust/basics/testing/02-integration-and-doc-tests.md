---
title: "Integration & Doc Tests"
date: 2026-12-02
description: "Testing a crate's public API from the tests/ directory, sharing helpers through a common module, and writing doc tests with ignore, no_run, should_panic and compile_fail."
tags: [rust, basics, testing]
lang: rust
topic: fundamentals
---

# Integration & Doc Tests

Unit tests check pieces from the inside. **Integration tests** check your library the way a user would: each file in `tests/` is compiled as a separate crate that can only reach your **public** API. **Doc tests** are the code examples in your `///` comments, compiled and run by `cargo test` so documentation can never silently go stale.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>tests/<i>name</i>.rs   →   its own test crate, uses <i>your_crate</i>::…</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>tests/common/mod.rs  +  mod common;  in each test file</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>/// ```  …  ```     /// ```should_panic | no_run | ignore | compile_fail</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>/// # <i>hidden line</i></code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>cargo test --test <i>name</i>    cargo test --doc    cargo test --lib</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** every top-level `.rs` file in `tests/` becomes a test binary. Functions still need `#[test]`; no `#[cfg(test)]` module is needed.
- **(2)** shared helpers go in a **subdirectory** module (`tests/common/mod.rs`), which Cargo does not treat as a test crate of its own.
- **(3)** a fenced block in a doc comment is a test. The attribute after the fence changes how it's treated (table below).
- **(4)** lines starting with `# ` are compiled but hidden from the rendered docs — perfect for `use` lines and setup.
- **(5)** run only one integration file, only doc tests, or only unit tests.

---

## Explanation

| Doc-test attribute | Compiled? | Run? | Passes when |
|---|---|---|---|
| *(none)* | yes | yes | it runs without panicking |
| `should_panic` | yes | yes | it panics |
| `no_run` | yes | no | it compiles (good for network/file code) |
| `compile_fail` | yes | — | compilation **fails** |
| `ignore` | no | no | always reported as ignored |
| `text` | no | no | not a test at all, just text |

Each doc test is wrapped in an implicit `fn main() { … }` and links against your crate as an external user, so it must `use your_crate::…`. Doc tests only run for **library** crates (`lib.rs`), not for binaries.

---

## Examples

### 1. A library with doc tests

`src/lib.rs` of a crate named `shapes`:

````rust
/// A rectangle.
#[derive(Debug, PartialEq)]
pub struct Rect {
    pub w: u32,
    pub h: u32,
}

impl Rect {
    /// Creates a rectangle.
    ///
    /// ```
    /// use shapes::Rect;
    ///
    /// let r = Rect::new(3, 4);
    /// assert_eq!(r.area(), 12);
    /// ```
    ///
    /// Panics if either side is zero:
    ///
    /// ```should_panic
    /// shapes::Rect::new(0, 4);
    /// ```
    pub fn new(w: u32, h: u32) -> Rect {
        assert!(w > 0 && h > 0, "sides must be positive");
        Rect { w, h }
    }

    /// Area in square units.
    ///
    /// ```
    /// # use shapes::Rect;
    /// # let r = Rect::new(2, 5);
    /// assert_eq!(r.area(), 10);
    /// ```
    pub fn area(&self) -> u32 {
        self.w * self.h
    }

    /// Saves to disk — compiled but not run:
    ///
    /// ```no_run
    /// let r = shapes::Rect::new(1, 1);
    /// std::fs::write("/data/rect.txt", format!("{:?}", r)).unwrap();
    /// ```
    ///
    /// Pseudo-code, not compiled:
    ///
    /// ```ignore
    /// let r = load_from_cloud()?;
    /// ```
    ///
    /// Sides are `u32`, so this must not compile:
    ///
    /// ```compile_fail
    /// let r = shapes::Rect::new(-1, 2);
    /// ```
    pub fn describe(&self) -> String {
        format!("{}x{}", self.w, self.h)
    }
}
````

### 2. Integration tests with a shared helper

```text
shapes/
├── Cargo.toml
├── src/lib.rs
└── tests/
    ├── common/
    │   └── mod.rs
    ├── area.rs
    └── equality.rs
```

`tests/common/mod.rs`:

```rust
use shapes::Rect;

pub fn square(side: u32) -> Rect {
    Rect::new(side, side)
}
```

`tests/area.rs`:

```rust
mod common;

use shapes::Rect;

#[test]
fn area_of_square() {
    let sq = common::square(3);
    assert_eq!(sq.area(), 9);
}

#[test]
fn describe_uses_w_by_h() {
    assert_eq!(Rect::new(2, 7).describe(), "2x7");
}
```

`tests/equality.rs`:

```rust
mod common;

#[test]
fn squares_of_same_side_are_equal() {
    assert_eq!(common::square(4), common::square(4));
}
```

### 3. Running everything

`cargo test` runs unit tests, then each integration test binary, then doc tests (the line numbers point at each example's opening fence):

```text
     Running unittests src/lib.rs (target/debug/deps/shapes-ab37fff3bddeb1c5)

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

     Running tests/area.rs (target/debug/deps/area-c7742748bc4944e2)

running 2 tests
test area_of_square ... ok
test describe_uses_w_by_h ... ok

test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

     Running tests/equality.rs (target/debug/deps/equality-653d26f23561c6d9)

running 1 test
test squares_of_same_side_are_equal ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

   Doc-tests shapes

running 5 tests
test src/lib.rs - Rect::describe (line 48) ... ignored
test src/lib.rs - Rect::describe (line 41) - compile ... ok
test src/lib.rs - Rect::area (line 30) ... ok
test src/lib.rs - Rect::new (line 20) - should panic ... ok
test src/lib.rs - Rect::new (line 11) ... ok

test result: ok. 4 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.00s


running 1 test
test src/lib.rs - Rect::describe (line 54) - compile fail ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.03s

all doctests ran in 1.20s; merged doctests compilation took 0.61s
```

Since edition 2024, doc tests are **merged** into a single binary where possible, which makes them much faster; `compile_fail` tests still run separately (the second block above).

---

## Notes / Pitfalls

- **`tests/common.rs` is a mistake.** A top-level file becomes its own test crate and shows up as `running 0 tests`; use `tests/common/mod.rs`.
- **Unused helper warnings.** Each test crate includes `common` separately, so a helper used by only one file triggers `dead_code` in the others; add `#![allow(dead_code)]` at the top of `common/mod.rs`.
- **Binary crates can't be integration-tested directly.** Move logic into `src/lib.rs` and keep `main.rs` thin; tests then `use your_crate::…`.
- **Prefer `no_run` over `ignore`** — it still catches API changes that break compilation.
- **`compile_fail` can pass for the wrong reason** (a typo also fails to compile). Keep those examples tiny.

---

## See also

- [Unit tests and assertions](./01-unit-tests-and-assertions)
- [`should_panic`, `ignore` and test organization](./03-should-panic-ignore-and-test-organization)
- [Comments and doc comments](../program-structure/03-comments-and-doc-comments) — rustdoc sections and links
- [Modules, crates and visibility](../modules-and-cargo/01-modules-crates-and-visibility)

Next: [`should_panic`, `ignore` and test organization](./03-should-panic-ignore-and-test-organization)
