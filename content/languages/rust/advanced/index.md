---
title: "Advanced Rust"
date: 2026-12-02
description: "Twelve in-depth guides to advanced Rust: traits, lifetimes and variance, macros, unsafe and FFI, async internals, memory layout, performance, type-driven design, atomics, and no_std."
tags: [rust, advanced, overview]
lang: rust
topic: advanced
---

# Advanced Rust

These pages pick up where [Rust Basics](/languages/rust/basics/) stops. They assume you are comfortable with ownership, traits, generics, `Result`, closures and iterators, and they focus on *how things work underneath* and how to use that knowledge to design better APIs. Each page follows the same shape: syntax, explanation, runnable examples with real output, pitfalls.

Examples target **stable Rust, edition 2024**, and reference the [FlowLens chart](/projects/flowlens-chart/) where it uses a technique for real.

---

## Guides

| # | Guide | In one line |
|---|---|---|
| **01** | [Advanced Traits](./01-advanced-traits) | Associated types vs generics, blanket impls, the orphan rule, supertraits, dyn compatibility and GATs |
| **02** | [Lifetimes & Variance](./02-advanced-lifetimes-and-variance) | The exact elision rules, what `T: 'static` means, `for<'a>` bounds, variance, `PhantomData`, self-references |
| **03** | [Declarative Macros](./03-macros-declarative) | `macro_rules!` fragments, repetition, hygiene, tt-munching, `$crate` and `cargo expand` |
| **04** | [Procedural Macros](./04-procedural-macros) | Derive, attribute and function-like macros with `syn`/`quote`, and errors with good spans |
| **05** | [Unsafe Rust](./05-unsafe-rust) | The five superpowers, raw pointers, `SAFETY` comments, `MaybeUninit`, and Miri |
| **06** | [FFI & C Interop](./06-ffi-and-c-interop) | `extern "C"`, `repr(C)`, `CString`/`CStr`, bindgen/cbindgen, callbacks, panics at the boundary |
| **07** | [Async Internals](./07-async-internals-pin-and-futures) | `Future::poll`, wakers, `async fn` state machines, `Pin`, a tiny executor, cancellation safety |
| **08** | [Memory Layout & repr](./08-memory-layout-and-repr) | Size, alignment, padding, `repr` options, niche optimisation, ZSTs and fat pointers |
| **09** | [Performance & Profiling](./09-performance-and-profiling) | Release profiles, criterion, flamegraphs, fewer allocations, bounds checks, SIMD, LTO/PGO |
| **10** | [Type-Driven Design](./10-type-driven-design) | Newtypes, typestate, compile-time builders, sealed traits, `TryFrom` at the boundaries |
| **11** | [Atomics & Memory Ordering](./11-atomics-and-memory-ordering) | Relaxed to SeqCst with litmus tests, fences, a spinlock, and loom |
| **12** | [no_std & Embedded Basics](./12-no-std-and-embedded-basics) | `core`/`alloc`/`std`, panic handlers, embedded-hal drivers, `no_std` on wasm32 |

---

## Suggested order

```mermaid
flowchart LR
    A["01 Traits"] --> B["02 Lifetimes"]
    B --> C["10 Type-driven design"]
    A --> D["03 macro_rules"] --> E["04 Proc macros"]
    B --> F["05 Unsafe"] --> G["06 FFI"]
    F --> H["08 Layout"] --> I["09 Performance"]
    F --> J["11 Atomics"] --> K["07 Async internals"]
    G --> L["12 no_std"]
```

- **API design track:** 01 → 02 → 10 → 03 → 04. Start here if you write libraries.
- **Systems track:** 05 → 08 → 06 → 12. Start here for FFI, embedded or Wasm work.
- **Concurrency and speed track:** 11 → 07 → 09. Start here if you write servers or real-time UIs.

Reading straight through 01 to 12 also works; each page ends with a link to the next.

---

## Related

- [Rust Basics](/languages/rust/basics/) — the foundations these pages assume
- [Tokio](/languages/rust/tokio/) — applied async, the practical side of page 07
- [wasm-bindgen](/languages/rust/wasm-bindgen/) — FFI with JavaScript instead of C
- [FlowLens chart](/projects/flowlens-chart/) — a real codebase using many of these techniques

---

Next: [Advanced Traits](./01-advanced-traits)
