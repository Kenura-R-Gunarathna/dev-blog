---
title: "Scalar & Compound Types"
date: 2026-12-02
description: "Rust's integers, floats, bool and char; explicit numeric conversions with as, From and TryFrom; overflow behaviour; tuples, arrays and the unit type; and the float pitfalls that matter for financial data."
tags: [rust, basics, types, integers, floats]
lang: rust
topic: fundamentals
---

# Scalar & Compound Types

Rust is statically typed and **never converts numbers implicitly** — not even `i32` to `i64`. That's the main difference from C/C++ to get used to.

---

## 1. Integers

| Signed | Unsigned | Size |
|---|---|---|
| `i8` | `u8` | 8 bits |
| `i16` | `u16` | 16 bits |
| `i32` (default) | `u32` | 32 bits |
| `i64` | `u64` | 64 bits |
| `i128` | `u128` | 128 bits |
| `isize` | `usize` | pointer size (64 bits on most targets, **32 on wasm32**) |

- `usize` is the type for **indexes and lengths** (`vec.len()`, `slice[i]`).
- Timestamps in milliseconds need `i64`/`u64` (they overflow `i32` in 1970 + 24 days).

```rust
let open_time_ms: u64 = 1_733_097_600_000;
let idx: usize = 42;
let hex = 0xFF;  let bin = 0b1010;  let byte = b'A';   // literals: hex, binary, byte (u8)
let typed = 5u8;                                        // suffix picks the type
```

### Overflow

```rust
let x: u8 = 255;
// let y = x + 1;     // debug build: panic "attempt to add with overflow"; release: wraps to 0
```

Say what you want explicitly:

```rust
let a = x.wrapping_add(1);      // 0
let b = x.checked_add(1);       // None
let c = x.saturating_add(1);    // 255
let (d, overflowed) = x.overflowing_add(1); // (0, true)

let gap = later_ms.saturating_sub(earlier_ms);   // never underflows below 0 on u64
```

`saturating_sub` is the everyday tool for "difference of two unsigned timestamps" where reordering could make it negative.

---

## 2. Floats

`f64` (default) and `f32`. Always IEEE-754.

```rust
let price: f64 = 97_080.2;
let wire: f32 = price as f32;   // narrowing: ~7 significant digits survive
```

Things that bite:

```rust
assert!(0.1 + 0.2 != 0.3);                       // classic binary floating-point
assert!((0.1_f64 + 0.2 - 0.3).abs() < 1e-12);    // compare with a tolerance instead

let nan = f64::NAN;
assert!(nan != nan);                             // NaN is not equal to itself
assert!(nan.is_nan());
let unknown = f64::NAN;                          // useful as "unknown" marker...
assert!(!unknown.is_finite());                   // ...test with is_finite()/is_nan()
```

- Floats implement `PartialEq`/`PartialOrd` but **not** `Eq`/`Ord`/`Hash` (because of `NaN`). So `f64` can't be a `HashMap`/`BTreeMap` key or be sorted with `.sort()`:

```rust
let mut v = vec![3.0, 1.0, 2.0];
// v.sort();                                      // error: f64: Ord not satisfied
v.sort_by(|a, b| a.total_cmp(b));                 // ok: total order (NaN sorts last)
let key = (price * 1e8).round() as i64;           // scaled integer key for maps
let bits = price.to_bits();                       // u64 bit pattern: hashable cache key
```

> [!WARNING]
> Don't store money in floats when you need exact accounting. For display (charts) `f64` is fine; for balances use integers of the smallest unit or a decimal crate (`rust_decimal`).

---

## 3. `bool` and `char`

```rust
let is_bullish: bool = close >= open;
let c: char = 'é';          // a Unicode scalar value, 4 bytes — NOT a byte
let up = '▲';
```

`char` is not `u8`. A `String` is UTF-8 bytes, so `s.len()` counts bytes, and `s.chars()` iterates `char`s — see [Strings & Slices](./03-strings-and-slices).

---

## 4. Conversions

```rust
let a: i32 = 300;

// `as` — always compiles, may truncate/wrap/saturate silently
let b = a as u8;              // 44 (300 mod 256)
let c = 3.9_f64 as i64;       // 3 (truncates toward zero)
let d = -1.0_f64 as u32;      // 0 (float→int saturates)
let e = f64::NAN as i64;      // 0

// From / Into — only for lossless conversions
let f: i64 = i64::from(a);    // i32 → i64 always fits
let g: i64 = a.into();        // same thing, type from the annotation
let h: f64 = f64::from(a);    // i32 → f64 is exact

// TryFrom / TryInto — fallible conversions return Result
let i = u8::try_from(a);      // Err(TryFromIntError) — 300 doesn't fit
let j: Result<u16, _> = a.try_into();   // Ok(300)

// Parsing text
let k: f64 = "97080.2".parse().unwrap();
let l = "abc".parse::<f64>();           // Err(ParseFloatError)
```

Rule of thumb: prefer `From`/`TryFrom`; use `as` for float↔int or when wrap/truncate is exactly what you mean (and comment it).

---

## 5. Tuples

Fixed-size, mixed types:

```rust
let bounds: (f64, f64) = (96_950.0, 97_100.0);
let (lo, hi) = bounds;                  // destructure
println!("{} {}", bounds.0, bounds.1);  // or index

fn min_max(v: &[f64]) -> (f64, f64) { /* ... */ (0.0, 0.0) }   // multiple return values
```

Tuples are great as **compound keys** (they're `Eq + Hash + Ord` when their parts are):

```rust
let cache_key = (candles.len(), last_open_ms, last_close.to_bits());
if cache_key != self.cache_key { /* recompute */ }
```

The empty tuple `()` is the **unit type** — the "no value" type that functions without a return type actually return.

---

## 6. Arrays

Fixed length known at compile time, stored inline (on the stack when local):

```rust
let ohlc: [f64; 4] = [97_000.0, 97_100.0, 96_950.0, 97_080.2];
let zeros = [0u8; 32];                  // 32 bytes, all zero
let first = ohlc[0];
let n = ohlc.len();                     // 4

let colour: [u8; 4] = [16, 185, 129, 255];   // RGBA
let [r, g, b, a] = colour;                    // destructuring
```

- Out-of-bounds indexing **panics** at runtime (no undefined behaviour). Use `.get(i)` to get an `Option`.
- For growable lists use `Vec<T>` — see [Collections](../collections-and-iterators/01-vec-hashmap-and-btreemap).
- Converting a slice to an array is fallible: `let b: [u8; 8] = bytes[0..8].try_into().unwrap();`

---

## 7. Type Aliases

```rust
type Price = f64;
type StreamChangeHandler = Box<dyn Fn(&str, &str)>;
```

An alias is just another name — `Price` and `f64` are interchangeable. If you want the compiler to keep them apart, use a **newtype** struct: `struct Price(f64);` (see [Structs](../structs-and-enums/01-structs-and-methods)).

---

## Common Mistakes

- Mixing types in arithmetic: `let avg = sum / count;` where `sum: f64`, `count: usize` → `error[E0277]: cannot divide f64 by usize`. Write `sum / count as f64`.
- `usize` subtraction going below zero (`i - 1` when `i == 0`) → panic in debug. Use `checked_sub`/`saturating_sub` or `i.checked_sub(1).map(...)`.
- Assuming `usize` is 64-bit — it's 32-bit in WebAssembly builds.
- Using `as` to narrow without thinking (`len as u16`).

## Next

- [Strings & Slices](./03-strings-and-slices)
