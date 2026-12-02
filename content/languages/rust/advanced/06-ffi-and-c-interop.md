---
title: "FFI & C Interop"
date: 2026-12-02
description: "Calling C from Rust and Rust from C: extern blocks, #[repr(C)], CString and CStr, bindgen and cbindgen, linking with build.rs, callbacks with user data, and keeping panics from crossing the boundary."
tags: [rust, advanced, ffi]
lang: rust
topic: advanced
---

# FFI & C Interop

The C ABI is the lingua franca of native code: every OS API, most system libraries and every other language's FFI speak it. Rust can call C functions, expose functions that C can call, and share structs with C, as long as both sides agree on **calling convention**, **layout** and **ownership**. The compiler checks none of that across the boundary, so FFI is where most real-world `unsafe` lives (see [Unsafe Rust](./05-unsafe-rust)).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>unsafe extern "C" { fn strlen(s: *const c_char) -&gt; usize; safe fn abs(x: c_int) -&gt; c_int; }</code><span class="syntax-num">(1) <span class="std-badge">since 1.82</span></span></div>
  <div class="syntax-row"><code>#[unsafe(no_mangle)] pub extern "C" fn name(…) -&gt; … { … }</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>#[repr(C)] struct S { … }</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>#[link(name = "z")] unsafe extern "C" { … }</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>extern "C-unwind" fn f()</code><span class="syntax-num">(5) <span class="std-badge">since 1.71</span></span></div>
</div>

1. **Import** foreign functions. In edition 2024 the block itself must be `unsafe extern`; each item is `unsafe` to call unless marked `safe`.
2. **Export** a Rust function with an unmangled symbol name and the C calling convention. Edition 2024 requires the `unsafe(…)` wrapper because two symbols with the same name are UB.
3. **C-compatible layout**: fields in declaration order with C padding rules (see [Memory Layout](./08-memory-layout-and-repr)).
4. **Link** against a native library.
5. **Unwinding ABI** — allows a panic (or C++ exception) to unwind across the boundary. Plain `"C"` aborts instead.

---

## Explanation

### Type mapping

| C | Rust |
|---|---|
| `int`, `unsigned`, `long`, `char` | `c_int`, `c_uint`, `c_long`, `c_char` (from `std::ffi` / `core::ffi`) |
| `int32_t`, `uint8_t`, `double` | `i32`, `u8`, `f64` |
| `size_t` / `uintptr_t` | `usize` |
| `bool` (C99) | `bool` |
| `T*` / `const T*` | `*mut T` / `*const T` (or `Option<&T>` / `Option<&mut T>` when non-null-or-null) |
| function pointer | `extern "C" fn(…) -> …`, nullable as `Option<extern "C" fn(…)>` |
| `const char*` (borrowed) | `*const c_char`, viewed with `CStr` |
| `char*` (owned, you free it) | `CString::into_raw` / `CString::from_raw` |
| opaque `struct Foo*` | `#[repr(C)] pub struct Foo { _private: [u8; 0] }`, only ever used behind a pointer |

### Strings

| Type | Owned? | NUL-terminated? | Use |
|---|---|---|---|
| `String` / `&str` | yes / no | no | Rust side |
| `CString` / `&CStr` | yes / no | **yes**, no interior NULs | crossing the boundary |
| `c"literal"` | `&'static CStr` <span class="std-badge">since 1.77</span> | yes | constants |

### Ownership rule

**Whoever allocated, frees.** Memory from `malloc` goes back to `free`; a `Box` or `CString` handed to C must come back to Rust to be dropped (`Box::from_raw`, `CString::from_raw`). Mixing allocators is UB.

### Tooling

| Tool | Direction | Output |
|---|---|---|
| `bindgen` | C headers to Rust | `extern` declarations and `#[repr(C)]` structs |
| `cbindgen` | Rust crate to C header | `.h` file for your `extern "C"` API |
| `cc` crate | build C sources from `build.rs` | a static library linked into your crate |

---

## Examples

### 1. Calling libc

```rust
use std::ffi::{c_char, c_int, CStr, CString};

unsafe extern "C" {
    safe fn abs(x: c_int) -> c_int;             // no preconditions: callable safely
    fn strlen(s: *const c_char) -> usize;       // needs a valid NUL-terminated pointer
    fn getenv(name: *const c_char) -> *const c_char;
}

fn main() {
    println!("abs = {}", abs(-42));

    let s = CString::new("hello").unwrap();
    // SAFETY: `s` is a valid NUL-terminated string that outlives the call
    println!("strlen = {}", unsafe { strlen(s.as_ptr()) });

    // SAFETY: c"HOME" is NUL-terminated; getenv returns null or a valid C string
    let home = unsafe { getenv(c"HOME".as_ptr()) };
    if !home.is_null() {
        // SAFETY: non-null result of getenv points to a NUL-terminated string
        let home = unsafe { CStr::from_ptr(home) };
        println!("HOME is {} bytes", home.to_bytes().len());
    }

    println!("{}", CString::new("a\0b").unwrap_err());
}
```

```text
abs = 42
strlen = 5
HOME is 13 bytes
nul byte found in provided data at position: 1
```

(The `HOME` length depends on your machine.)

### 2. Linking a C file with `build.rs`

```c
// c/stats.c
#include <stddef.h>
typedef struct { double min; double max; } Range;

Range range_of(const double *xs, size_t n) {
    Range r = { xs[0], xs[0] };
    for (size_t i = 1; i < n; i++) {
        if (xs[i] < r.min) r.min = xs[i];
        if (xs[i] > r.max) r.max = xs[i];
    }
    return r;
}
```

```rust
// build.rs   ([build-dependencies] cc = "1")
fn main() {
    cc::Build::new().file("c/stats.c").compile("stats"); // emits link directives
    println!("cargo::rerun-if-changed=c/stats.c");
}
```

```rust
// src/main.rs
#[repr(C)]
#[derive(Debug)]
struct Range { min: f64, max: f64 }

unsafe extern "C" {
    fn range_of(xs: *const f64, n: usize) -> Range;
}

fn safe_range(xs: &[f64]) -> Option<Range> {
    if xs.is_empty() { return None; }           // C code reads xs[0] unconditionally
    // SAFETY: pointer/len come from a live non-empty slice
    Some(unsafe { range_of(xs.as_ptr(), xs.len()) })
}

fn main() {
    println!("{:?}", safe_range(&[3.0, -1.5, 8.25]));
    println!("{:?}", safe_range(&[]));
}
```

```text
Some(Range { min: -1.5, max: 8.25 })
None
```

For a system library use `println!("cargo::rustc-link-lib=z")` (plus `cargo::rustc-link-search=native=/path`) in `build.rs`, or `#[link(name = "z")]` on the extern block; `pkg-config`/`vcpkg` crates find paths for you. For large headers, generate the extern block with `bindgen::Builder::default().header("wrapper.h").generate()` in `build.rs` and `include!` the output.

### 3. Callbacks: a plain function pointer

```rust
use std::ffi::{c_int, c_void};

unsafe extern "C" {
    fn qsort(base: *mut c_void, n: usize, size: usize,
             cmp: extern "C" fn(*const c_void, *const c_void) -> c_int);
}

extern "C" fn by_value(a: *const c_void, b: *const c_void) -> c_int {
    // SAFETY: qsort passes pointers to elements of our i32 array
    let (a, b) = unsafe { (*(a as *const i32), *(b as *const i32)) };
    a.cmp(&b) as c_int // Ordering is -1 / 0 / 1
}

fn main() {
    let mut v = [5, 3, 9, 1];
    // SAFETY: base/n/size describe `v` exactly; by_value matches the element type
    unsafe { qsort(v.as_mut_ptr().cast(), v.len(), size_of::<i32>(), by_value) };
    println!("{v:?}");
}
```

```text
[1, 3, 5, 9]
```

### 4. Callbacks with a closure: the `void*` trampoline

Most C APIs take `void (*cb)(void *user, …)` plus a `void *user`. Pass a pointer to your closure as `user` and a generic trampoline as `cb`:

```rust
use std::ffi::{c_int, c_void};

// Pretend C API: calls cb(user, x) for each element
extern "C" fn c_for_each(xs: *const c_int, n: usize,
                         cb: extern "C" fn(*mut c_void, c_int), user: *mut c_void) {
    for i in 0..n { cb(user, unsafe { *xs.add(i) }); }
}

extern "C" fn trampoline<F: FnMut(c_int)>(user: *mut c_void, x: c_int) {
    // SAFETY: `user` is the &mut F passed below, alive for the whole call
    let f = unsafe { &mut *(user as *mut F) };
    f(x);
}

fn for_each<F: FnMut(c_int)>(xs: &[c_int], mut f: F) {
    c_for_each(xs.as_ptr(), xs.len(), trampoline::<F>, (&raw mut f).cast());
}

fn main() {
    let mut total = 0;
    for_each(&[1, 2, 3, 4], |x| total += x);
    println!("total = {total}");
}
```

```text
total = 10
```

If C stores the callback for later, `Box` the closure, pass `Box::into_raw`, and provide a "free" function that calls `Box::from_raw`.

### 5. Exporting a Rust library to C

```toml
[lib]
crate-type = ["cdylib", "staticlib"]
```

```rust
use std::ffi::{c_char, CString};
use std::panic;

#[unsafe(no_mangle)]
pub extern "C" fn fl_sum(ptr: *const f64, len: usize) -> f64 {
    if ptr.is_null() { return 0.0; }
    // SAFETY: caller contract (documented in the header): ptr[0..len] is valid
    let xs = unsafe { std::slice::from_raw_parts(ptr, len) };
    xs.iter().sum()
}

/// Returns a heap string the caller must release with `fl_string_free`.
#[unsafe(no_mangle)]
pub extern "C" fn fl_version() -> *mut c_char {
    CString::new(env!("CARGO_PKG_VERSION")).unwrap().into_raw()
}

#[unsafe(no_mangle)]
pub extern "C" fn fl_string_free(s: *mut c_char) {
    if !s.is_null() {
        // SAFETY: s came from CString::into_raw in fl_version
        drop(unsafe { CString::from_raw(s) });
    }
}

/// Never let a panic reach C: convert it to an error code.
#[unsafe(no_mangle)]
pub extern "C" fn fl_parse_price(s: *const c_char, out: *mut f64) -> i32 {
    let result = panic::catch_unwind(|| {
        // SAFETY: caller passes a valid C string and a writable out pointer
        let text = unsafe { std::ffi::CStr::from_ptr(s) }.to_str().ok()?;
        let v: f64 = text.trim().parse().ok()?;
        unsafe { *out = v };
        Some(())
    });
    match result { Ok(Some(())) => 0, Ok(None) => 1, Err(_) => -1 }
}
```

`cbindgen --lang c --output flowkit.h` then produces (standard `#include`s and the doc comments, which become `/** … */` blocks, omitted):

```c
double fl_sum(const double *ptr, uintptr_t len);
char *fl_version(void);
void fl_string_free(char *s);
int32_t fl_parse_price(const char *s, double *out);
```

---

## Pitfalls

- **Panics across `extern "C"`.** Since Rust 1.81 a panic escaping an `extern "C"` function aborts the process ("panic in a function that cannot unwind"). Catch it with `catch_unwind`, or use `"C-unwind"` when both sides really support unwinding.
- **`let p = CString::new(s).unwrap().as_ptr();`** creates a dangling pointer: the temporary `CString` is dropped at the end of the statement (rustc warns with `dangling_pointers_from_temporaries`). Bind the `CString` to a variable first.
- **Forgetting `#[repr(C)]`** on a struct passed by value or pointer: Rust's default layout may reorder fields.
- **`bool`, enums and references from C** must hold valid values. A C `enum` can carry any `int`; model it as a `c_int` (or a `#[repr(C)]` newtype) and convert with `TryFrom`, not as a Rust `enum`.
- **Thread affinity and re-entrancy.** Many C libraries (GUI toolkits, some audio APIs) require calls from one thread; encode that with a non-`Send` handle type.

---

## See also

- [Unsafe Rust](./05-unsafe-rust) — invariants and `SAFETY` comments
- [Memory Layout & repr](./08-memory-layout-and-repr) — `repr(C)` and `repr(transparent)` in detail
- [wasm-bindgen core concepts](/languages/rust/wasm-bindgen/00-core-concepts) — FFI with JavaScript instead of C
- [Extism: hosting Wasm plugins](/languages/rust/extism/01-hosting-wasm-plugins) — a sandboxed alternative to native plugins

---

Next: [Async Internals: Pin & Futures](./07-async-internals-pin-and-futures)
