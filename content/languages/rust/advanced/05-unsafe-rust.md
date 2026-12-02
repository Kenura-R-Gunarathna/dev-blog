---
title: "Unsafe Rust"
date: 2026-12-02
description: "What unsafe actually unlocks, raw pointers, unsafe fn and blocks under edition 2024, writing down invariants with SAFETY comments, MaybeUninit, and catching undefined behaviour with Miri."
tags: [rust, advanced, unsafe]
lang: rust
topic: advanced
---

# Unsafe Rust

`unsafe` does not turn off the borrow checker. It unlocks a short list of extra operations whose correctness the compiler **cannot verify**, and makes you responsible for upholding the rules those operations depend on. Breaking them is **undefined behaviour (UB)**: not a crash you can catch, but permission for the optimiser to assume it never happens.

The goal of unsafe code is almost always to build a **safe abstraction**: a small `unsafe` core (a `Vec`, a lock, an FFI wrapper) behind an API that no safe caller can misuse.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>unsafe { … }</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>unsafe fn f(p: *const T) -&gt; T</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>unsafe trait Tr {}</code> / <code>unsafe impl Send for S {}</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>&amp;raw const x</code> / <code>&amp;raw mut x</code><span class="syntax-num">(4) <span class="std-badge">since 1.82</span></span></div>
  <div class="syntax-row"><code>unsafe extern "C" { … }</code> / <code>#[unsafe(no_mangle)]</code><span class="syntax-num">(5) <span class="std-badge">required in edition 2024</span></span></div>
</div>

1. **Unsafe block** — "I have checked the preconditions of the unsafe operations in here."
2. **Unsafe function** — "callers must uphold preconditions I document." In edition 2024 the body is *not* implicitly an unsafe block (`unsafe_op_in_unsafe_fn` warns), so each operation needs its own `unsafe { }`.
3. **Unsafe trait / impl** — the trait has invariants the compiler can't check; implementing it is a promise.
4. **Raw borrow** — create a raw pointer without creating an intermediate reference (needed for unaligned or uninitialised places and `static mut`).
5. **Unsafe attributes and extern blocks** — see [FFI](./06-ffi-and-c-interop).

---

## Explanation

### The five superpowers

| Operation | Why the compiler can't check it |
|---|---|
| Dereference a raw pointer (`*const T`, `*mut T`) | It may be null, dangling, unaligned or aliased |
| Call an `unsafe fn` (including most FFI functions) | It has documented preconditions |
| Access or modify a `static mut` | Any thread could be touching it |
| Implement an `unsafe trait` (`Send`, `Sync`, `GlobalAlloc`) | The trait's contract is semantic |
| Read a field of a `union` | Which variant is active is not tracked |

Everything else (borrow checking, type checking, bounds checks on `v[i]`) still applies inside `unsafe`.

### What counts as UB (abridged)

- Dereferencing a dangling, null or unaligned pointer.
- Breaking aliasing: a `&mut T` that is not unique, or mutating through a `&T` without `UnsafeCell`.
- Producing an invalid value: a `bool` that isn't 0/1, an out-of-range enum discriminant, a null `&T`, uninitialised integers.
- Data races.
- Unwinding out of a function that cannot unwind, and calling a function with the wrong ABI.

### Invariants and `SAFETY` comments

The convention (checkable with Clippy's opt-in `undocumented_unsafe_blocks` lint) is:

- Every `unsafe fn` has a `# Safety` doc section listing caller obligations.
- Every `unsafe { }` block has a `// SAFETY:` comment explaining **why** those obligations hold here.

Soundness is a property of the **module**: any safe function in the same module that can break an invariant (e.g. set `len` past capacity) makes the unsafe code unsound, even if no `unsafe` appears in it.

---

## Examples

### 1. Raw pointers: creating is safe, dereferencing is not

```rust
fn main() {
    let mut x = 10;
    let q = &raw mut x;         // *mut i32, safe to create
    // SAFETY: q points to a live, aligned, initialised local and no
    // reference to `x` is alive while we write through it.
    unsafe { *q += 5; }

    let p = &raw const x;       // *const i32
    // SAFETY: same reasoning; read-only access.
    println!("x = {}", unsafe { *p });

    let dangling = 0x1 as *const i32; // also safe to create...
    println!("is null: {}", dangling.is_null());
    // unsafe { *dangling }           // ...but dereferencing it would be UB
}
```

```text
x = 15
is null: false
```

### 2. A safe abstraction: `split_at_mut`

The borrow checker cannot see that two halves of one slice are disjoint. The standard library uses raw pointers internally; here is the same idea:

```rust
use std::slice;

fn split_at_mut(v: &mut [i32], mid: usize) -> (&mut [i32], &mut [i32]) {
    let len = v.len();
    assert!(mid <= len, "mid out of bounds"); // establishes the invariant
    let ptr = v.as_mut_ptr();
    // SAFETY: `mid <= len`, so [0, mid) and [mid, len) are in bounds of the
    // original allocation and do not overlap; both inherit `v`'s lifetime.
    unsafe {
        (
            slice::from_raw_parts_mut(ptr, mid),
            slice::from_raw_parts_mut(ptr.add(mid), len - mid),
        )
    }
}

fn main() {
    let mut data = [1, 2, 3, 4, 5];
    let (left, right) = split_at_mut(&mut data, 2);
    left[0] = 100;
    right[0] = 300;
    println!("{data:?}");
}
```

```text
[100, 2, 300, 4, 5]
```

Remove the `assert!` and the function becomes **unsound**: a safe caller passing `mid = 99` could cause UB.

### 3. `unsafe fn` under edition 2024

```rust
/// Returns the element at `i` without bounds checking.
///
/// # Safety
/// `i` must be less than `v.len()`.
unsafe fn get_fast(v: &[u32], i: usize) -> u32 {
    // SAFETY: the caller guarantees `i < v.len()`.
    unsafe { *v.get_unchecked(i) }
}

fn main() {
    let v = [7, 8, 9];
    // SAFETY: 2 < 3
    let x = unsafe { get_fast(&v, 2) };
    println!("{x}");
}
```

```text
9
```

Without the inner `unsafe { }`, edition 2024 warns:

```text
warning[E0133]: call to unsafe function `core::slice::<impl [T]>::get_unchecked` is unsafe and requires unsafe block
 --> src/main.rs:6:6
  |
6 |     *v.get_unchecked(i)
  |      ^^^^^^^^^^^^^^^^^^ call to unsafe function
  |
  = note: consult the function's documentation for information on how to avoid undefined behavior
note: an unsafe function restricts its caller, but its body is safe by default
 --> src/main.rs:5:1
  |
5 | unsafe fn get_fast(v: &[u32], i: usize) -> u32 {
  | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  = note: for more information, see <https://doc.rust-lang.org/edition-guide/rust-2024/unsafe-op-in-unsafe-fn.html>
  = note: `#[warn(unsafe_op_in_unsafe_fn)]` (part of `#[warn(rust_2024_compatibility)]`) on by default
```

### 4. `MaybeUninit`: initialising without a default

```rust
use std::mem::MaybeUninit;

fn squares<const N: usize>() -> [u64; N] {
    let mut arr: [MaybeUninit<u64>; N] = [const { MaybeUninit::uninit() }; N];
    for (i, slot) in arr.iter_mut().enumerate() {
        slot.write((i as u64) * (i as u64));
    }
    // SAFETY: every element was written in the loop above, and
    // [MaybeUninit<u64>; N] has the same layout as [u64; N].
    unsafe { MaybeUninit::array_assume_init(arr) }
}
```

`array_assume_init` is still unstable, so on stable write the last line as:

```rust
    // SAFETY: as above
    unsafe { std::mem::transmute_copy::<[MaybeUninit<u64>; N], [u64; N]>(&arr) }
```

or, simpler and fully safe, `std::array::from_fn(|i| (i as u64) * (i as u64))`, which compiles to the same code. Reach for `MaybeUninit` for out-parameters from FFI and for buffers whose elements are expensive or impossible to default. Never use `mem::uninitialized()` or `mem::zeroed()` for types where all-zero is invalid (`&T`, `Box<T>`, `NonZero*`).

### 5. `static mut` in edition 2024

```rust
static mut COUNTER: u32 = 0;

fn bump() -> u32 {
    // SAFETY: only called from the main thread in this program.
    unsafe {
        // let r = &mut COUNTER;  // error: creating a mutable reference to mutable static
        let p = &raw mut COUNTER;
        *p += 1;
        *p
    }
}

fn main() {
    bump();
    println!("{}", bump());
}
```

```text
2
```

Edition 2024 makes the `static_mut_refs` lint deny-by-default, so taking `&`/`&mut` of a `static mut` is rejected (older editions only warn); the compiler suggests `&raw mut` instead. Better still: use an `AtomicU32` or a `Mutex` and no `unsafe` at all; see [Atomics](./11-atomics-and-memory-ordering).

### 6. Catching UB with Miri

```rust
fn main() {
    let p: *const i32;
    {
        let b = Box::new(5);
        p = &*b;
    } // b freed here
    // SAFETY: (wrong!) p is dangling
    println!("{}", unsafe { *p });
}
```

`cargo run` may well print `5`. Miri, an interpreter that checks every memory access, does not:

```bash
rustup +nightly component add miri
cargo +nightly miri run      # or: cargo +nightly miri test
```

```text
error: Undefined Behavior: memory access failed: alloc… has been freed, so this pointer is dangling
 --> src/main.rs:8:29
  |
8 |     println!("{}", unsafe { *p });
  |                             ^^ Undefined Behavior occurred here
```

(Illustrative: Miri needs a nightly toolchain; the exact wording varies between Miri versions and allocation IDs are abbreviated.) Run your test suite under Miri in CI for any crate with `unsafe`; it also detects aliasing violations (Stacked/Tree Borrows), invalid values, leaks and data races.

---

## Pitfalls

- **References are stricter than pointers.** `&mut *ptr` asserts uniqueness for the reference's lifetime; mixing it with other raw-pointer accesses to the same memory can be UB even if no data race occurs. Stay in raw-pointer land until you hand out the final reference.
- **`transmute` is a sledgehammer.** Prefer `from_ne_bytes`, `as` casts, `ptr::cast`, `bytemuck`/`zerocopy` for byte views.
- **Unsafe trusts safe code, not vice versa.** Your unsafe block may not rely on a user-provided `Ord`, `Hash` or `Iterator::size_hint` being correct.
- **Panics in the middle of an invariant.** If a user callback panics while your `Vec` has `len` set past initialised elements, the destructor will drop garbage. Update state so it is valid at every point a panic could occur ("panic safety").
- **"It works in release" proves nothing.** UB may behave until the next compiler upgrade. Use Miri, sanitizers (`-Zsanitizer=address` on nightly) and tests.

---

## See also

- [FFI & C Interop](./06-ffi-and-c-interop) — the most common reason to write `unsafe`
- [Memory Layout & repr](./08-memory-layout-and-repr) — what makes a value valid
- [Atomics & Memory Ordering](./11-atomics-and-memory-ordering) — `UnsafeCell` and building a lock
- [Box, Rc, Arc & RefCell](/languages/rust/basics/smart-pointers/01-box-rc-arc-and-refcell) — safe interior mutability first

---

Next: [FFI & C Interop](./06-ffi-and-c-interop)
