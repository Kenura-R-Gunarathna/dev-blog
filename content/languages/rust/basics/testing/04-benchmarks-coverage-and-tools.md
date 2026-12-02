---
title: "Benchmarks, Coverage & Tools"
date: 2026-12-02
description: "Measuring performance with criterion, running tests faster with cargo-nextest, measuring coverage with cargo-llvm-cov, and short introductions to property testing with proptest and snapshot testing with insta."
tags: [rust, basics, testing]
lang: rust
topic: fundamentals
---

# Benchmarks, Coverage & Tools

The built-in test runner covers correctness. For everything around it — *how fast* is this, *how much* of the code do the tests exercise, *what inputs* did I forget — the ecosystem has a few standard tools. None of them replace `cargo test`; they plug into it.

| Tool | Kind | Install |
|---|---|---|
| `criterion` | benchmarking library | `cargo add --dev criterion` |
| `cargo-nextest` | faster test runner | `cargo install cargo-nextest --locked` |
| `cargo-llvm-cov` | code coverage | `cargo install cargo-llvm-cov` |
| `proptest` | property-based testing | `cargo add --dev proptest` |
| `insta` | snapshot testing | `cargo add --dev insta` (+ `cargo install cargo-insta`) |

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>c.bench_function("<i>name</i>", |b| b.iter(|| <i>work</i>(black_box(<i>input</i>))));</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>cargo bench [<i>filter</i>]</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>cargo nextest run    cargo llvm-cov [--html | --lcov --output-path lcov.info]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>proptest! { #[test] fn <i>name</i>(<i>x</i> in <i>strategy</i>) { prop_assert!(…); } }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>insta::assert_snapshot!(<i>value</i>)    insta::assert_debug_snapshot!(<i>value</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** a criterion benchmark: `b.iter` runs the closure many times; `std::hint::black_box` stops the optimizer from deleting or constant-folding the work.
- **(2)** builds with optimizations and runs every target in `benches/`.
- **(3)** drop-in replacements for `cargo test` that run tests faster or collect coverage.
- **(4)** a test run against many generated inputs; on failure, proptest **shrinks** to a minimal counterexample.
- **(5)** compares a value against a stored `.snap` file instead of an inline expected value.

---

## Explanation

Rust's own `#[bench]` attribute is still unstable (nightly only), so stable projects use **criterion**: it warms up, collects 100 samples, reports a confidence interval, and compares against the previous run. Benchmarks live in `benches/` and need `harness = false` in `Cargo.toml` so criterion supplies the `main`.

**nextest** runs each test in its own process, in parallel across test binaries, with clearer output and retries for flaky tests. It does not run doc tests — keep `cargo test --doc` in CI as well.

**cargo-llvm-cov** uses LLVM's source-based instrumentation to report line, region and function coverage; `--html` writes a browsable report to `target/llvm-cov/html/`.

---

## Examples

### 1. A criterion benchmark

`Cargo.toml`:

```toml
[dev-dependencies]
criterion = "0.7"

[[bench]]
name = "fib_bench"
harness = false
```

`src/lib.rs`:

```rust
pub fn fib_recursive(n: u64) -> u64 {
    if n < 2 { n } else { fib_recursive(n - 1) + fib_recursive(n - 2) }
}

pub fn fib_iterative(n: u64) -> u64 {
    let (mut a, mut b) = (0, 1);
    for _ in 0..n {
        (a, b) = (b, a + b);
    }
    a
}
```

`benches/fib_bench.rs`:

```rust
use criterion::{Criterion, criterion_group, criterion_main};
use fib::{fib_iterative, fib_recursive};
use std::hint::black_box;

fn bench_fib(c: &mut Criterion) {
    c.bench_function("fib_recursive 20", |b| b.iter(|| fib_recursive(black_box(20))));
    c.bench_function("fib_iterative 20", |b| b.iter(|| fib_iterative(black_box(20))));
}

criterion_group!(benches, bench_fib);
criterion_main!(benches);
```

`cargo bench` (timings depend on your machine):

```text
Benchmarking fib_recursive 20: Collecting 100 samples in estimated 5.0556 s (232k iterations)
fib_recursive 20        time:   [20.854 µs 20.937 µs 21.034 µs]
Found 12 outliers among 100 measurements (12.00%)
  4 (4.00%) high mild
  8 (8.00%) high severe

Benchmarking fib_iterative 20: Collecting 100 samples in estimated 5.0000 s (695M iterations)
fib_iterative 20        time:   [7.0414 ns 7.0661 ns 7.1033 ns]
```

The three numbers are the lower bound, estimate and upper bound of the mean. On the next run criterion adds a `change:` line saying whether performance improved or regressed. HTML reports land in `target/criterion/`.

### 2. Faster runs and coverage

```text
$ cargo nextest run                     # all tests, one process each
$ cargo nextest run parsing             # same substring filters as cargo test
$ cargo nextest run --retries 2         # re-run flaky failures
$ cargo llvm-cov                        # coverage summary table in the terminal
$ cargo llvm-cov --html --open          # browsable per-line report
$ cargo llvm-cov --lcov --output-path lcov.info   # for Codecov / IDE gutters
```

nextest prints one `PASS`/`FAIL` line per test with its duration and a final summary; `cargo llvm-cov` prints a table of regions, functions and lines covered per file, with a `TOTAL` row at the bottom.

### 3. Property testing with `proptest`

Instead of picking inputs, describe them (`0u64..25`, `".*"` for any string) and state a property that must always hold. Added to `src/lib.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    proptest! {
        #[test]
        fn iterative_matches_recursive(n in 0u64..25) {
            prop_assert_eq!(fib_iterative(n), fib_recursive(n));
        }

        #[test]
        fn fib_stays_small(n in 0u64..50) {   // deliberately wrong
            prop_assert!(fib_iterative(n) < 10_000, "fib({}) too big", n);
        }
    }
}
```

The first property passes for all 256 generated cases. The second fails, and proptest shrinks the input to the **smallest** failing value (abridged output):

```text
test tests::fib_stays_small ... FAILED
proptest: Saving this and future failures in .../fib/proptest-regressions/lib.txt
Test failed: fib(21) too big at src/lib.rs:34.
minimal failing input: n = 21
```

Commit the `proptest-regressions/` directory so that failing case is retried on every future run.

### 4. Snapshot testing with `insta`

Snapshots shine when the expected value is large or tedious to write by hand (rendered text, JSON, `Debug` output).

```rust
pub fn slugify(title: &str) -> String {
    title.split_whitespace().map(|w| w.to_lowercase()).collect::<Vec<_>>().join("-")
}

#[test]
fn slug_snapshot() {
    insta::assert_snapshot!(slugify("  Hello  Rust World "));
}
```

The first run fails and writes a pending `.snap.new` file. Accept it with `cargo insta review` (interactive) or `INSTA_UPDATE=always cargo test`, which produces `src/snapshots/fib__tests__slug_snapshot.snap`:

```text
---
source: src/lib.rs
expression: "slugify(\"  Hello  Rust World \")"
---
hello-rust-world
```

From then on, any change in output fails the test with a diff, and you decide whether it's a bug or a new expected value.

---

## Notes / Pitfalls

- **Benchmark release code only.** `cargo bench` already uses the optimized `bench` profile; timing a debug build is meaningless.
- **Forgetting `black_box`** can let the compiler compute the result at compile time, producing suspiciously fast nanosecond timings.
- **Noisy machines give noisy numbers.** Close other programs, and don't compare results across different machines.
- **Coverage is a guide, not a goal.** 100% line coverage doesn't mean the assertions are meaningful; property tests often find more bugs per line.
- **Review snapshot diffs carefully** — blindly accepting them turns snapshot tests into no-ops.

---

## See also

- [Unit tests and assertions](./01-unit-tests-and-assertions)
- [`should_panic`, `ignore` and test organization](./03-should-panic-ignore-and-test-organization)
- [Cargo dependencies, features and workspaces](../modules-and-cargo/02-cargo-dependencies-features-and-workspaces) — dev-dependencies and `[[bench]]` targets
- [Iterators](../collections-and-iterators/02-iterators)

Next: [Modules, crates and visibility](../modules-and-cargo/01-modules-crates-and-visibility)
