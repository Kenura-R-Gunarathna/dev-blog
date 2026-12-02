---
title: "Operators"
date: 2026-12-02
description: "Arithmetic, integer division and remainder, comparison, short-circuit logic, bitwise and shift operators, compound assignment, ranges, and operator precedence in Rust."
tags: [rust, basics, operators]
lang: rust
topic: fundamentals
---

# Operators

Rust's operators look like C's, with a few deliberate differences: there is no `++`/`--`, no implicit numeric conversion (both sides of `+` must be the same type), conditions must be `bool`, and integer overflow is checked in debug builds. Every operator is backed by a trait in `std::ops` or `std::cmp`, which is how your own types can support them.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>a + b   a - b   a * b   a / b   a % b   -a</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>a == b   a != b   a &lt; b   a &lt;= b   a &gt; b   a &gt;= b</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>a &amp;&amp; b   a || b   !a</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>a &amp; b   a | b   a ^ b   !a   a &lt;&lt; n   a &gt;&gt; n</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>a += b   a -= b   a *= b   a /= b   a %= b   a &amp;= b   a |= b   a ^= b   a &lt;&lt;= n   a &gt;&gt;= n</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>a..b   a..=b   a..   ..b   ..=b   ..</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

- **(1)** arithmetic. Integer `/` truncates toward zero; `%` is the remainder and takes the sign of the **left** operand.
- **(2)** comparison; both sides must be the same type. Chaining like `a < b < c` is a compile error.
- **(3)** logical operators on `bool`; `&&` and `||` short-circuit.
- **(4)** bitwise on integers (`!` is bitwise NOT for integers, logical NOT for `bool`). `>>` is arithmetic for signed types, logical for unsigned.
- **(5)** compound assignment; the expression's value is `()`, so `a = b += 1` is not useful.
- **(6)** range expressions — they build `Range`, `RangeInclusive`, etc. values.

---

## Explanation

Precedence, from **highest** to **lowest** (operators on the same row are left-associative unless noted):

| Operators | Notes |
|---|---|
| method calls, field access, `?` | `x.len()`, `s.0`, `r?` |
| unary `-` `!` `*` `&` `&mut` | |
| `as` | `x as f64` |
| `*` `/` `%` | |
| `+` `-` | |
| `<<` `>>` | |
| `&` | bitwise AND |
| `^` | |
| `\|` | |
| `==` `!=` `<` `>` `<=` `>=` | require parentheses to chain |
| `&&` | |
| `\|\|` | |
| `..` `..=` | require parentheses to chain |
| `=` `+=` `-=` … | right-associative |
| `return` `break` closures | |

Unlike C, bitwise `&`, `^` and `|` bind **tighter** than comparisons, so `x & 1 == 0` means `(x & 1) == 0`, as you would expect. Parentheses still help readers.

---

## Examples

### 1. Integer division, remainder and overflow

```rust
fn main() {
    println!("{} {} {}", 7 / 2, -7 / 2, 7.0 / 2.0);
    println!("{} {} {}", 7 % 3, -7 % 3, 7 % -3);
    println!("{} {}", (-7i32).div_euclid(3), (-7i32).rem_euclid(3));

    let x: u8 = 250;
    println!("{:?} {:?}", x.checked_add(10), x.checked_add(5));
    println!("{} {}", x.wrapping_add(10), x.saturating_add(10));
    println!("{:?}", x.overflowing_add(10));
    println!("{}", 2i32.pow(10));
}
```

Output:

```text
3 -3 3.5
1 -1 1
-3 2
None Some(255)
4 255
(4, true)
1024
```

A plain `x + 10` on that `u8` would **panic** in a debug build (`attempt to add with overflow`) and wrap silently in release. Use `checked_*`, `wrapping_*` or `saturating_*` to state your intent. `rem_euclid` is what you want for "wrap an index around" (it is never negative).

### 2. Comparison and short-circuit logic

The right side of `&&` runs only if the left is `true`; for `||`, only if the left is `false`. This makes guards like "non-empty and first element is…" safe.

```rust
fn check(label: &str, result: bool) -> bool {
    println!("  evaluated {label}");
    result
}

fn main() {
    let v: Vec<i32> = vec![];
    let starts_with_one = !v.is_empty() && v[0] == 1; // v[0] never runs
    println!("{starts_with_one}");

    println!("false && ...");
    let _ = check("A", false) && check("B", true);
    println!("true || ...");
    let _ = check("C", true) || check("D", true);

    println!("{} {}", "apple" < "banana", (1, 'z') < (2, 'a'));
}
```

Output:

```text
false
false && ...
  evaluated A
true || ...
  evaluated C
true true
```

Strings compare lexicographically by bytes; tuples compare element by element.

### 3. Bitwise operators and shifts

```rust
fn main() {
    let a: u8 = 0b1100;
    let b: u8 = 0b1010;
    println!("{:04b} {:04b} {:04b}", a & b, a | b, a ^ b);
    println!("{:08b}", !a);
    println!("{} {}", 1u32 << 4, 256u32 >> 3);
    println!("{} {}", -16i32 >> 2, 0xF0u8 >> 4);

    let mut flags = 0u8;
    const READ: u8 = 1 << 0;
    const WRITE: u8 = 1 << 1;
    flags |= READ | WRITE;
    flags &= !WRITE; // clear a bit
    println!("read={} write={}", flags & READ != 0, flags & WRITE != 0);
}
```

Output:

```text
1000 1110 0110
11110011
16 32
-4 15
read=true write=false
```

### 4. Compound assignment — and no `++`

```rust
fn main() {
    let mut n = 10;
    n += 5;
    n *= 2;
    n -= 1;
    n /= 3;
    n %= 4;
    println!("{n}");

    let mut total = 0.0;
    total += 1.5; // both sides must be the same type
    total += f64::from(2u8);
    println!("{total}");
}
```

Output:

```text
1
3.5
```

Writing `n++;` is a compile error with a helpful suggestion:

```text
error: Rust has no postfix increment operator
 --> src/main.rs:3:6
  |
3 |     n++;
  |      ^^ not a valid postfix operator
  |
help: use `+= 1` instead
  |
3 -     n++;
3 +     n += 1;
  |
```

### 5. Ranges are values

```rust
fn main() {
    let r = 1..5;
    let ri = 1..=5;
    println!("{:?} len={} sum={}", r, r.len(), ri.clone().sum::<i32>());
    println!("{} {}", r.contains(&5), ri.contains(&5));

    let s = "hello world";
    println!("[{}] [{}] [{}]", &s[..5], &s[6..], &s[2..=4]);

    let grade = match 87 {
        90..=100 => 'A',
        80..90 => 'B',
        _ => 'C',
    };
    println!("{grade}");
}
```

Output:

```text
1..5 len=4 sum=15
false true
[hello] [world] [llo]
B
```

`1..5` is half-open (excludes `5`, so four items) while `1..=5` includes it. In patterns, `80..90` (exclusive range patterns) has been stable since Rust 1.80.

---

## Notes / Pitfalls

- **No implicit widening.** `let x: i64 = some_i32 + 1i64;` fails; convert with `i64::from(a)` (lossless) or `a as i64` (may truncate).
- **`as` can silently truncate.** `300i32 as u8` is `44`; float-to-int `as` saturates (`1e10 as i32` is `i32::MAX`) and `NaN as i32` is `0`.
- **`-x` on unsigned types doesn't exist.** `-(5u32)` is a compile error.
- **Operator overloading** is done by implementing traits like `Add`, `Mul`, `Neg`, `Index`, `PartialEq` and `PartialOrd`; see [common std traits](../traits-and-generics/04-common-std-traits).
- **`==` on floats** is exact; compare with a tolerance instead (see [unit tests and assertions](../testing/01-unit-tests-and-assertions)).

---

## See also

- [Scalar and compound types](../variables-and-types/02-scalar-and-compound-types) — integer sizes and `as` casts
- [`for` and ranges](../loops/03-for-and-ranges) — ranges in loops
- [Enums and pattern matching](../structs-and-enums/02-enums-and-pattern-matching) — range patterns in `match`
- [Common std traits](../traits-and-generics/04-common-std-traits)

Next: [`loop`](../loops/01-loop)
