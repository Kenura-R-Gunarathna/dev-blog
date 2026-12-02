---
title: "String Methods Cookbook"
date: 2026-12-02
description: "Everyday &str and String methods with output: searching, splitting, trimming, replacing, changing case, prefix/suffix checks, char tests, repeat and lines."
tags: [rust, basics, strings]
lang: rust
topic: fundamentals
---

# String Methods Cookbook

Almost every text method lives on `str`, so it works on both `&str` and `String` (a `String` derefs to `str`). Methods that only *look* at the text return borrowed slices (`&str`) or iterators over them — no allocation. Methods that *change* the text, like `replace` or `to_uppercase`, return a new `String`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.contains(<i>pat</i>)  <i>s</i>.find(<i>pat</i>) -&gt; Option&lt;usize&gt;  <i>s</i>.starts_with(<i>pat</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.split(<i>pat</i>)  <i>s</i>.split_whitespace()  <i>s</i>.split_once(<i>pat</i>)  <i>s</i>.lines()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.trim()  <i>s</i>.trim_start_matches(<i>pat</i>)  <i>s</i>.strip_prefix(<i>pat</i>) -&gt; Option&lt;&amp;str&gt;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.replace(<i>from</i>, <i>to</i>)  <i>s</i>.to_uppercase()  <i>s</i>.repeat(<i>n</i>) -&gt; String</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`pat`** (a *pattern*) can be a `&str`, a `char`, a slice of chars like `&['a', 'b'][..]` or `[',', ';']`, or a closure `|c: char| -> bool`.
- **(1)** searching; byte offsets returned by `find` are valid slice boundaries.
- **(2)** splitting; all return **lazy iterators** of `&str` (collect them if you need a `Vec`), except `split_once`, which returns `Option<(&str, &str)>`.
- **(3)** trimming returns a sub-slice of the original, so it's free.
- **(4)** transforming allocates a new `String`.

---

## Explanation

Positions in Rust strings are **byte offsets**, not character counts, because strings are UTF-8. `find` returns a byte index, `len()` returns bytes, and slicing `&s[a..b]` panics if `a` or `b` falls inside a multi-byte character. Use `chars().count()` for a character count.

---

## Examples

### 1. Searching

```rust
fn main() {
    let s = "the quick brown fox jumps over the lazy dog";
    println!("{}", s.contains("fox"));
    println!("{:?} {:?}", s.find("the"), s.rfind("the"));
    println!("{:?}", s.find(|c: char| c.is_uppercase()));
    println!("{}", s.matches("o").count());
    let idx: Vec<usize> = s.match_indices("the").map(|(i, _)| i).collect();
    println!("{idx:?}");
    println!("{} {}", s.starts_with("the"), s.ends_with('g'));
}
```

Output:

```text
true
Some(0) Some(31)
None
4
[0, 31]
true true
```

### 2. Splitting

```rust
fn main() {
    let csv = "name,age,,city";
    let parts: Vec<&str> = csv.split(',').collect();
    println!("{parts:?}");

    println!("{:?}", "  a  b\tc\n".split_whitespace().collect::<Vec<_>>());
    println!("{:?}", "key=value=x".split_once('='));
    println!("{:?}", "a-b_c".split(['-', '_']).collect::<Vec<_>>());
    println!("{:?}", "2026-12-02".splitn(2, '-').collect::<Vec<_>>());
    println!("{:?}", "a,b,c".rsplit(',').collect::<Vec<_>>());
    println!("{:?}", "one\r\ntwo\nthree".lines().collect::<Vec<_>>());
}
```

Output:

```text
["name", "age", "", "city"]
["a", "b", "c"]
Some(("key", "value=x"))
["a", "b", "c"]
["2026", "12-02"]
["c", "b", "a"]
["one", "two", "three"]
```

`split` keeps empty fields (`""` between `,,`); `split_whitespace` never yields empty items. `lines` strips both `\n` and `\r\n`.

### 3. Trimming and stripping

```rust
fn main() {
    let s = "  \t padded text \n";
    println!("{:?} {:?} {:?}", s.trim(), s.trim_start(), s.trim_end());
    println!("[{}]", "xxhixx".trim_matches('x'));
    println!("[{}]", "007".trim_start_matches('0'));
    println!("{:?}", "v1.2.3".strip_prefix('v'));
    println!("{:?}", "report.txt".strip_suffix(".csv"));
}
```

Output:

```text
"padded text" "padded text \n" "  \t padded text"
[hi]
[7]
Some("1.2.3")
None
```

`strip_prefix` removes the prefix **once** and tells you whether it was there; `trim_start_matches` removes it repeatedly and never fails.

### 4. Replacing and changing case

```rust
fn main() {
    let s = "Hello, World";
    println!("{}", s.replace("l", "L"));
    println!("{}", s.replacen('l', "_", 2));
    println!("{} {}", s.to_uppercase(), s.to_lowercase());
    println!("{}", "straße".to_uppercase());
    println!("{}", "Ünïcödé".to_ascii_lowercase());
    println!("{}", "YES".eq_ignore_ascii_case("yes"));

    let mut t = String::from("Mixed Case");
    t.make_ascii_uppercase(); // in place, no allocation
    println!("{t}");
}
```

Output:

```text
HeLLo, WorLd
He__o, World
HELLO, WORLD hello, world
STRASSE
Ünïcödé
true
MIXED CASE
```

`to_uppercase` follows Unicode rules (`ß` → `SS`); the `ascii` variants only touch `A`–`Z` / `a`–`z`.

### 5. Character tests, `repeat`, and reversing

```rust
fn main() {
    for c in ['a', 'Z', '7', ' ', 'é', '_'] {
        print!("{c:?}: ");
        print!("alpha={} ", c.is_alphabetic());
        print!("num={} ", c.is_numeric());
        print!("alnum={} ", c.is_alphanumeric());
        println!("space={} ascii={}", c.is_whitespace(), c.is_ascii());
    }

    println!("{}", "ab".repeat(3));
    println!("{}", "-".repeat(10));
    println!("{}", "stressed".chars().rev().collect::<String>());
    println!("{}", "abc123".chars().all(|c| c.is_ascii_alphanumeric()));
    println!("{}", "  ".is_empty() || "  ".trim().is_empty());
}
```

Output:

```text
'a': alpha=true num=false alnum=true space=false ascii=true
'Z': alpha=true num=false alnum=true space=false ascii=true
'7': alpha=false num=true alnum=true space=false ascii=true
' ': alpha=false num=false alnum=false space=true ascii=true
'é': alpha=true num=false alnum=true space=false ascii=false
'_': alpha=false num=false alnum=false space=false ascii=true
ababab
----------
desserts
true
true
```

---

## Notes / Pitfalls

- **`len()` is bytes.** `"é".len()` is `2`; `"é".chars().count()` is `1`.
- **Slicing at a non-boundary panics:** `&"héllo"[0..2]` panics with "byte index 2 is not a char boundary". Use `char_indices` or `find` to get safe offsets.
- **Iterators are lazy.** `s.split(',')` does nothing until consumed; call `.collect::<Vec<_>>()` if you need to index the parts.
- **`replace` returns a new `String`** and leaves the original untouched — remember to use the result.
- **Reversing with `chars().rev()`** reverses code points, which can break combining characters and emoji sequences. For user-visible text, use the `unicode-segmentation` crate.

---

## See also

- [Strings and slices](../variables-and-types/03-strings-and-slices) — `String` vs `&str`, UTF-8
- [Building and concatenating strings](./02-building-and-concatenating-strings)
- [Parsing and converting](./03-parsing-and-converting)
- [`for` and ranges](../loops/03-for-and-ranges) — iterating `chars` and `bytes`

Next: [Building and concatenating strings](./02-building-and-concatenating-strings)
