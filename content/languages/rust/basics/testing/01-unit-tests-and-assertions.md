---
title: "Unit Tests & Assertions"
date: 2026-12-02
description: "Writing unit tests in a #[cfg(test)] module, using assert!, assert_eq! and assert_ne! with messages, comparing floats, returning Result from tests, and running cargo test with filters and flags."
tags: [rust, basics, testing]
lang: rust
topic: fundamentals
---

# Unit Tests & Assertions

Testing is built into Rust and Cargo — no framework to install. A test is any function marked `#[test]`; it passes if it returns normally and fails if it panics. Unit tests usually live **in the same file** as the code they test, inside a `tests` module that is compiled only for `cargo test`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#[cfg(test)] mod tests { use super::*; #[test] fn <i>name</i>() { … } }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>assert!(<i>cond</i>)    assert!(<i>cond</i>, <i>fmt</i>, <i>args…</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>assert_eq!(<i>left</i>, <i>right</i>)    assert_ne!(<i>left</i>, <i>right</i>, <i>fmt</i>, <i>args…</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>#[test] fn <i>name</i>() -&gt; Result&lt;(), <i>E</i>&gt; { …?; Ok(()) }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>cargo test [<i>filter</i>] [-- <i>--nocapture</i> <i>--test-threads=N</i> …]</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** `#[cfg(test)]` excludes the module from normal builds; `use super::*` brings the parent module's items — **including private ones** — into scope.
- **(2)** fails if `cond` is `false`. The optional message is `format!`-style.
- **(3)** compare with `==` / `!=` and print both values on failure, so the types must implement `PartialEq` and `Debug`.
- **(4)** a test may return `Result`; returning `Err` fails it, which lets you use `?` instead of `unwrap()`.
- **(5)** arguments **before** `--` go to Cargo (a name filter, `--lib`, `-p crate`); arguments **after** `--` go to the test binary.

---

## Explanation

`cargo test` compiles your crate with `cfg(test)` enabled, builds a test runner binary, and runs every `#[test]` function — **in parallel threads** by default, in no guaranteed order. Output printed by passing tests is captured and hidden; output from failing tests is shown in the failure report.

Useful flags after `--`:

| Flag | Effect |
|---|---|
| `--nocapture` | show `println!` output from passing tests too |
| `--test-threads=1` | run tests one at a time (for tests sharing files, env vars, ports) |
| `--exact` | the filter must match the full test path |
| `--list` | list tests without running them |
| `--ignored` / `--include-ignored` | run `#[ignore]`d tests |

---

## Examples

### 1. A library with a test module

`src/lib.rs`:

```rust
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}

pub fn average(values: &[f64]) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    Some(values.iter().sum::<f64>() / values.len() as f64)
}

pub fn progress_label(p: i32) -> String {
    format!("{}%", clamp_percent(p))
}

fn clamp_percent(p: i32) -> i32 {
    p.clamp(0, 100)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_two_numbers() {
        assert_eq!(add(2, 3), 5);
    }

    #[test]
    fn add_is_commutative() {
        assert_eq!(add(4, -1), add(-1, 4), "order should not matter");
        assert_ne!(add(1, 1), 3);
    }

    #[test]
    fn average_of_empty_is_none() {
        assert!(average(&[]).is_none());
    }

    #[test]
    fn average_with_tolerance() {
        let avg = average(&[0.1, 0.2]).unwrap();
        // assert_eq!(avg, 0.15) would fail: avg is 0.15000000000000002
        assert!((avg - 0.15).abs() < 1e-9, "avg was {avg}");
    }

    #[test]
    fn private_functions_are_testable() {
        println!("clamping...");
        assert_eq!(clamp_percent(150), 100);
        assert_eq!(clamp_percent(-5), 0);
    }

    #[test]
    fn parses_number() -> Result<(), std::num::ParseIntError> {
        let n: i32 = "42".parse()?;
        assert_eq!(add(n, 1), 43);
        Ok(())
    }
}
```

`cargo test` (order of the `ok` lines varies between runs, because tests run in parallel):

```text
     Running unittests src/lib.rs (target/debug/deps/calc-7fe7880af657a988)

running 6 tests
test tests::add_is_commutative ... ok
test tests::adds_two_numbers ... ok
test tests::average_of_empty_is_none ... ok
test tests::private_functions_are_testable ... ok
test tests::average_with_tolerance ... ok
test tests::parses_number ... ok

test result: ok. 6 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

   Doc-tests calc

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

### 2. What a failure looks like

Add a test with a wrong expectation:

```rust
#[test]
fn broken_on_purpose() {
    let label = progress_label(250);
    assert_eq!(label, "250%", "label for {} was wrong", 250);
}
```

```text
test tests::broken_on_purpose ... FAILED

failures:

---- tests::broken_on_purpose stdout ----

thread 'tests::broken_on_purpose' (31295390) panicked at src/lib.rs:57:9:
assertion `left == right` failed: label for 250 was wrong
  left: "100%"
 right: "250%"
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


failures:
    tests::broken_on_purpose

test result: FAILED. 6 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

error: test failed, to rerun pass `--lib`
```

A test returning `Err` fails with the error's `Debug` form instead of a panic message:

```text
---- tests::parses_number stdout ----
Error: ParseIntError { kind: InvalidDigit }
```

### 3. Filtering and showing output

The filter is a substring of the test path, so `average` matches two tests:

```text
$ cargo test average
running 2 tests
test tests::average_of_empty_is_none ... ok
test tests::average_with_tolerance ... ok

test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 4 filtered out; finished in 0.00s
```

By default `println!` in a passing test is swallowed. `--nocapture` shows it:

```text
$ cargo test private -- --nocapture
running 1 test
clamping...
test tests::private_functions_are_testable ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 5 filtered out; finished in 0.00s
```

`cargo test -- --test-threads=1` runs tests sequentially and in alphabetical order, which also makes the output deterministic.

---

## Notes / Pitfalls

- **Never compare floats with `assert_eq!`** unless the value is exactly representable. Use a tolerance: `(a - b).abs() < 1e-9`, or relative tolerance for large magnitudes.
- **`left`/`right` have no special meaning.** Put the actual value first and the expected second consistently, so failures read naturally.
- **Tests run in parallel.** Tests that touch the same file, env var or global state can fail randomly; give each its own temp dir, or use `--test-threads=1`.
- **`debug_assert!`** checks only in debug builds; in tests, use the plain `assert!` family.
- **Prefer `?` over `unwrap()`** in tests returning `Result` — the failure shows the error instead of "called `Result::unwrap()` on an `Err` value".

---

## See also

- [Integration and doc tests](./02-integration-and-doc-tests)
- [`should_panic`, `ignore` and test organization](./03-should-panic-ignore-and-test-organization)
- [Panic, `Result` and `?`](../error-handling/01-panic-result-and-the-question-mark)
- [Modules, crates and visibility](../modules-and-cargo/01-modules-crates-and-visibility) — why `use super::*` sees private items

Next: [Integration and doc tests](./02-integration-and-doc-tests)
