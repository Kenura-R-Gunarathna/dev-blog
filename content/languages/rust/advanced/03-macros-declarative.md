---
title: "Declarative Macros"
date: 2026-12-02
description: "macro_rules! in depth: fragment specifiers, repetition, hygiene, recursion and tt-munching, $crate, exporting macros, and debugging expansions with cargo expand."
tags: [rust, advanced, macros]
lang: rust
topic: advanced
---

# Declarative Macros (`macro_rules!`)

A declarative macro is a set of `pattern => expansion` rules applied to **token trees** before type checking. They are the right tool when a function cannot express something: variadic arguments, generating items (structs, impls, tests), or a tiny DSL. The FlowLens chart uses one, `define_theme!`, so each of its 25 theme colours is declared once (shown in [Rust Patterns §4](/languages/rust/basics/01-patterns-from-a-real-codebase#4-macro_rules-to-declare-things-once)); this page explains every piece of machinery that macro relies on, and more.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>macro_rules! name { ( pattern ) =&gt; { expansion }; … }</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>$var:fragment</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>$( … ) sep rep</code> &nbsp; with rep = <code>*</code> | <code>+</code> | <code>?</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>$crate::path::item</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>#[macro_export] macro_rules! name { … }</code><span class="syntax-num">(5)</span></div>
</div>

1. **Rules** are tried top to bottom; the first pattern that matches wins. The outer delimiters of pattern and expansion may be `()`, `[]` or `{}`.
2. **Metavariable** — captures a fragment of the given kind.
3. **Repetition** — an optional separator token (usually `,` or `;`) and a count: zero or more, one or more, or zero/one.
4. **`$crate`** — expands to a path to the crate that *defined* the macro, so expansions work in any downstream crate.
5. **Export** — puts the macro at the root of your crate (`your_crate::name!`), regardless of the module it is defined in.

---

## Explanation

### Fragment specifiers

| Fragment | Matches | Example input |
|---|---|---|
| `ident` | an identifier or keyword | `price`, `self` |
| `expr` | an expression (2024: also `const { … }` and `_`) | `a + b * 2` |
| `expr_2021` | an expression with the edition-2021 rules | `a + b` |
| `ty` | a type | `Vec<u8>`, `&'a str` |
| `path` | a path | `std::mem::swap` |
| `pat` | a pattern, including top-level or-patterns | `Some(0..=9)` |
| `pat_param` | a pattern without a top-level or-pattern | `Some(x)` |
| `stmt` | a statement without trailing `;` | `let x = 1` |
| `block` | a block | `{ x + 1 }` |
| `item` | an item | `fn f() {}`, `struct S;` |
| `lifetime` | a lifetime | `'a` |
| `literal` | a literal, optionally with leading `-` | `-3`, `"hi"` |
| `meta` | the inside of an attribute | `derive(Debug)` |
| `vis` | a possibly empty visibility | `pub(crate)` |
| `tt` | a single token tree | `x`, `+`, `( … )` |

Once captured, most fragments (everything except `ident`, `lifetime` and `tt`) become **opaque**: the captured `expr` cannot be re-matched by a later macro as individual tokens. That is why munchers work on `tt`.

**Follow-set rules** keep macros future-proof: an `expr` or `stmt` may only be followed by `=>`, `,` or `;`; a `ty` or `path` by `=>`, `,`, `=`, `|`, `;`, `:`, `>`, `[`, `{`, `as`, `where` or a `block`. If you write `$e:expr $f:expr` the compiler rejects the macro definition.

### Hygiene

Local variables introduced inside an expansion live in the macro's own **syntax context**: they cannot see or shadow the caller's locals unless the identifier came *from* the caller. Items (functions, structs) and paths are not hygienic in `macro_rules!`; they resolve at the call site, hence the need for `$crate`.

### Scoping

Without `#[macro_export]`, a `macro_rules!` macro is *textually* scoped: usable only after its definition, in the same module and child modules (or wider with `#[macro_use]` on the `mod`). Exported macros can be imported with `use` like any item.

---

## Examples

### 1. Repetition: a `hashmap!` literal

```rust
use std::collections::HashMap;

macro_rules! hashmap {
    ($($key:expr => $value:expr),* $(,)?) => {{
        let mut map = HashMap::new();
        $( map.insert($key, $value); )*
        map
    }};
}

fn main() {
    let tick_sizes = hashmap! {
        "BTCUSDT" => 0.1,
        "ETHUSDT" => 0.01,
    };
    let mut keys: Vec<_> = tick_sizes.keys().collect();
    keys.sort();
    println!("{keys:?} {}", tick_sizes["ETHUSDT"]);
}
```

```text
["BTCUSDT", "ETHUSDT"] 0.01
```

The doubled braces make the expansion a *block expression*, so it can appear in `let x = …`. `$(,)?` accepts an optional trailing comma.

### 2. Hygiene in action

```rust
macro_rules! make_local {
    () => { let x = 42; };
}

macro_rules! make_named {
    ($name:ident) => { let $name = 42; };
}

fn main() {
    make_local!();
    // println!("{x}");   // error[E0425]: cannot find value `x` in this scope

    make_named!(y);       // `y` came from the caller, so the caller can see it
    println!("{y}");
}
```

```text
42
```

### 3. Recursion: counting tokens at compile time

```rust
macro_rules! count {
    () => { 0usize };
    ($head:tt $($tail:tt)*) => { 1usize + count!($($tail)*) };
}

macro_rules! fields_const {
    ($($f:ident),*) => {
        const FIELD_COUNT: usize = count!($($f)*);
        const FIELD_NAMES: [&str; count!($($f)*)] = [$(stringify!($f)),*];
    };
}

fields_const!(open, high, low, close);

fn main() {
    println!("{FIELD_COUNT} {FIELD_NAMES:?}");
}
```

```text
4 ["open", "high", "low", "close"]
```

Each recursive step consumes one token tree. The default recursion limit is 128; raise it with `#![recursion_limit = "256"]` or use a non-recursive trick for very long inputs.

### 4. TT-munching: a tiny expression DSL

A **tt-muncher** consumes input from the front, carrying an accumulator through internal rules (marked with `@` by convention so users don't call them):

```rust
macro_rules! calc {
    // internal rules: accumulator ; remaining tokens
    (@acc $acc:expr ;) => { $acc };
    (@acc $acc:expr ; + $n:literal $($rest:tt)*) => { calc!(@acc ($acc + $n) ; $($rest)*) };
    (@acc $acc:expr ; - $n:literal $($rest:tt)*) => { calc!(@acc ($acc - $n) ; $($rest)*) };
    (@acc $acc:expr ; * $n:literal $($rest:tt)*) => { calc!(@acc ($acc * $n) ; $($rest)*) };
    // entry point
    ($first:literal $($rest:tt)*) => { calc!(@acc $first ; $($rest)*) };
}

fn main() {
    // strictly left-to-right, no precedence: ((10 + 5) - 3) * 2
    println!("{}", calc!(10 + 5 - 3 * 2));
    println!("{}", stringify!(calc!(1 + 2)));
}
```

```text
24
calc!(1 + 2)
```

`stringify!` shows that macro *arguments* are not expanded first; expansion is outside-in.

### 5. `$crate` and exporting

```rust
// in crate `chartkit`, src/lib.rs
#[doc(hidden)]
pub mod __private {
    pub fn emit(level: &str, msg: std::fmt::Arguments<'_>) {
        println!("[{level}] {msg}");
    }
}

#[macro_export]
macro_rules! warn_once {
    ($($arg:tt)*) => {{
        static FIRED: ::std::sync::atomic::AtomicBool =
            ::std::sync::atomic::AtomicBool::new(false);
        if !FIRED.swap(true, ::std::sync::atomic::Ordering::Relaxed) {
            $crate::__private::emit("warn", format_args!($($arg)*));
        }
    }};
}

// in a downstream binary
fn main() {
    for i in 0..3 {
        chartkit::warn_once!("missing tick size, defaulting (call {i})");
    }
}
```

```text
[warn] missing tick size, defaulting (call 0)
```

`$crate::__private::emit` resolves to `chartkit`'s function even if the user renamed the dependency in `Cargo.toml`. Fully-qualified `::std::…` paths guard against a user's own module named `std`. Each call site expands to its *own* `static`, so the "once" is per call site.

### 6. Debugging an expansion

```bash
cargo install cargo-expand
cargo expand --bin app main     # print main() after all macros expand
```

```text
fn main() {
    let tick_sizes = {
        let mut map = HashMap::new();
        map.insert("BTCUSDT", 0.1);
        map.insert("ETHUSDT", 0.01);
        map
    };
    ...
```

Other tools: put `compile_error!("reached rule 3")` in a rule to see which one matched; on nightly, `trace_macros!(true);` prints every expansion step.

---

## Pitfalls

- **Rule order matters.** A general rule like `($($t:tt)*)` placed first swallows everything. Put specific rules (and `@internal` ones) before catch-alls.
- **Parsing a fragment commits.** Once the matcher starts parsing `$e:expr` and fails, it does not backtrack to the next rule; it errors. Disambiguate with a leading literal token or `@tag` before fragment captures.
- **Expressions evaluated twice.** `($x:expr) => { $x + $x }` runs side effects twice (`double!(next())`). Bind once: `{ let v = $x; v + v }`.
- **Missing parentheses.** `($a:expr) => { $a * 2 }` is safe because captured `expr` is opaque (it behaves as if parenthesised), but building expressions from raw `tt`s is not; wrap them yourself.
- **Edition differences.** In edition 2024, `expr` also matches `const { … }` blocks and `_`. If a macro relied on those falling through to a later rule, switch to `expr_2021`.
- **Prefer a function or generic** when one will do: macros hurt IDE support, error messages and compile times.

---

## See also

- [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase) — the FlowLens `define_theme!` macro
- [Procedural Macros](./04-procedural-macros) — when token-pattern matching is not enough
- [Modules, Crates & Visibility](/languages/rust/basics/modules-and-cargo/01-modules-crates-and-visibility) — how exported macros fit the module system

---

Next: [Procedural Macros](./04-procedural-macros)
