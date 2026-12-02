---
title: "Strings & Slices"
date: 2026-12-02
description: "String vs &str, slices of arrays and vectors, UTF-8 and why you can't index a string by position, building strings with format! and push_str, common string methods, and choosing parameter types."
tags: [rust, basics, strings, slices, utf8]
lang: rust
topic: fundamentals
---

# Strings & Slices

Rust has two main string types, and the split confuses everyone at first:

| | `String` | `&str` |
|---|---|---|
| What | An **owned**, growable, heap-allocated UTF-8 buffer | A **borrowed view** into UTF-8 bytes owned by something else |
| Like (C++) | `std::string` | `std::string_view` |
| Can grow? | Yes (`push_str`) | No |
| Literals | — | `"hello"` is a `&'static str` (lives in the binary) |
| Get one from the other | `s.as_str()`, `&s` | `s.to_string()`, `String::from(s)`, `s.to_owned()` |

---

## 1. Slices in General

A **slice** is a reference to a contiguous run of elements: a pointer plus a length. `&str` is a slice of UTF-8 bytes; `&[T]` is a slice of any `T`.

```rust
let candles: Vec<f64> = vec![1.0, 2.0, 3.0, 4.0, 5.0];
let all: &[f64] = &candles;          // whole vector as a slice
let window: &[f64] = &candles[1..4]; // [2.0, 3.0, 4.0]  (end exclusive)
let tail = &candles[3..];            // [4.0, 5.0]
let head = &candles[..2];            // [1.0, 2.0]
let inclusive = &candles[1..=3];     // [2.0, 3.0, 4.0]
```

Functions should usually take **slices**, not owned collections — then they accept a `Vec`, an array, or part of either:

```rust
fn mean(values: &[f64]) -> f64 {
    values.iter().sum::<f64>() / values.len() as f64
}

mean(&candles);          // &Vec<f64> auto-converts to &[f64]
mean(&[1.0, 2.0]);       // array
mean(&candles[1..4]);    // sub-slice
```

Useful slice tools: `.len()`, `.is_empty()`, `.first()`, `.last()`, `.get(i)`, `.iter()`, `.windows(n)`, `.chunks(n)`, `.chunks_exact(n)`, `.split_at(i)`, `.binary_search_by_key(..)`, `.contains(..)`, `.starts_with(..)`.

```rust
// decode a run of 32-byte records
for record in bytes.chunks_exact(32) { /* record: &[u8] of length 32 */ }

// rolling pairs
for w in closes.windows(2) { let change = w[1] - w[0]; }
```

---

## 2. Creating and Building Strings

```rust
let a = String::new();
let b = String::from("BTCUSDT");
let c = "ETHUSDT".to_string();
let d = format!("{}@kline_{}", "btcusdt", "1m");     // like sprintf, returns String

let mut url = String::with_capacity(128);             // pre-allocate
url.push_str("https://fapi.binance.com/fapi/v1/klines?symbol=");
url.push_str(&symbol);                                 // push_str takes &str
url.push('&');                                         // push takes a char

let joined = ["a", "b", "c"].join("/");               // "a/b/c"
let combined = b + "-" + &c;                           // `+` takes String + &str, consumes b
```

`format!` placeholders:

```rust
let price = 97_080.2345;
format!("{price:.2}");        // "97080.23"   2 decimals
format!("{:>10.1}", price);   // right-aligned in 10 chars
format!("{:08.3}", 1.5);      // "0001.500"   zero-padded
format!("{:#X}", 255);        // "0xFF"
format!("{:?}", vec![1, 2]);  // Debug formatting: "[1, 2]"
format!("{{literal}}");       // "{literal}" — double the braces to escape
```

---

## 3. UTF-8: Why `s[0]` Doesn't Compile

```rust
let s = String::from("héllo");
// let c = s[0];
```

```text
error[E0277]: the type `str` cannot be indexed by `{integer}`
```

A `String` is UTF-8 bytes; characters are 1–4 bytes, so "the 0th element" is ambiguous (byte? char? grapheme?). Pick explicitly:

```rust
s.len();                         // 6 — BYTES (é is 2 bytes)
s.chars().count();               // 5 — chars
s.chars().next();                // Some('h')
s.bytes().next();                // Some(104)
&s[0..1];                        // "h" — byte range slicing works...
// &s[1..2];                     // ...but panics if it cuts a multi-byte char in half
s.char_indices();                // (byte_index, char) pairs, safe boundaries
```

For ASCII-only data (symbols, JSON keys, timeframes like `"15m"`), byte slicing is fine and fast.

---

## 4. Everyday String Methods

```rust
let raw = "  BTCUSDT  ";
raw.trim();                          // "BTCUSDT"
raw.trim().to_lowercase();           // "btcusdt"      (new String)
"1m".ends_with('m');                 // true
"btcusdt@aggTrade".contains("@agg"); // true
"a,b,c".split(',').collect::<Vec<_>>();   // ["a", "b", "c"]
"ETHUSDT|5m".split_once('|');        // Some(("ETHUSDT", "5m"))
"15m".split_at(2);                   // ("15", "m")
"97080.2".parse::<f64>();            // Ok(97080.2)
"key".replace("k", "K");             // "Key"
"Open Interest".replace([' ', '-', '_'], "");  // remove several chars at once
s.is_empty();
s.eq_ignore_ascii_case("BID");
```

Most of these return `&str` views into the original (no allocation); the ones that change content (`to_lowercase`, `replace`) return a new `String`.

---

## 5. Choosing Parameter and Field Types

| You need to | Use |
|---|---|
| Read a string in a function | `&str` (accepts `&String` too) |
| Store a string in a struct | `String` (the struct owns it) |
| Accept either and maybe keep it | `impl Into<String>` → call `.into()` |
| Return a new string | `String` |
| Return part of an input | `&str` tied to the input's lifetime |
| A compile-time constant | `&'static str` |

```rust
pub struct NetworkConfig {
    pub symbol: String,                 // owned
}

impl AnchoredVp {
    pub fn new(id: impl Into<String>) -> Self {   // accepts "abc" or String::from("abc")
        Self { id: id.into() }
    }
}

pub fn label(&self) -> &'static str {           // fixed text baked into the binary
    match self { Self::Buy => "Buy", Self::Sell => "Sell" }
}
```

---

## 6. Byte Strings and Other String Types

- `b"PAR1"` is a `&[u8; 4]`: handy for magic numbers — `data.starts_with(b"PAR1")`.
- `Vec<u8>` / `&[u8]`: raw bytes; convert with `String::from_utf8(v)` (fallible) or `std::str::from_utf8(&b)`.
- `OsString`/`Path`/`PathBuf`: file paths (not guaranteed UTF-8). Build paths with `PathBuf::from(..).join("file.wasm")`.
- `Cow<'a, str>`: "borrowed if possible, owned if needed".

---

## Common Mistakes

- Taking `&String` or `String` parameters where `&str` would do (forces callers to allocate).
- `s.len()` as a character count on non-ASCII text.
- `.to_string()` in a hot loop when a borrowed `&str` would work.
- Building strings with repeated `+` in a loop; use `String::with_capacity` + `push_str`, or `format!`/`join`.

## Next

- [Control Flow & Functions](../control-flow-and-functions/01-if-match-and-loops)
