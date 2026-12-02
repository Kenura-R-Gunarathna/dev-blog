---
title: "Advanced Traits"
date: 2026-12-02
description: "Associated types vs generic parameters, associated consts, default and blanket impls, coherence and the orphan rule, supertraits, dyn compatibility, and generic associated types."
tags: [rust, advanced, traits]
lang: rust
topic: advanced
---

# Advanced Traits

The basics pages cover [defining and implementing traits](/languages/rust/basics/traits-and-generics/01-traits), [generic bounds](/languages/rust/basics/traits-and-generics/02-generics-and-trait-bounds) and [trait objects](/languages/rust/basics/traits-and-generics/03-trait-objects-and-dyn). This page is about the parts of the trait system that shape API design: *who* chooses a type (associated type or generic), what the compiler allows you to implement (coherence), which traits can become `dyn`, and how GATs let an associated type borrow from `self`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>trait Tr { type Item; const N: usize; fn f(&amp;self) { /* default */ } }</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>trait Tr&lt;Rhs = Self&gt; { type Output; }</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>impl&lt;T: Display&gt; MyTrait for T { … }</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>trait Sub: Super + Send { … }</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>trait Lend { type Item&lt;'a&gt; where Self: 'a; fn next(&amp;mut self) -&gt; Option&lt;Self::Item&lt;'_&gt;&gt;; }</code><span class="syntax-num">(5) <span class="std-badge">since 1.65</span></span></div>
</div>

1. **Associated items** — a type, a constant and a method with a default body, all chosen per implementation.
2. **Generic parameter with a default** — the *caller* side picks `Rhs`; this is how `Add<Rhs = Self>` works.
3. **Blanket impl** — implement a trait for every type satisfying a bound.
4. **Supertraits** — implementing `Sub` requires `Super` and `Send` too, and `Sub` methods may call `Super` methods.
5. **Generic associated type (GAT)** — an associated type that takes its own lifetime or type parameters.

---

## Explanation

### Associated type or generic parameter?

| | Associated type `type Item;` | Generic parameter `trait Tr<T>` |
|---|---|---|
| Impls per implementing type | **One** (`impl Iterator for Lines` fixes `Item`) | **Many** (`impl From<u8> for X`, `impl From<u16> for X`) |
| Who picks it | The implementor | The caller / inference |
| Mentioned in bounds | `I: Iterator<Item = u32>` (optional) | `T: From<u8>` (required) |
| Typical use | Output of an operation (`Iterator::Item`, `Deref::Target`) | Conversions and operators (`From<T>`, `Add<Rhs>`) |

Rule of thumb: if it makes sense for one type to implement the trait several times with different choices, use a generic parameter; otherwise an associated type keeps call sites clean.

### Coherence and the orphan rule

For any `(trait, type)` pair there must be **at most one** impl in the entire dependency graph. To make that checkable crate by crate, the **orphan rule** says `impl Trait for Type` is only allowed if the trait *or* the type is local to your crate (with some refinements for generics: `impl ForeignTrait<LocalType> for ForeignType` is allowed because one of the types involved is local and no uncovered generic parameter such as a bare `T` appears before it).

| Impl | Allowed? |
|---|---|
| `impl Display for MyType` | Yes, local type |
| `impl MyTrait for Vec<u8>` | Yes, local trait |
| `impl From<MyType> for String` | Yes, local type as the trait's parameter |
| `impl Display for Vec<u8>` | **No**, E0117 |

The workaround is a **newtype**: `struct Bytes(Vec<u8>);` is local, so you can implement anything for it at zero runtime cost.

### Dyn compatibility (object safety)

A trait can be used as `dyn Trait` only if the compiler can build a single vtable for it:

- No `Self: Sized` supertrait.
- No associated consts, and no GATs.
- Every method is dispatchable: it takes `self` by reference (`&self`, `&mut self`, `Box<Self>`, `Rc<Self>`, `Arc<Self>`, `Pin<&mut Self>`), has no type parameters, and does not return `Self` or `impl Trait`.
- A method that breaks the rules can be **excluded** with `where Self: Sized`; it will just not be callable on `dyn Trait`.

Since Rust 1.86, `&dyn Sub` coerces to `&dyn Super` (**trait upcasting**).

---

## Examples

### 1. Associated consts and default methods

```rust
trait Instrument {
    const TICK: f64;                 // per-impl constant
    fn symbol(&self) -> &str;
    fn round(&self, price: f64) -> f64 {  // default body uses the const
        (price / Self::TICK).round() * Self::TICK
    }
}

struct Btc;
struct Eurusd;

impl Instrument for Btc {
    const TICK: f64 = 0.5;
    fn symbol(&self) -> &str { "BTCUSDT" }
}
impl Instrument for Eurusd {
    const TICK: f64 = 0.0001;
    fn symbol(&self) -> &str { "EURUSD" }
    fn round(&self, price: f64) -> f64 {   // override the default
        (price * 10_000.0).round() / 10_000.0
    }
}

fn main() {
    println!("{} {}", Btc.symbol(), Btc.round(64_123.27));
    println!("{} {}", Eurusd.symbol(), Eurusd.round(1.083_449));
}
```

```text
BTCUSDT 64123.5
EURUSD 1.0834
```

### 2. A blanket impl (an extension trait)

```rust
use std::fmt::Display;

trait Shout {
    fn shout(&self) -> String;
}

// Every Display type gets .shout() for free
impl<T: Display + ?Sized> Shout for T {
    fn shout(&self) -> String {
        self.to_string().to_uppercase() + "!"
    }
}

fn main() {
    println!("{}", "hello".shout());
    println!("{}", 42.shout());
}
```

```text
HELLO!
42!
```

Once a blanket impl exists, nobody (including you) can add `impl Shout for SomeDisplayType`; it would overlap (E0119). The standard library uses this exact pattern: `impl<T: Display + ?Sized> ToString for T`.

### 3. The orphan rule and the newtype fix

```rust
use std::fmt;

// impl fmt::Display for Vec<u8> { ... }
// error[E0117]: only traits defined in the current crate can be implemented
//               for types defined outside of the crate

struct Hex(Vec<u8>);

impl fmt::Display for Hex {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        for b in &self.0 {
            write!(f, "{b:02x}")?;
        }
        Ok(())
    }
}

fn main() {
    println!("{}", Hex(vec![0xde, 0xad, 0xbe, 0xef]));
}
```

```text
deadbeef
```

Add `impl Deref<Target = Vec<u8>> for Hex` only if you really want every `Vec` method to leak through; otherwise forward the few you need. See [Type-Driven Design](./10-type-driven-design) for more newtype uses.

### 4. Supertraits and a dyn-incompatible method

```rust
use std::fmt::Debug;

trait Shape: Debug {
    fn area(&self) -> f64;
    fn scaled(&self, k: f64) -> Self where Self: Sized; // excluded from the vtable
}

#[derive(Debug)]
struct Square(f64);

impl Shape for Square {
    fn area(&self) -> f64 { self.0 * self.0 }
    fn scaled(&self, k: f64) -> Self { Square(self.0 * k) }
}

fn main() {
    let shapes: Vec<Box<dyn Shape>> = vec![Box::new(Square(2.0))];
    for s in &shapes {
        println!("{s:?} area={}", s.area()); // Debug comes from the supertrait
    }
    println!("{:?}", Square(2.0).scaled(3.0)); // fine on the concrete type
}
```

```text
Square(2.0) area=4
Square(6.0)
```

Remove `where Self: Sized` and `Box<dyn Shape>` fails:

```text
error[E0038]: the trait `Shape` is not dyn compatible
  --> src/main.rs:17:29
   |
17 |     let shapes: Vec<Box<dyn Shape>> = vec![Box::new(Square(2.0))];
   |                             ^^^^^ `Shape` is not dyn compatible
...
 3 | trait Shape: Debug {
   |       ----- this trait is not dyn compatible...
 4 |     fn area(&self) -> f64;
 5 |     fn scaled(&self, k: f64) -> Self;
   |                                 ^^^^ ...because method `scaled` references the `Self` type in its return type
```

### 5. A lending iterator with a GAT

`Iterator::Item` cannot borrow from the iterator itself. A GAT can, which allows "windows into my own buffer" without copying:

```rust
trait LendingIterator {
    type Item<'a> where Self: 'a;
    fn next(&mut self) -> Option<Self::Item<'_>>;
}

struct WindowsMut<'s> { data: &'s mut [i32], pos: usize, size: usize }

impl<'s> LendingIterator for WindowsMut<'s> {
    type Item<'a> = &'a mut [i32] where Self: 'a;
    fn next(&mut self) -> Option<Self::Item<'_>> {
        let w = self.data.get_mut(self.pos..self.pos + self.size)?;
        self.pos += 1;
        Some(w)
    }
}

fn main() {
    let mut v = [1, 2, 3, 4];
    let mut it = WindowsMut { data: &mut v, pos: 0, size: 2 };
    while let Some(w) = it.next() {
        w[1] += w[0]; // overlapping mutable windows, one at a time
    }
    println!("{v:?}");
}
```

```text
[1, 3, 6, 10]
```

The `where Self: 'a` clause is required: it promises the borrowed item never outlives the iterator.

---

## Pitfalls

- **Generic where an associated type belongs.** `trait Parser<Out>` forces every call site to annotate `Out`; if each parser produces one output type, make it `type Output`.
- **Blanket impls are forever.** Adding `impl<T: Foo> Bar for T` to a published crate is a breaking change, since downstream crates may already implement `Bar` for a `Foo` type.
- **Default methods are not "virtual" overrides of each other.** A default method calling another trait method dispatches to the implementor's version, which is usually what you want, but beware infinite recursion if two defaults call each other and the implementor overrides neither (e.g. `PartialEq::eq`/`ne` style designs).
- **Associated consts make a trait dyn-incompatible.** Use a method `fn tick(&self) -> f64` if the trait must work as `dyn`.
- **Generic methods break `dyn`.** `fn visit<V: Visitor>(&self, v: V)` cannot go in a vtable; take `&mut dyn Visitor` instead.

---

## See also

- [Traits](/languages/rust/basics/traits-and-generics/01-traits) and [Trait Objects & dyn](/languages/rust/basics/traits-and-generics/03-trait-objects-and-dyn) — the basics this page builds on
- [Advanced Lifetimes & Variance](./02-advanced-lifetimes-and-variance) — the `for<'a>` bounds that show up in trait-heavy code
- [Async Internals](./07-async-internals-pin-and-futures) — `async fn` in traits and why it is not dyn compatible
- [Type-Driven Design](./10-type-driven-design) — sealed traits and newtypes in practice

---

Next: [Advanced Lifetimes & Variance](./02-advanced-lifetimes-and-variance)
