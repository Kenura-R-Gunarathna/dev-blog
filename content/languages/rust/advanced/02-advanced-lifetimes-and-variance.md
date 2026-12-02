---
title: "Lifetimes & Variance"
date: 2026-12-02
description: "The exact elision rules, what T: 'static really means, higher-ranked trait bounds, covariance, contravariance and invariance, PhantomData, and why self-referential structs are hard."
tags: [rust, advanced, lifetimes]
lang: rust
topic: advanced
---

# Advanced Lifetimes & Variance

[Lifetimes basics](/languages/rust/basics/ownership-and-borrowing/03-lifetimes) teaches you to annotate `fn longest<'a>(…)`. This page explains the rules the compiler applies when you *don't* annotate, what it means for one lifetime or type to be a subtype of another, and the handful of situations (callbacks, raw-pointer wrappers, self-references) where those rules start to bite.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>fn f&lt;'a, 'b: 'a&gt;(x: &amp;'a T, y: &amp;'b T)</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>T: 'a</code> / <code>T: 'static</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>where F: for&lt;'a&gt; Fn(&amp;'a str) -&gt; &amp;'a str</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>struct S&lt;'a, T&gt; { _m: PhantomData&lt;&amp;'a T&gt; }</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>fn f(x: &amp;Vec&lt;u8&gt;) -&gt; impl Iterator&lt;Item = u8&gt; + use&lt;&gt;</code><span class="syntax-num">(5) <span class="std-badge">since 1.82</span></span></div>
</div>

1. **Lifetime parameters with an outlives bound** — `'b: 'a` reads "`'b` outlives `'a`".
2. **Type outlives bound** — every reference *inside* `T` lives at least as long as `'a`.
3. **Higher-ranked trait bound (HRTB)** — `F` must work for *every* lifetime `'a`, not one chosen by the caller.
4. **`PhantomData`** — tells the compiler the struct logically holds a `&'a T` even though no field does.
5. **Precise capturing** — in edition 2024, `impl Trait` in return position captures all in-scope lifetimes by default; `use<…>` narrows that list.

---

## Explanation

### The three elision rules

Elision is purely syntactic. For `fn` signatures (and `impl` headers):

1. Each elided lifetime **in the inputs** becomes a distinct lifetime parameter.
2. If there is **exactly one** input lifetime (elided or not), it is assigned to all elided output lifetimes.
3. If there are multiple input lifetimes but one of them is `&self` or `&mut self`, the lifetime of `self` is assigned to all elided output lifetimes.

Anything else is an error asking for an explicit annotation.

| Signature as written | Expanded |
|---|---|
| `fn first(s: &str) -> &str` | `fn first<'a>(s: &'a str) -> &'a str` |
| `fn pick(a: &str, b: &str) -> &str` | error[E0106]: missing lifetime specifier |
| `fn get(&self, key: &str) -> &V` | `fn get<'s, 'k>(&'s self, key: &'k str) -> &'s V` |
| `fn new(buf: &[u8]) -> Parser<'_>` | `fn new<'a>(buf: &'a [u8]) -> Parser<'a>` |

Rule 3 is why `get` returning something borrowed from `key` needs an explicit `'k`.

### `'static` misconceptions

| Claim | Reality |
|---|---|
| "`T: 'static` means the value lives forever." | It means `T` contains **no borrowed data shorter than `'static`**. `String`, `Vec<u8>` and `Arc<Mutex<X>>` are all `'static` and can be dropped any time. |
| "`&'static T` only comes from literals and `static`." | `Box::leak` produces one at runtime; so does promoting a constant expression like `&42`. |
| "`thread::spawn` requires `'static` so data must live forever." | It requires that the closure owns its data (or borrows only `'static` data). Use `thread::scope` to borrow locals instead. |

### Variance

Subtyping in Rust is only about lifetimes: `&'static str` is a subtype of `&'a str` because `'static` outlives `'a`. **Variance** says how that relation carries through a type constructor:

| Type | Variance in `'a` | Variance in `T` |
|---|---|---|
| `&'a T` | covariant | covariant |
| `&'a mut T` | covariant | **invariant** |
| `Box<T>`, `Vec<T>`, `Option<T>`, `*const T` | | covariant |
| `Cell<T>`, `RefCell<T>`, `UnsafeCell<T>`, `*mut T` | | **invariant** |
| `fn(T) -> U` | | **contra**variant in `T`, covariant in `U` |
| `PhantomData<T>` | | same as `T` would be |

- **Covariant**: you may pass a longer lifetime where a shorter one is expected.
- **Invariant**: the lifetime must match exactly; anything that can be *written through* is invariant, otherwise you could store a short-lived reference into a long-lived slot.
- **Contravariant**: a function that accepts *any* `&'a str` can stand in for one that only needs `&'static str`.

---

## Examples

### 1. `T: 'static` accepts owned, short-lived values

```rust
use std::fmt::Debug;
use std::thread;

fn spawn_print<T: Debug + Send + 'static>(v: T) {
    thread::spawn(move || println!("{v:?}")).join().unwrap();
}

fn main() {
    let owned = String::from("owned, dropped right after");
    spawn_print(owned);              // OK: String: 'static

    let leaked: &'static [u8] = Box::leak(vec![1, 2, 3].into_boxed_slice());
    spawn_print(leaked);             // OK: a genuinely 'static borrow

    let local = 7;
    // spawn_print(&local);          // error[E0597]: `local` does not live long enough
    thread::scope(|s| { s.spawn(|| println!("scoped {local}")); });
}
```

```text
"owned, dropped right after"
[1, 2, 3]
scoped 7
```

### 2. Invariance of `&mut T`

```rust
fn overwrite<'a>(slot: &mut &'a str, value: &'a str) {
    *slot = value;
}

fn main() {
    let mut message: &'static str = "static";
    {
        let temp = String::from("temporary");
        overwrite(&mut message, &temp);
    }
    println!("{message}");
}
```

```text
error[E0597]: `temp` does not live long enough
  --> src/main.rs:9:33
   |
 6 |     let mut message: &'static str = "static";
   |                      ------------ type annotation requires that `temp` is borrowed for `'static`
 7 |     {
 8 |         let temp = String::from("temporary");
   |             ---- binding `temp` declared here
 9 |         overwrite(&mut message, &temp);
   |                                 ^^^^^ borrowed value does not live long enough
10 |     }
   |     - `temp` dropped here while still borrowed
```

Because `&mut &'a str` is invariant in `&'a str`, `'a` is forced to be exactly `'static` (the type of `message`). If the compiler had let `'a` shrink, `message` would dangle at the `println!`. With a plain `&&'a str` (covariant) this would compile, and be harmless, since nothing could be written.

### 3. Contravariance of function arguments

```rust
fn print_any(s: &str) { println!("got {s}"); }

fn main() {
    // A fn that accepts ANY lifetime can be used where only 'static is required
    let f: fn(&'static str) = print_any;
    f("hello");

    // The reverse is rejected:
    // fn needs_static(s: &'static str) {}
    // let g: for<'a> fn(&'a str) = needs_static;  // error[E0308]: mismatched types
}
```

```text
got hello
```

### 4. HRTB: a callback that must accept borrows of *your* locals

```rust
fn with_trimmed<F>(raw: &str, f: F) -> usize
where
    F: for<'a> Fn(&'a str) -> usize,
{
    let owned = raw.trim().to_lowercase(); // local, lives only inside this fn
    f(&owned)
}

fn main() {
    println!("{}", with_trimmed("  Hello World ", |s| s.len()));
    println!("{}", with_trimmed("  Hello World ", |s| s.matches('o').count()));
}
```

```text
11
2
```

Without `for<'a>`, a lifetime parameter on `with_trimmed` would be picked by the *caller* and could not name the local `owned`. Note that `Fn(&str) -> usize` is sugar for exactly this HRTB; you write `for<'a>` explicitly mainly in `where` clauses on non-`Fn` traits, e.g. `for<'de> T: Deserialize<'de>` (spelled `DeserializeOwned` in serde).

### 5. `PhantomData` for an unused lifetime or type

```rust
use std::marker::PhantomData;

// A borrowed view built from a raw pointer: we must tell the compiler about 'a
struct RawSlice<'a, T> {
    ptr: *const T,
    len: usize,
    _borrow: PhantomData<&'a T>, // covariant in 'a and T, ties us to the source
}

impl<'a, T> RawSlice<'a, T> {
    fn new(s: &'a [T]) -> Self {
        RawSlice { ptr: s.as_ptr(), len: s.len(), _borrow: PhantomData }
    }
    fn get(&self, i: usize) -> Option<&'a T> {
        // SAFETY: ptr/len came from a live &'a [T]; i is bounds-checked
        (i < self.len).then(|| unsafe { &*self.ptr.add(i) })
    }
}

// A typed ID that does not own a T: PhantomData<fn() -> T> keeps it Send/Sync
// and covariant regardless of T
struct Id<T>(u32, PhantomData<fn() -> T>);

fn main() {
    let v = vec![10, 20, 30];
    let r = RawSlice::new(&v);
    println!("{:?} {:?}", r.get(1), r.get(5));
    let user: Id<String> = Id(7, PhantomData);
    println!("id {}", user.0);
}
```

```text
Some(20) None
id 7
```

Without `_borrow`, `RawSlice` would have an unused lifetime parameter (E0392) and, worse, nothing would stop `v` being dropped while `r` is alive.

### 6. The self-referential struct problem

```rust
struct Doc<'a> {
    text: String,
    title: &'a str, // wants to point into `text`
}
// There is no way to construct this: `title` would borrow `text`, which is being
// moved into the struct, and moving the struct would invalidate the pointer.
```

Practical options, in order of preference:

```rust
use std::ops::Range;

struct Doc {
    text: String,
    title: Range<usize>,            // 1. store indices, not references
}

impl Doc {
    fn new(text: String) -> Self {
        let end = text.find('\n').unwrap_or(text.len());
        Doc { text, title: 0..end }
    }
    fn title(&self) -> &str { &self.text[self.title.clone()] }
}

fn main() {
    let d = Doc::new("Release notes\nv2.0 adds...".into());
    println!("{}", d.title());
}
```

```text
Release notes
```

Other options: split owner and view into two structs (`let text = …; let view = View::new(&text);`), use `Rc`/`Arc` shared ownership, or a crate such as `self_cell`/`ouroboros` that encapsulates the unsafe. `async fn` futures *are* self-referential, which is why they need `Pin`; see [Async Internals](./07-async-internals-pin-and-futures).

---

## Pitfalls

- **`&'a mut self` on a struct with `'a`.** Writing `fn push(&'a mut self)` on `impl<'a> Foo<'a>` borrows `self` for the whole of `'a`, usually forever; you can then never use the value again. Leave `&mut self` unannotated.
- **Returning `impl Trait` in edition 2024 captures every lifetime.** If the returned iterator does not actually borrow an argument, add `+ use<>` (or list only what it uses) so callers can drop the argument early.
- **`T: 'a` is not "T lives for `'a`".** It is a constraint on references *inside* `T`. A `u32` satisfies `u32: 'static` while living on the stack.
- **Accidental invariance.** Storing `&'a mut Vec<&'a str>` ties two lifetimes together invariantly and causes baffling errors; use two parameters `&'m mut Vec<&'s str>`.

---

## See also

- [Lifetimes](/languages/rust/basics/ownership-and-borrowing/03-lifetimes) — the basics
- [Advanced Traits](./01-advanced-traits) — GATs, which need `where Self: 'a`
- [Unsafe Rust](./05-unsafe-rust) — where variance mistakes turn into real UB
- [Memory Layout & repr](./08-memory-layout-and-repr) — `PhantomData` is a zero-sized type

---

Next: [Declarative Macros](./03-macros-declarative)
