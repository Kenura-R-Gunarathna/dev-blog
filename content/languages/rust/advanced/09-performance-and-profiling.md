---
title: "Performance & Profiling"
date: 2026-12-02
description: "Making Rust fast on purpose: release profiles, criterion benchmarks, flamegraphs with perf and samply, cutting allocations, iterators and bounds-check elimination, inlining, a first look at SIMD, and LTO/PGO."
tags: [rust, advanced, performance]
lang: rust
topic: advanced
---

# Performance & Profiling

Rust's defaults are fast, but "fast by default" is not "optimal". The workflow is always the same: **build with the right profile, measure with a benchmark, find the hot spot with a profiler, change one thing, measure again**. The techniques below are ordered roughly by payoff-to-effort.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>[profile.release] lto = "fat" codegen-units = 1 panic = "abort"</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>[profile.profiling] inherits = "release" debug = true</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>#[inline]</code> / <code>#[inline(always)]</code> / <code>#[inline(never)]</code> / <code>#[cold]</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>std::hint::black_box(x)</code><span class="syntax-num">(4) <span class="std-badge">since 1.66</span></span></div>
  <div class="syntax-row"><code>RUSTFLAGS="-C target-cpu=native" cargo build --release</code><span class="syntax-num">(5)</span></div>
</div>

1. **Release profile knobs** — whole-program link-time optimisation, a single codegen unit (better optimisation, slower builds), and abort-on-panic (smaller code, no unwinding).
2. **Custom profile** — release optimisations plus debug symbols so profilers can show function names and lines.
3. **Inlining hints** — `#[inline]` makes a function inlinable *across crates*; `#[cold]` marks unlikely paths.
4. **Optimisation barrier** — stops the compiler deleting work in benchmarks.
5. **Target CPU** — enable every instruction set extension of the build machine (AVX2, etc.); the binary may not run on older CPUs.

---

## Explanation

### Profile settings that matter

| Setting | Default (release) | Effect |
|---|---|---|
| `opt-level` | `3` | `"s"`/`"z"` optimise for size (wasm, embedded) |
| `lto` | `false` (thin-local) | `"thin"` or `"fat"`: inline across crates, typically 5–20 % faster |
| `codegen-units` | `16` | `1` gives the optimiser the whole crate at once |
| `panic` | `"unwind"` | `"abort"` drops landing pads; can't `catch_unwind` |
| `debug` | `false` | `true` or `"line-tables-only"` for profiling; no runtime cost |
| `strip` | `"debuginfo"` (when `debug` is off, since 1.77) | `"symbols"` for smaller shipped binaries |

### Tools

| Tool | Answers | Command |
|---|---|---|
| `criterion` | Is version B faster than A, with statistics? | `cargo bench` |
| `cargo flamegraph` | Where is CPU time spent? (perf on Linux, dtrace on macOS) | `cargo flamegraph --profile profiling --bin app` |
| `samply` | Same, opens Firefox Profiler UI; works on macOS/Linux/Windows | `samply record ./target/profiling/app` |
| `perf stat` | Cache misses, branch misses, IPC | `perf stat -e cache-misses ./app` |
| `dhat` / `heaptrack` | Who allocates, how often? | `dhat` crate as a global allocator |
| `cargo asm` / Compiler Explorer | Did it vectorise? Is the bounds check gone? | `cargo asm crate::func` |

---

## Examples

### 1. A criterion benchmark

```toml
# Cargo.toml
[dev-dependencies]
criterion = "0.5"

[[bench]]
name = "sum"
harness = false
```

```rust
// benches/sum.rs
use criterion::{criterion_group, criterion_main, Criterion};
use std::hint::black_box;

fn sum_indexed(v: &[u64]) -> u64 {
    let mut s = 0;
    for i in 0..v.len() { s += v[i]; }
    s
}

fn sum_iter(v: &[u64]) -> u64 {
    v.iter().sum()
}

fn bench(c: &mut Criterion) {
    let v: Vec<u64> = (0..10_000).collect();
    c.bench_function("sum_indexed", |b| b.iter(|| sum_indexed(black_box(&v))));
    c.bench_function("sum_iter", |b| b.iter(|| sum_iter(black_box(&v))));
}

criterion_group!(benches, bench);
criterion_main!(benches);
```

```text
sum_indexed             time:   [816.76 ns 828.79 ns 843.52 ns]
sum_iter                time:   [808.54 ns 810.37 ns 812.46 ns]
```

(Numbers from one Apple Silicon machine, with criterion's outlier lines trimmed; yours will differ, and run-to-run noise on a busy machine can easily be ±20 %.) They are effectively identical, and the generated assembly is the same: LLVM proves `i < v.len()` in the indexed loop and removes the bounds check, then vectorises both. Iterators are not magic-fast, they are **reliably** fast because there is no index to check.

### 2. Profiling with a flamegraph

```toml
[profile.profiling]
inherits = "release"
debug = true
```

```bash
cargo install flamegraph samply
cargo flamegraph --profile profiling --bin app -- --replay data/trades.bin
# or
cargo build --profile profiling && samply record ./target/profiling/app --replay data/trades.bin
```

Read the result bottom-up: the **widest** frames are where time goes. Typical findings in Rust programs: `memcpy` (large values moved by value), `__rust_alloc`/`malloc` (allocation churn), `<HashMap>::insert` (SipHash), and `fmt::write` (formatting in a hot loop).

### 3. Reducing allocations

```rust
use std::fmt::Write;

// Before: allocates a new String per row, and a Vec per call
fn render_slow(rows: &[(u32, f64)]) -> Vec<String> {
    rows.iter().map(|(id, px)| format!("{id}:{px:.2}")).collect()
}

// After: one buffer, reused; caller owns it across frames
fn render_into(rows: &[(u32, f64)], out: &mut String) {
    out.clear();                       // keeps the capacity
    for (id, px) in rows {
        let _ = writeln!(out, "{id}:{px:.2}");
    }
}

fn main() {
    let rows = [(1, 101.5), (2, 99.25)];
    println!("{:?}", render_slow(&rows));
    let mut buf = String::with_capacity(64);
    render_into(&rows, &mut buf);
    print!("{buf}");
}
```

```text
["1:101.50", "2:99.25"]
1:101.50
2:99.25
```

Checklist:

- `Vec::with_capacity` / `reserve` when the size is known.
- Reuse buffers across iterations (`clear()` keeps capacity); this matters most in per-frame UI code like an egui chart.
- Borrow (`&str`, `&[T]`, `Cow<'_, str>`) instead of cloning.
- `SmallVec`/`ArrayVec` for small collections that are usually tiny.
- `FxHashMap`/`ahash` when HashDoS resistance isn't needed.

### 4. Bounds-check elimination

```rust
// Bounds checks on a[i] and b[i] (out[i] is proven by the loop range);
// LLVM has to keep a checked path in case a or b is shorter than out
pub fn add_slow(a: &[f32], b: &[f32], out: &mut [f32]) {
    for i in 0..out.len() {
        out[i] = a[i] + b[i];
    }
}

// Re-slice to a common length up front: the compiler now knows every index is valid
pub fn add_fast(a: &[f32], b: &[f32], out: &mut [f32]) {
    let n = out.len();
    let (a, b) = (&a[..n], &b[..n]);   // one check each, here
    for i in 0..n {
        out[i] = a[i] + b[i];          // no checks, vectorised
    }
}

// Or skip indices entirely
pub fn add_zip(a: &[f32], b: &[f32], out: &mut [f32]) {
    for ((o, x), y) in out.iter_mut().zip(a).zip(b) {
        *o = x + y;
    }
}
```

`chunks_exact(8)` is the same idea for blocked loops: the compiler knows each chunk has exactly 8 elements. Use `get_unchecked` only after profiling shows a check survives *and* you can write the `SAFETY` argument.

### 5. Inlining and cold paths

```rust
#[inline]               // small, called from other crates: allow inlining there
pub fn mid(bid: f64, ask: f64) -> f64 { (bid + ask) * 0.5 }

#[cold]
#[inline(never)]        // keep the error formatting out of the hot loop's code
fn bad_tick(i: usize) -> ! {
    panic!("tick {i} has a negative price");
}

pub fn validate(prices: &[f64]) {
    for (i, &p) in prices.iter().enumerate() {
        if p < 0.0 { bad_tick(i); }
    }
}
```

Generic functions are already inlinable across crates (they are monomorphised in the caller). `#[inline(always)]` is rarely right; it can bloat code and slow things down.

### 6. A first look at SIMD

Start by letting LLVM auto-vectorise (examples 1 and 4 already do). When you need explicit SIMD on stable, use `std::arch` with runtime detection:

```rust
#[cfg(target_arch = "x86_64")]
fn sum_f32(xs: &[f32]) -> f32 {
    if is_x86_feature_detected!("avx2") {
        // SAFETY: we just checked the CPU supports AVX2
        unsafe { sum_avx2(xs) }
    } else {
        xs.iter().sum()
    }
}

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "avx2")]
unsafe fn sum_avx2(xs: &[f32]) -> f32 {
    // 8 independent accumulators: compiled with AVX2 enabled, LLVM keeps them
    // in one 256-bit register (vaddps ymm)
    let mut acc = [0.0f32; 8];
    let chunks = xs.chunks_exact(8);
    let tail: f32 = chunks.remainder().iter().sum();
    for c in chunks {
        for i in 0..8 { acc[i] += c[i]; }
    }
    acc.iter().sum::<f32>() + tail
}
```

Floating-point sums don't auto-vectorise by default (reordering changes rounding): a plain `xs.iter().sum()` compiles to scalar `vaddss` even with AVX2 enabled. Summing in several independent accumulators, as above with `chunks_exact(8)` and an `[f32; 8]` accumulator, fixes that (and changes the rounding slightly). Portable `std::simd` is still nightly-only; the `wide` and `pulp` crates offer stable portable SIMD.

### 7. LTO and PGO

```toml
[profile.release]
lto = "fat"
codegen-units = 1
```

Profile-guided optimisation feeds real execution counts back into the compiler:

```bash
cargo install cargo-pgo
cargo pgo build                  # instrumented binary
./target/x86_64-unknown-linux-gnu/release/app --replay data/trades.bin   # run a representative workload
cargo pgo optimize               # rebuild using the profile
```

Gains of 10–20 % are common for branchy code (parsers, interpreters, compilers); near zero for tight numeric loops.

---

## Pitfalls

- **Benchmarking a debug build.** `cargo run` without `--release` can be 10–50× slower; never draw conclusions from it.
- **Benchmarks that optimise away.** Without `black_box`, the compiler may compute the result at compile time and report picoseconds.
- **Micro-optimising cold code.** Profile first; the hot spot is rarely where you guessed.
- **`clone()` on `Arc` is cheap, on `Vec` is not.** Search hot paths for `.clone()`, `.to_string()`, `.collect::<Vec<_>>()` that is immediately iterated again.
- **`target-cpu=native` for distributed binaries** produces illegal-instruction crashes on older machines; use runtime detection or a baseline like `x86-64-v3`.

---

## See also

- [Iterators](/languages/rust/basics/collections-and-iterators/02-iterators) — the adaptors that compile to tight loops
- [Memory Layout & repr](./08-memory-layout-and-repr) — smaller types, better cache use
- [Custom painting, meshes & textures (egui)](/languages/rust/egui/03-custom-painting-meshes-and-textures) — where per-frame allocation matters
- [FlowLens rendering engine](/projects/flowlens-chart/03-rendering-engine-and-navigation) — a real hot loop

---

Next: [Type-Driven Design](./10-type-driven-design)
