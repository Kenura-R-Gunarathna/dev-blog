---
title: "Building & Concatenating Strings"
date: 2026-12-02
description: "Growing a String with push and push_str, the + operator's ownership rules, format!, join and concat, preallocating with with_capacity, write! into a String, and a first look at Cow."
tags: [rust, basics, strings]
lang: rust
topic: fundamentals
---

# Building & Concatenating Strings

A `String` is a growable, heap-allocated UTF-8 buffer — think `Vec<u8>` that guarantees valid text. There are several ways to build one, and they differ mainly in **who owns what** and **how many allocations** happen. Rule of thumb: `format!` for one-off assembly, `push_str` / `write!` in loops, `join` for lists.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.push(<i>ch</i>)    <i>s</i>.push_str(<i>&amp;str</i>)    <i>s</i> += <i>&amp;str</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>let <i>c</i> = <i>a</i> + &amp;<i>b</i>;   // a: String (moved), b: String or &amp;str</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>format!("{<i>a</i>}{<i>b</i>}")    [<i>a</i>, <i>b</i>].concat()    <i>parts</i>.join(<i>sep</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>String::with_capacity(<i>n</i>)    write!(<i>s</i>, …)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>Cow&lt;'a, str&gt;  // Borrowed(&amp;str) or Owned(String)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** append in place; the `String` must be `mut`. `push` takes a `char`, `push_str` and `+=` take a `&str`.
- **(2)** `+` takes ownership of the left `String`, appends the right `&str`, and returns the same buffer. The left operand is no longer usable.
- **(3)** produce a brand-new `String` without consuming anything.
- **(4)** preallocate to avoid repeated reallocation; `write!` appends formatted text (needs `use std::fmt::Write`).
- **(5)** a clone-on-write string: borrow when nothing changed, allocate only when needed.

---

## Explanation

`+` is implemented as `impl Add<&str> for String`. That signature explains everything: the left side must be an owned `String` (it is reused and returned), and the right side must be a `&str` — a `&String` also works because it auto-derefs to `&str`. Two `&str`s can't be added because neither owns a buffer to grow.

Each time a `String` outgrows its capacity it reallocates (roughly doubling). `with_capacity` or `reserve` skips that work when you know the final size.

---

## Examples

### 1. `push`, `push_str`, `+=` and `+`

```rust
fn main() {
    let mut s = String::from("Hello");
    s.push(',');
    s.push_str(" world");
    s += "!";
    println!("{s}");

    let first = String::from("tic");
    let second = String::from("tac");
    let all = first + "-" + &second + "-toe"; // `first` is moved
    println!("{all}");
    println!("{second} is still usable");
    // println!("{first}"); // error[E0382]: borrow of moved value: `first`
}
```

Output:

```text
Hello, world!
tic-tac-toe
tac is still usable
```

Forgetting the `&` on the right side is a type error:

```text
error[E0308]: mismatched types
 --> src/main.rs:4:17
  |
4 |     let c = a + b;
  |                 ^ expected `&str`, found `String`
  |
help: consider borrowing here
  |
4 |     let c = a + &b;
  |                 +
```

### 2. `format!`, `concat` and `join`

```rust
fn main() {
    let user = "ada";
    let id = 42;
    let key = format!("user:{id}:{user}");
    println!("{key}");

    let words = ["red", "green", "blue"];
    println!("{}", words.concat());
    println!("{}", words.join(", "));

    let nums = [1, 2, 3];
    let csv = nums.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(",");
    println!("{csv}");

    let shout: String = words.iter().map(|w| w.to_uppercase()).collect();
    println!("{shout}");
}
```

Output:

```text
user:42:ada
redgreenblue
red, green, blue
1,2,3
REDGREENBLUE
```

`join` and `concat` work on slices of `&str` or `String`. To join non-strings, map them to strings first. An iterator of `String`/`&str`/`char` can also be collected straight into a `String`.

### 3. Building in a loop with `with_capacity` and `write!`

```rust
use std::fmt::Write;

fn main() {
    let mut table = String::with_capacity(64);
    println!("len={} room for 64: {}", table.len(), table.capacity() >= 64);

    for (name, qty) in [("apple", 3), ("kiwi", 12)] {
        writeln!(table, "{name:<6}|{qty:>3}").unwrap();
    }
    print!("{table}");
    println!("len={}", table.len());

    table.clear(); // keeps the capacity for reuse
    println!("after clear: len={} empty={}", table.len(), table.is_empty());
}
```

Output:

```text
len=0 room for 64: true
apple |  3
kiwi  | 12
len=22
after clear: len=0 empty=true
```

`write!` into a `String` never actually fails, but it returns `fmt::Result`, so you must handle it (`unwrap()` is fine here).

### 4. Inserting, truncating and removing

```rust
fn main() {
    let mut s = String::from("world");
    s.insert_str(0, "hello ");
    s.insert(5, ',');
    println!("{s}");

    s.truncate(6);
    println!("[{s}]");
    println!("{:?} -> [{s}]", s.pop());

    let mut path = String::from("/a/b/c/");
    if path.ends_with('/') {
        path.pop();
    }
    path.replace_range(0..2, "/x");
    println!("{path}");
}
```

Output:

```text
hello, world
[hello,]
Some(',') -> [hello]
/x/b/c
```

### 5. `Cow`: allocate only when you have to

A function that *sometimes* modifies its input can return `Cow<str>`: borrowed when nothing changed, owned when it did. Callers use it like a `&str`.

```rust
use std::borrow::Cow;

fn escape_spaces(input: &str) -> Cow<'_, str> {
    if input.contains(' ') {
        Cow::Owned(input.replace(' ', "%20"))
    } else {
        Cow::Borrowed(input)
    }
}

fn main() {
    for s in ["index.html", "my file.txt"] {
        let out = escape_spaces(s);
        let kind = match out {
            Cow::Borrowed(_) => "borrowed",
            Cow::Owned(_) => "owned",
        };
        println!("{out} ({kind}, len {})", out.len());
    }
    let owned: String = escape_spaces("a b").into_owned();
    println!("{owned}");
}
```

Output:

```text
index.html (borrowed, len 10)
my%20file.txt (owned, len 13)
a%20b
```

---

## Notes / Pitfalls

- **`s1 + s2` fails, `s1 + &s2` works** — and moves `s1`. If you need to keep both, use `format!("{s1}{s2}")`.
- **Avoid `s = s + …` or `format!` in a hot loop.** Each `format!` allocates a new `String`; `push_str` / `write!` reuse one buffer.
- **`insert` / `truncate` / `replace_range` take byte indices** and panic if the index isn't on a char boundary.
- **`String::new()` doesn't allocate.** Only the first push does, so an empty `String` is cheap.
- **Prefer `&str` parameters.** A function that only reads text should take `&str` so callers can pass `&String`, literals or slices.

---

## See also

- [String methods cookbook](./01-string-methods-cookbook)
- [Printing and formatting](../program-structure/02-printing-and-formatting) — the format spec used by `format!` and `write!`
- [Strings and slices](../variables-and-types/03-strings-and-slices)
- [Ownership and moves](../ownership-and-borrowing/01-ownership-and-moves) — why `+` consumes its left side

Next: [Parsing and converting](./03-parsing-and-converting)
