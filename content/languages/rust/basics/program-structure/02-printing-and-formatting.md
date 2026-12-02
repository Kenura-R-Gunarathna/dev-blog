---
title: "Printing & Formatting"
date: 2026-12-02
description: "The print!/println!/eprintln!/format!/write!/dbg! macros, Display vs Debug, and format specs for width, precision, alignment, fill, sign and radix."
tags: [rust, basics, formatting]
lang: rust
topic: fundamentals
---

# Printing & Formatting

Rust's printing macros all share one mini-language: a format string with `{}` placeholders, checked **at compile time** against the arguments. A wrong number of arguments, or a type that can't be formatted, is a compile error rather than a runtime surprise.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>print!(<i>fmt</i>, <i>args…</i>) / println!(…)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>eprint!(…) / eprintln!(…)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>format!(<i>fmt</i>, <i>args…</i>) -&gt; String</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>write!(<i>dest</i>, <i>fmt</i>, <i>args…</i>) / writeln!(…)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>dbg!(<i>expr</i>) -&gt; <i>value of expr</i></code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>{ <i>arg</i> : <i>fill</i> <i>align</i> <i>sign</i> # 0 <i>width</i> . <i>precision</i> <i>type</i> }</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

- **(1)** stdout; `println!` adds a newline. **(2)** the same for stderr — use it for errors and diagnostics.
- **(3)** builds a `String` instead of printing. **(4)** writes into anything implementing `std::fmt::Write` (a `String`) or `std::io::Write` (a file, stdout); returns a `Result`.
- **(5)** prints `[file:line:col] expr = value` with `{:#?}` to stderr and **returns** the value, so you can wrap it around sub-expressions.
- **(6)** the format spec, every part optional:
  - `arg` — position (`0`), name (`name`), or empty for "next".
  - `fill` + `align` — any char, then `<` left, `^` center, `>` right.
  - `sign` — `+` always shows the sign. `#` — alternate form (`0x`, pretty `Debug`). `0` — zero-pad numbers.
  - `width` / `.precision` — literal, or `name$` / `*` to read it from an argument.
  - `type` — empty (`Display`), `?` (`Debug`), `x` `X` `o` `b` `e` `E`.

---

## Explanation

There are two core formatting traits:

| Placeholder | Trait | Meant for | Derivable? |
|---|---|---|---|
| `{}` | `Display` | end users | no — implement by hand |
| `{:?}` | `Debug` | programmers | yes, `#[derive(Debug)]` |
| `{:#?}` | `Debug` (pretty) | nested data | same as above |

Numbers, `&str`, `String` and `char` implement both. `Vec<T>`, `Option<T>`, tuples and most std collections only implement `Debug`, so `println!("{}", vec)` does not compile.

---

## Examples

### 1. `Display`, `Debug` and pretty `Debug`

```rust
#[derive(Debug)]
struct Point {
    x: i32,
    y: i32,
}

fn main() {
    let name = "Ada";
    let p = Point { x: 3, y: -1 };
    let v = vec![1, 2, 3];

    println!("{} / {:?}", name, name);
    println!("{:?}", v);
    println!("{:?}", p);
    println!("{:#?}", p);
}
```

Output:

```text
Ada / "Ada"
[1, 2, 3]
Point { x: 3, y: -1 }
Point {
    x: 3,
    y: -1,
}
```

### 2. Positional, named and inline arguments

Since Rust 1.58 you can capture variables directly inside the braces (`{name}`). Only plain identifiers work inline — not expressions like `{p.x}` or `{v.len()}`.

```rust
fn main() {
    let lang = "Rust";
    let year = 2015;

    println!("{0} is {0}; {1} is {1}", "a", "b");
    println!("{lang} 1.0 shipped in {year}");
    println!("{l} is {age} years old", l = lang, age = 2026 - year);
    println!("braces: {{}} and {{{lang}}}");
}
```

Output:

```text
a is a; b is b
Rust 1.0 shipped in 2015
Rust is 11 years old
braces: {} and {Rust}
```

### 3. Width, alignment, fill, precision and sign

```rust
fn main() {
    let pi = 3.14159265;
    println!("[{:8}]", "left");      // strings default to left
    println!("[{:8}]", 42);          // numbers default to right
    println!("[{:>8}] [{:^8}] [{:<8}]", "r", "c", "l");
    println!("[{:*^9}] [{:-<6}]", "mid", "x");
    println!("{:.2} {:8.3} {:+} {:+.1}", pi, pi, 5, -0.25);
    println!("[{:05}] [{:+06.1}]", 42, pi);

    let width = 6;
    let prec = 1;
    println!("[{:width$.prec$}] [{2:>1$}]", pi, 4, "ab");
}
```

Output:

```text
[left    ]
[      42]
[       r] [   c    ] [l       ]
[***mid***] [x-----]
3.14    3.142 +5 -0.2
[00042] [+003.1]
[   3.1] [  ab]
```

`{2:>1$}` formats argument `2` with its width taken from argument `1` (the `4`). Note that `-0.25` rounds to `-0.2`: Rust rounds half to even.

### 4. Radix and scientific notation

```rust
fn main() {
    let n = 255;
    println!("{:x} {:X} {:o} {:b}", n, n, n, n);
    println!("{:#x} {:#o} {:#b}", n, n, n);
    println!("{:#010b} {:08X}", 5, 48879);
    println!("{:e} {:E}", 1234.5, 0.00012);
}
```

Output:

```text
ff FF 377 11111111
0xff 0o377 0b11111111
0b00000101 0000BEEF
1.2345e3 1.2E-4
```

### 5. Implementing `Display`, and `format!` / `write!` / `dbg!`

Implementing `Display` gives you `{}` support **and** `.to_string()` for free. Note that `write!(f, …)` ignores any width the caller asks for (`{:>10}`); use `f.pad(&text)` when you want padding to work.

```rust
use std::fmt::{self, Write};

struct Celsius(f64);

impl fmt::Display for Celsius {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{:.1}°C", self.0)
    }
}

fn main() {
    let t = Celsius(21.456);
    let label = format!("Now: {t}");
    println!("{label} ({} chars)", label.chars().count());

    let mut report = String::new();
    writeln!(report, "line {}", 1).unwrap();
    write!(report, "temp={}", t.to_string()).unwrap();
    println!("{report}");

    let doubled = dbg!(2 * 21) + 1;
    println!("{doubled}");
}
```

Output (the `[src/main.rs…]` line goes to stderr):

```text
Now: 21.5°C (11 chars)
line 1
temp=21.5°C
[src/main.rs:21:19] 2 * 21 = 42
43
```

---

## Notes / Pitfalls

- **`{}` on a `Vec` fails to compile** with "`Vec<{integer}>` doesn't implement `std::fmt::Display`" — use `{:?}`, or `join` the items into a string.
- **Inline captures are identifiers only.** `println!("{user.name}")` is an error; bind it first or pass it as an argument.
- **`print!` does not flush.** Before reading input after a prompt, call `std::io::stdout().flush()` (needs `use std::io::Write`).
- **Remove `dbg!` before committing.** It always prints to stderr, even in release builds.
- **Width counts `char`s**, not display columns, so emoji and CJK text can still misalign tables.

---

## See also

- [Hello world and `main`](./01-hello-world-and-main)
- [Building and concatenating strings](../strings/02-building-and-concatenating-strings) — `format!` vs `push_str` vs `join`
- [Parsing and converting](../strings/03-parsing-and-converting) — numbers to strings and back
- [Common std traits](../traits-and-generics/04-common-std-traits) — `Display`, `Debug` and friends

Next: [Comments and doc comments](./03-comments-and-doc-comments)
