---
title: "should_panic, ignore & Test Organization"
date: 2026-12-02
description: "Expecting panics with #[should_panic(expected)], skipping slow tests with #[ignore], structuring tests with helpers and nested modules, loading fixtures with include_str!, using temp directories, and testing private functions."
tags: [rust, basics, testing]
lang: rust
topic: fundamentals
---

# `should_panic`, `ignore` & Test Organization

Once a crate has more than a handful of tests, a few attributes and habits keep the suite readable and fast: `#[should_panic]` asserts that invalid input really is rejected, `#[ignore]` parks slow tests until you ask for them, helper functions and nested modules remove repetition, and fixtures plus temp directories keep file-based tests isolated.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#[test] #[should_panic] fn <i>name</i>() { … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>#[test] #[should_panic(expected = "<i>substring</i>")] fn <i>name</i>() { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>#[test] #[ignore] fn …    #[ignore = "<i>reason</i>"]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>include_str!("<i>path relative to this file</i>") -&gt; &amp;'static str</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>cargo test -- --ignored    cargo test -- --include-ignored</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** the test passes only if the body panics. Any panic counts — even one from a bug you didn't expect.
- **(2)** additionally requires the panic message to **contain** `substring`. Prefer this form.
- **(3)** compiled but skipped by default; the reason appears in the output.
- **(4)** embeds a file's contents into the test binary at compile time — no runtime path issues. `include_bytes!` does the same for binary data.
- **(5)** run only the ignored tests, or everything.

---

## Explanation

A test module is an ordinary module, so you can nest modules (`mod parsing { … }`) to group related tests, put non-`#[test]` helper functions next to them, and use `use super::*` at each level. Test names then become paths like `tests::parsing::loads_fixture`, which is exactly what the `cargo test <filter>` substring matches — `cargo test parsing` runs one group.

Because unit tests live inside the crate, they can call **private** functions directly. Integration tests in `tests/` cannot; that is by design.

`#[should_panic]` cannot be used on a test that returns `Result`; for those, assert on the `Err` value instead (`assert!(result.is_err())` or `matches!`).

---

## Examples

### 1. The code under test

`src/lib.rs` of a crate named `inventory` (with `tempfile` added via `cargo add --dev tempfile`):

```rust
use std::collections::BTreeMap;
use std::path::Path;

pub struct Inventory {
    items: BTreeMap<String, u32>,
}

impl Inventory {
    pub fn new() -> Self {
        Inventory { items: BTreeMap::new() }
    }

    pub fn add(&mut self, name: &str, qty: u32) {
        *self.items.entry(name.to_string()).or_insert(0) += qty;
    }

    pub fn take(&mut self, name: &str, qty: u32) {
        let have = self.items.get_mut(name).expect("unknown item");
        if *have < qty {
            panic!("not enough {name}: have {have}, want {qty}");
        }
        *have -= qty;
    }

    pub fn qty(&self, name: &str) -> u32 {
        self.items.get(name).copied().unwrap_or(0)
    }

    pub fn from_csv(text: &str) -> Self {
        let mut inv = Inventory::new();
        for line in text.lines() {
            if let Some((name, qty)) = parse_line(line) {
                inv.add(name, qty);
            }
        }
        inv
    }

    pub fn save(&self, path: &Path) -> std::io::Result<()> {
        let body: String = self.items.iter().map(|(k, v)| format!("{k},{v}\n")).collect();
        std::fs::write(path, body)
    }
}

fn parse_line(line: &str) -> Option<(&str, u32)> {
    let (name, qty) = line.split_once(',')?;
    Some((name.trim(), qty.trim().parse().ok()?))
}
```

And a fixture file, `tests/fixtures/stock.csv`:

```text
apple,3
pear,0
fig,12
```

### 2. The organized test module

Appended to the same `src/lib.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    // Helper: a known starting state for many tests
    fn stocked() -> Inventory {
        let mut inv = Inventory::new();
        inv.add("apple", 5);
        inv.add("pear", 2);
        inv
    }

    mod taking {
        use super::*;

        #[test]
        fn reduces_quantity() {
            let mut inv = stocked();
            inv.take("apple", 3);
            assert_eq!(inv.qty("apple"), 2);
        }

        #[test]
        #[should_panic(expected = "not enough pear")]
        fn too_many_panics() {
            stocked().take("pear", 10);
        }

        #[test]
        #[should_panic]
        fn unknown_item_panics() {
            stocked().take("kiwi", 1);
        }
    }

    mod parsing {
        use super::*;

        #[test]
        fn private_parse_line() {
            assert_eq!(parse_line("fig, 7"), Some(("fig", 7)));
            assert_eq!(parse_line("fig"), None);
            assert_eq!(parse_line("fig,x"), None);
        }

        #[test]
        fn loads_fixture() {
            let csv = include_str!("../tests/fixtures/stock.csv");
            let inv = Inventory::from_csv(csv);
            assert_eq!(inv.qty("fig"), 12);
            assert_eq!(inv.qty("pear"), 0);
        }
    }

    #[test]
    fn saves_to_temp_dir() -> std::io::Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("stock.csv");
        stocked().save(&path)?;
        assert_eq!(std::fs::read_to_string(&path)?, "apple,5\npear,2\n");
        Ok(()) // `dir` and its contents are deleted when dropped
    }

    #[test]
    #[ignore = "slow: simulates a full warehouse"]
    fn huge_inventory() {
        let mut inv = Inventory::new();
        for i in 0..1_000_000 {
            inv.add(&format!("item{i}"), 1);
        }
        assert_eq!(inv.qty("item999999"), 1);
    }
}
```

`cargo test -- --test-threads=1`:

```text
running 7 tests
test tests::huge_inventory ... ignored, slow: simulates a full warehouse
test tests::parsing::loads_fixture ... ok
test tests::parsing::private_parse_line ... ok
test tests::saves_to_temp_dir ... ok
test tests::taking::reduces_quantity ... ok
test tests::taking::too_many_panics - should panic ... ok
test tests::taking::unknown_item_panics - should panic ... ok

test result: ok. 6 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

`cargo test -- --ignored` runs just the slow one:

```text
running 1 test
test tests::huge_inventory ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 6 filtered out; finished in 1.19s
```

### 3. When the expected message doesn't match

If the code panics for a *different* reason than the test expects, `expected` catches it. With `expected = "out of stock"`:

```text
running 1 test
test tests::taking::too_many_panics - should panic ... FAILED

failures:

---- tests::taking::too_many_panics stdout ----

thread 'tests::taking::too_many_panics' (31306032) panicked at src/lib.rs:20:13:
not enough pear: have 2, want 10
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
note: panic did not contain expected string
      panic message: "not enough pear: have 2, want 10"
 expected substring: "out of stock"
```

A bare `#[should_panic]` like `unknown_item_panics` would have passed no matter what panicked.

---

## Notes / Pitfalls

- **Prefer returning errors over panics** in library APIs; then test with `assert!(matches!(result, Err(MyError::NotFound)))` instead of `should_panic`.
- **`include_str!` paths are relative to the source file**, not the crate root. `env!("CARGO_MANIFEST_DIR")` gives the crate root for runtime paths.
- **Never write test output into the repo.** Use `tempfile::tempdir()` so parallel tests don't collide and nothing is left behind.
- **Ignored tests rot.** Run `cargo test -- --include-ignored` in CI (perhaps nightly) so they keep compiling *and* passing.
- **Helpers can be generic builders.** A `fn inventory_with(items: &[(&str, u32)]) -> Inventory` scales better than many fixed helpers.

---

## See also

- [Unit tests and assertions](./01-unit-tests-and-assertions)
- [Integration and doc tests](./02-integration-and-doc-tests) — the `tests/` directory
- [Benchmarks, coverage and tools](./04-benchmarks-coverage-and-tools)
- [Panic, `Result` and `?`](../error-handling/01-panic-result-and-the-question-mark)

Next: [Benchmarks, coverage and tools](./04-benchmarks-coverage-and-tools)
