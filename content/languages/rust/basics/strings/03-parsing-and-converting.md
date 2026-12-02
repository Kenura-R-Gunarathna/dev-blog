---
title: "Parsing & Converting"
date: 2026-12-02
description: "Turning text into numbers with parse, values into text with to_string and format!, char to digit and code point conversions, and moving between String and bytes."
tags: [rust, basics, strings]
lang: rust
topic: fundamentals
---

# Parsing & Converting

Converting between text and other types is explicit in Rust: there's no implicit `"5" + 1`. Text becomes a value through `str::parse` (backed by the `FromStr` trait), which returns a `Result` because input can be wrong. Values become text through `to_string` (backed by `Display`) or `format!`. Characters and bytes have their own small, precise conversion functions.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.parse::&lt;<i>T</i>&gt;() -&gt; Result&lt;<i>T</i>, <i>T</i>::Err&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>value</i>.to_string() -&gt; String</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>c</i>.to_digit(<i>radix</i>) -&gt; Option&lt;u32&gt;    char::from_digit(<i>n</i>, <i>radix</i>) -&gt; Option&lt;char&gt;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>c</i> as u32    char::from_u32(<i>n</i>) -&gt; Option&lt;char&gt;    char::from(<i>byte</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.as_bytes()    String::from_utf8(<i>vec</i>) -&gt; Result&lt;String, FromUtf8Error&gt;</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>i64::from_str_radix(<i>s</i>, <i>radix</i>) -&gt; Result&lt;i64, ParseIntError&gt;</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

- **(1)** `T` is any type implementing `FromStr`. The target type comes from the turbofish (`::<T>`) *or* from an annotation like `let n: u8 = s.parse()?`.
- **(2)** available for every type implementing `Display`.
- **(3)** digit value of a character in a base (2–36), and back.
- **(4)** Unicode code point ↔ `char`. `u32 → char` is fallible because not every number is a valid scalar value; `u8 → char` always succeeds.
- **(5)** view a string's UTF-8 bytes; build a `String` from bytes, checking validity.
- **(6)** parse with a base, e.g. hex or binary text (no `0x` prefix allowed).

---

## Explanation

`parse` is strict: no surrounding whitespace, no thousands separators, no trailing characters. Integers reject a decimal point; `bool` accepts only `true` and `false`. Every failure returns a typed error (`ParseIntError`, `ParseFloatError`, `ParseBoolError`…) that implements `Display`, so it can be printed or propagated with `?`.

Implement `FromStr` for your own types and `parse` works for them too; implement `Display` and you get `to_string` for free.

---

## Examples

### 1. `parse` for numbers, bools and chars

```rust
fn main() {
    let a: i32 = "-42".parse().unwrap();
    let b = "3.5".parse::<f64>().unwrap();
    let c: bool = "true".parse().unwrap();
    let d: char = "x".parse().unwrap();
    println!("{a} {b} {c} {d}");

    println!("{:?}", " 7".parse::<i32>());
    println!("{:?}", "7.0".parse::<i32>());
    println!("{:?}", "300".parse::<u8>());
    println!("{:?}", "".parse::<u8>());
    println!("{:?}", "1e3".parse::<f64>());
    println!("{:?}", "yes".parse::<bool>());

    match "12x".parse::<u32>() {
        Ok(n) => println!("got {n}"),
        Err(e) => println!("error: {e}"),
    }
}
```

Output:

```text
-42 3.5 true x
Err(ParseIntError { kind: InvalidDigit })
Err(ParseIntError { kind: InvalidDigit })
Err(ParseIntError { kind: PosOverflow })
Err(ParseIntError { kind: Empty })
Ok(1000.0)
Err(ParseBoolError)
error: invalid digit found in string
```

### 2. Numbers to strings, with formatting and radix

```rust
fn main() {
    let n = 255;
    let s1 = n.to_string();
    let s2 = format!("{n:08.3}");
    let s3 = format!("{:.2}", 2.0_f64 / 3.0);
    let hex = format!("{n:x}");
    println!("{s1} {s2} {s3} {hex}");

    println!("{:?}", i64::from_str_radix("ff", 16));
    println!("{:?}", u8::from_str_radix("1010", 2));
    println!("{:?}", i32::from_str_radix("-z", 36));
    let without_prefix = "0x1F".trim_start_matches("0x");
    println!("{:?}", u32::from_str_radix(without_prefix, 16));
}
```

Output:

```text
255 00000255 0.67 ff
Ok(255)
Ok(10)
Ok(-35)
Ok(31)
```

Precision (`.3`) is ignored for integers, so `{n:08.3}` is just zero-padding to width 8.

### 3. `char` ↔ digit and `char` ↔ code point

```rust
fn main() {
    println!("{:?} {:?} {:?}", '7'.to_digit(10), 'f'.to_digit(16), 'g'.to_digit(16));
    println!("{:?} {:?}", char::from_digit(7, 10), char::from_digit(11, 16));

    let digits: Vec<u32> = "2026".chars().filter_map(|c| c.to_digit(10)).collect();
    println!("{digits:?} sum={}", digits.iter().sum::<u32>());

    println!("{} {} {}", 'A' as u32, 'é' as u32, '🦀' as u32);
    println!("{:?} {:?}", char::from_u32(0x41), char::from_u32(0xD800));
    println!("{} {}", char::from(97u8), (b'a' + 2) as char);
    println!("{}", ('a'..='e').map(|c| c.to_ascii_uppercase()).collect::<String>());
}
```

Output:

```text
Some(7) Some(15) None
Some('7') Some('b')
[2, 0, 2, 6] sum=10
65 233 129408
Some('A') None
a c
ABCDE
```

`0xD800` is a UTF-16 surrogate, not a valid `char`, hence `None`. Avoid the C habit of `c as u8 - b'0'` for digits; `to_digit` validates the input.

### 4. Strings and bytes

```rust
fn main() {
    let s = "héllo";
    println!("{:?}", s.as_bytes());
    let bytes: Vec<u8> = s.bytes().collect();
    println!("{}", bytes.len());

    let ok = String::from_utf8(vec![82, 117, 115, 116]);
    println!("{ok:?}");

    let bad = String::from_utf8(vec![0x66, 0x6f, 0xff]);
    println!("{bad:?}");
    println!("{}", String::from_utf8_lossy(&[0x66, 0x6f, 0xff]));

    let text = std::str::from_utf8(b"borrowed").unwrap(); // &[u8] -> &str, no copy
    println!("{text}");
}
```

Output:

```text
[104, 195, 169, 108, 108, 111]
6
Ok("Rust")
Err(FromUtf8Error { bytes: [102, 111, 255], error: Utf8Error { valid_up_to: 2, error_len: Some(1) } })
fo�
borrowed
```

`from_utf8_lossy` replaces invalid sequences with `U+FFFD` (�) instead of failing — handy for logs, wrong for data you need to round-trip.

### 5. Your own type with `FromStr` and `Display`

```rust
use std::fmt;
use std::str::FromStr;

#[derive(Debug)]
struct Rgb(u8, u8, u8);

impl FromStr for Rgb {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let hex = s.strip_prefix('#').ok_or("missing #")?;
        if hex.len() != 6 {
            return Err(format!("expected 6 hex digits, got {}", hex.len()));
        }
        let part = |i: usize| u8::from_str_radix(&hex[i..i + 2], 16).map_err(|e| e.to_string());
        Ok(Rgb(part(0)?, part(2)?, part(4)?))
    }
}

impl fmt::Display for Rgb {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "rgb({}, {}, {})", self.0, self.1, self.2)
    }
}

fn main() {
    for input in ["#ff8000", "ff8000", "#abc", "#zz0000"] {
        match input.parse::<Rgb>() {
            Ok(c) => println!("{input} -> {c} / {}", c.to_string().len()),
            Err(e) => println!("{input} -> error: {e}"),
        }
    }
}
```

Output:

```text
#ff8000 -> rgb(255, 128, 0) / 16
ff8000 -> error: missing #
#abc -> error: expected 6 hex digits, got 3
#zz0000 -> error: invalid digit found in string
```

---

## Notes / Pitfalls

- **Trim before parsing input.** `"42\n".parse::<i32>()` is an `InvalidDigit` error.
- **Type inference needs a hint.** `let n = s.parse().unwrap();` fails with `type annotations needed` unless `n` is used in a way that fixes its type.
- **`as` between numbers is not parsing** and can silently truncate (`300 as u8 == 44`). For fallible numeric conversion use `u8::try_from(300)`, which returns an `Err`.
- **Float parsing accepts `inf`, `NaN` and exponents**; validate ranges yourself if those are not acceptable.
- **`to_string()` on a `&str`** allocates a copy; `String::from(s)` and `s.to_owned()` do the same thing.

---

## See also

- [Reading input and command-line args](../program-structure/04-reading-input-and-command-line-args) — where the text usually comes from
- [Common std traits](../traits-and-generics/04-common-std-traits) — `FromStr`, `Display`, `From`/`TryFrom`
- [Scalar and compound types](../variables-and-types/02-scalar-and-compound-types) — `as` casts
- [Panic, `Result` and `?`](../error-handling/01-panic-result-and-the-question-mark)

Next: [Unit tests and assertions](../testing/01-unit-tests-and-assertions)
