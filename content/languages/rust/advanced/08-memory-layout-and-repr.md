---
title: "Memory Layout & repr"
date: 2026-12-02
description: "Size, alignment and padding; repr(C), repr(transparent), repr(packed) and primitive reprs; niche optimisation and enum layout; zero-sized types; and DSTs with fat pointers."
tags: [rust, advanced, memory]
lang: rust
topic: advanced
---

# Memory Layout & `repr`

Every Rust type has a **size** and an **alignment**, and the compiler is free to choose field order and enum tag encoding unless you ask for a specific `repr`. That freedom is what lets `Option<&T>` cost nothing; giving it up with `#[repr(C)]` is what makes FFI possible. All numbers below are for a 64-bit target (x86_64 or aarch64).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>size_of::&lt;T&gt;()</code> / <code>align_of::&lt;T&gt;()</code> / <code>size_of_val(&amp;v)</code><span class="syntax-num">(1) <span class="std-badge">in prelude since 1.80</span></span></div>
  <div class="syntax-row"><code>std::mem::offset_of!(Type, field)</code><span class="syntax-num">(2) <span class="std-badge">since 1.77</span></span></div>
  <div class="syntax-row"><code>#[repr(C)]</code> / <code>#[repr(transparent)]</code> / <code>#[repr(packed)]</code> / <code>#[repr(align(64))]</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>#[repr(u8)] enum E { A = 1, B = 2 }</code><span class="syntax-num">(4)</span></div>
</div>

1. **Query** size and alignment of a type, or the size of a (possibly unsized) value.
2. **Field offset** in bytes.
3. **Struct reprs** — C layout, same layout as the single non-ZST field, no padding (alignment 1), or a raised minimum alignment.
4. **Primitive repr for enums** — fixes the tag type (and, with fields, a defined C-like union layout).

---

## Explanation

### The rules every layout obeys

- A value's address is a multiple of its **alignment** (a power of two).
- **Size is a multiple of alignment**, so arrays need no gaps between elements.
- Each field sits at an offset that is a multiple of *its* alignment; the gaps are **padding**.

### What each `repr` guarantees

| repr | Field order | Use |
|---|---|---|
| default (`Rust`) | **Unspecified**; rustc currently sorts to minimise padding | Everything that never crosses an FFI or file boundary |
| `C` | Declaration order, C padding rules | FFI, memory-mapped headers, shared memory |
| `transparent` | Identical to the single non-zero-sized field, *including ABI* | Newtypes passed to C, `UnsafeCell`-style wrappers |
| `packed` / `packed(N)` | Declaration order, alignment lowered to 1 (or N) | Wire formats; references to fields are an error |
| `align(N)` | (combines with others) | Avoid false sharing: `#[repr(align(64))]` per-core counters |
| `u8`, `i32`, … on enums | Fixed tag size, defined discriminant values | `as u8` casts, FFI enums, compact storage |

### Niches

A **niche** is a bit pattern a type can never legally hold: `0` for `&T`, `Box<T>`, `NonZeroU32`; `2..=255` for `bool`; values above `0x10FFFF` for `char`; unused discriminants for a fieldless enum. The compiler stores the tag of an enclosing enum in that niche instead of adding a tag byte. That is the **niche optimisation**, and it is guaranteed for `Option` of references, `Box`, `NonNull`, `NonZero*` and function pointers.

### Fat pointers

A pointer to a **dynamically sized type** (DST) carries metadata:

| Pointer | Metadata | Size |
|---|---|---|
| `&T`, `Box<T>` (sized `T`) | none | 8 |
| `&[T]`, `&str`, `Box<[T]>` | length | 16 |
| `&dyn Trait`, `Box<dyn Trait>` | vtable pointer | 16 |
| `Arc<str>`, `Rc<[T]>` | length | 16 |

---

## Examples

### 1. Padding and field order

```rust
use std::mem::offset_of;

struct Rusty { a: u8, b: u32, c: u16 }

#[repr(C)]
struct CLike { a: u8, b: u32, c: u16 }

#[repr(C, packed)]
struct Packed { a: u8, b: u32, c: u16 }

fn main() {
    println!("Rusty  size={} align={}", size_of::<Rusty>(), align_of::<Rusty>());
    println!("CLike  size={} align={}", size_of::<CLike>(), align_of::<CLike>());
    println!("CLike  offsets a={} b={} c={}",
        offset_of!(CLike, a), offset_of!(CLike, b), offset_of!(CLike, c));
    println!("Packed size={} align={}", size_of::<Packed>(), align_of::<Packed>());
}
```

```text
Rusty  size=8 align=4
CLike  size=12 align=4
CLike  offsets a=0 b=4 c=8
Packed size=7 align=1
```

| Offset | 0 | 1–3 | 4–7 | 8–9 | 10–11 |
|---|---|---|---|---|---|
| `CLike` | `a` | padding | `b` | `c` | tail padding |

The default repr reordered the fields (`b`, `c`, `a`) and saved 4 bytes. In `repr(C)` you get the same saving by ordering fields from largest to smallest alignment yourself.

### 2. Niche optimisation

```rust
use std::num::NonZeroU32;

fn main() {
    println!("&u8 {} / Option<&u8> {}", size_of::<&u8>(), size_of::<Option<&u8>>());
    println!("Box<u8> {} / Option<Box<u8>> {}", size_of::<Box<u8>>(), size_of::<Option<Box<u8>>>());
    println!("u32 {} / Option<u32> {}", size_of::<u32>(), size_of::<Option<u32>>());
    println!("NonZeroU32 {} / Option<NonZeroU32> {}",
        size_of::<NonZeroU32>(), size_of::<Option<NonZeroU32>>());
    println!("bool {} / Option<Option<bool>> {}", size_of::<bool>(), size_of::<Option<Option<bool>>>());
    println!("char {} / Option<char> {}", size_of::<char>(), size_of::<Option<char>>());
    println!("String {} / Option<String> {}", size_of::<String>(), size_of::<Option<String>>());
}
```

```text
&u8 8 / Option<&u8> 8
Box<u8> 8 / Option<Box<u8>> 8
u32 4 / Option<u32> 8
NonZeroU32 4 / Option<NonZeroU32> 4
bool 1 / Option<Option<bool>> 1
char 4 / Option<char> 4
String 24 / Option<String> 24
```

`u32` uses every bit pattern, so `Option<u32>` needs a separate tag (padded to 8). If "zero means absent" in your domain, `Option<NonZeroU32>` is half the size.

The [FlowLens chart](/projects/flowlens-chart/) pins this down in a test: its fieldless `BookSide` enum (`Bid = 0, Ask = 1`) is one byte, and `size_of::<Option<BookSide>>() == 1` because `None` lives in the unused discriminant `2` ([Rust Patterns §2](/languages/rust/basics/01-patterns-from-a-real-codebase), [Testing & lessons](/projects/flowlens-chart/06-testing-and-lessons)). A layout regression becomes a failing test instead of a silent memory increase.

### 3. Enum layout

```rust
enum Shape { Circle(f32), Rect(f32, f32), Empty }
enum Wide { Small(u8), Big(u64) }
enum Msg { Text(String), Quit }

fn main() {
    println!("Shape {}", size_of::<Shape>());          // tag + largest payload
    println!("Wide {}", size_of::<Wide>());            // tag padded to u64 alignment
    println!("Msg {}", size_of::<Msg>());              // Quit stored in String's niche
    println!("Result<u32, ()> {}", size_of::<Result<u32, ()>>());
    println!("Result<Box<u8>, ()> {}", size_of::<Result<Box<u8>, ()>>());
}
```

```text
Shape 12
Wide 16
Msg 24
Result<u32, ()> 8
Result<Box<u8>, ()> 8
```

When one variant is far larger than the rest, every value pays for it; Clippy's `large_enum_variant` suggests boxing the big payload.

### 4. Primitive and transparent reprs

```rust
#[repr(u8)]
#[derive(Debug, Clone, Copy)]
enum Opcode { Ping = 0x01, Subscribe = 0x10, Unsubscribe = 0x11 }

impl TryFrom<u8> for Opcode {
    type Error = u8;
    fn try_from(b: u8) -> Result<Self, u8> {
        match b {
            0x01 => Ok(Self::Ping),
            0x10 => Ok(Self::Subscribe),
            0x11 => Ok(Self::Unsubscribe),
            other => Err(other),
        }
    }
}

#[repr(transparent)]
struct Meters(f64); // same size, alignment and calling convention as f64

fn main() {
    println!("{} {:?} {:?}", Opcode::Subscribe as u8, Opcode::try_from(0x11), Opcode::try_from(7));
    println!("{} {}", size_of::<Meters>(), align_of::<Meters>());
}
```

```text
16 Ok(Unsubscribe) Err(7)
8 8
```

Never `transmute` a `u8` into a `repr(u8)` enum without checking: an out-of-range discriminant is UB.

### 5. Zero-sized types

```rust
use std::marker::PhantomData;
use std::collections::HashMap;

struct Marker;

fn main() {
    println!("{} {} {} {}", size_of::<()>(), size_of::<Marker>(),
             size_of::<PhantomData<String>>(), size_of::<[u64; 0]>());

    let v: Vec<()> = vec![(); 1_000_000]; // no heap allocation at all
    println!("len={} cap={}", v.len(), v.capacity());

    // HashMap<K, ()> is how HashSet<K> is implemented: values take no space
    let set: HashMap<&str, ()> = [("bid", ()), ("ask", ())].into();
    println!("{}", set.len());
}
```

```text
0 0 0 0
len=1000000 cap=18446744073709551615
2
```

ZSTs let generic code "turn off" a field: `HashMap<K, ()>`, typestate markers ([Type-Driven Design](./10-type-driven-design)), and `PhantomData` ([Lifetimes & Variance](./02-advanced-lifetimes-and-variance)).

### 6. DSTs and fat pointers

```rust
use std::fmt::Debug;
use std::sync::Arc;

fn main() {
    println!("&str {}  &[u8] {}  &dyn Debug {}", size_of::<&str>(), size_of::<&[u8]>(), size_of::<&dyn Debug>());
    println!("Box<dyn Debug> {}  Arc<str> {}  &&str {}", size_of::<Box<dyn Debug>>(), size_of::<Arc<str>>(), size_of::<&&str>());

    let s: &str = "héllo";
    let xs: &[u32] = &[1, 2, 3];
    println!("size_of_val: {} {}", size_of_val(s), size_of_val(xs));
}
```

```text
&str 16  &[u8] 16  &dyn Debug 16
Box<dyn Debug> 16  Arc<str> 16  &&str 8
size_of_val: 6 12
```

`size_of_val` reads the length from the fat pointer: `"héllo"` is 6 bytes of UTF-8. A `&&str` is thin again, which is a common trick for storing a DST reference in a single-word slot (e.g. through an FFI `void*`).

---

## Pitfalls

- **Relying on default layout.** Never `transmute` between two default-repr structs, even with identical fields, or write them to disk byte-for-byte. Use `repr(C)` and check with `offset_of!`.
- **References into packed structs.** `&packed.b` is an error (E0793) because it could be unaligned. Copy the field out (`{ packed.b }`) or use `&raw const packed.b` with `read_unaligned`.
- **Assuming `u128` alignment.** It is 16 on x86_64 since Rust 1.77 (matching C), 8 on some older toolchains; don't hardcode it.
- **Benchmarks lie about layout wins.** Smaller structs help when you iterate millions of them; measure with [Performance & Profiling](./09-performance-and-profiling) before contorting types.

---

## See also

- [Scalar & Compound Types](/languages/rust/basics/variables-and-types/02-scalar-and-compound-types) — the primitive sizes
- [FFI & C Interop](./06-ffi-and-c-interop) — where `repr(C)` is mandatory
- [Unsafe Rust](./05-unsafe-rust) — validity invariants and niches
- [C++ alignment & padding](/languages/cpp/basics/memory/04-alignment-and-padding) — the same rules from the C++ side

---

Next: [Performance & Profiling](./09-performance-and-profiling)
