---
title: "Rust Basics: Quick Reference"
date: 2026-12-02
description: "Core Rust fundamentals: immutability, String vs &str, ownership and borrowing, control flow, iterators, structs, enums, Result/Option, and cargo test."
tags: [rust, basics]
lang: rust
topic: basics
---

# Rust Basics: Quick Reference

Fast, practical Rust fundamentals — designed to keep ownership, borrowing, strings, `Result`/`Option`, and testing crystal clear when jumping back into Rust.

| # | Guide | Key Topics |
|---|---|---|
| **01** | [Variables, Types & Strings (`String` vs `&str`)](./01-variables-and-types) | `let` vs `let mut`, shadowing, `const`, scalar types, `String` vs `&str` |
| **02** | [Ownership, Borrowing & Slices](./02-ownership-and-borrowing) | Move semantics, `&T` vs `&mut T`, borrowing rules, slices |
| **03** | [Control Flow, Loops & Iterators](./03-control-flow-and-loops) | `if` expressions, `loop`/`while`/`for`, `match`, `if let`, `.iter().map().filter()` |
| **04** | [Functions, Structs & Enums](./04-functions-structs-and-enums) | Expression returns, `struct` + `impl`, `enum` with data, `Option<T>`, `Result<T, E>` |
| **05** | [Collections, `?` Error Handling & Testing](./05-collections-errors-and-testing) | `Vec<T>`, `HashMap`, `?` propagation, `#[test]` / `cargo test` |

---

## Detailed Guides (one topic per page)

The quick references above are summaries. These folders cover each topic in depth, in a suggested reading order:

1. **Program Structure** — [Hello World & main](./program-structure/01-hello-world-and-main) · [Printing & Formatting](./program-structure/02-printing-and-formatting) · [Comments & Doc Comments](./program-structure/03-comments-and-doc-comments) · [Reading Input & Command-Line Args](./program-structure/04-reading-input-and-command-line-args) · [Operators](./program-structure/05-operators)
2. **Variables & Types** — [Variables, Mutability & Shadowing](./variables-and-types/01-variables-mutability-and-shadowing) · [Scalar & Compound Types](./variables-and-types/02-scalar-and-compound-types) · [Strings & Slices](./variables-and-types/03-strings-and-slices)
3. **Strings** — [String Methods Cookbook](./strings/01-string-methods-cookbook) · [Building & Concatenating Strings](./strings/02-building-and-concatenating-strings) · [Parsing & Converting](./strings/03-parsing-and-converting)
4. **Control Flow & Functions** — [if, match & Loops](./control-flow-and-functions/01-if-match-and-loops) · [Functions & Closures](./control-flow-and-functions/02-functions-and-closures)
5. **Loops** — [loop](./loops/01-loop) · [while & while let](./loops/02-while-and-while-let) · [for & Ranges](./loops/03-for-and-ranges) · [break, continue & Labels](./loops/04-break-continue-and-labels) · [Loop Pitfalls](./loops/05-loop-pitfalls)
6. **Ownership & Borrowing** — [Ownership & Moves](./ownership-and-borrowing/01-ownership-and-moves) · [References & Borrowing](./ownership-and-borrowing/02-references-and-borrowing) · [Lifetimes](./ownership-and-borrowing/03-lifetimes)
7. **Structs & Enums** — [Structs & Methods](./structs-and-enums/01-structs-and-methods) · [Enums & Pattern Matching](./structs-and-enums/02-enums-and-pattern-matching) · [Option & Result](./structs-and-enums/03-option-and-result-types)
8. **Error Handling** — [Panic, Result & the ? Operator](./error-handling/01-panic-result-and-the-question-mark) · [Custom Errors with thiserror & anyhow](./error-handling/02-custom-errors-thiserror-anyhow)
9. **Traits & Generics** — [Traits](./traits-and-generics/01-traits) · [Generics & Trait Bounds](./traits-and-generics/02-generics-and-trait-bounds) · [Trait Objects & dyn](./traits-and-generics/03-trait-objects-and-dyn) · [Common std Traits](./traits-and-generics/04-common-std-traits)
10. **Collections & Iterators** — [Vec, HashMap & BTreeMap](./collections-and-iterators/01-vec-hashmap-and-btreemap) · [Iterators](./collections-and-iterators/02-iterators)
11. **Smart Pointers** — [Smart Pointers: Box, Rc, Arc & RefCell](./smart-pointers/01-box-rc-arc-and-refcell)
12. **Modules & Cargo** — [Modules, Crates & Visibility](./modules-and-cargo/01-modules-crates-and-visibility) · [Cargo: Dependencies, Features & Workspaces](./modules-and-cargo/02-cargo-dependencies-features-and-workspaces)
13. **Concurrency** — [Threads & Channels](./concurrency/01-threads-and-channels) · [Shared State: Mutex, RwLock & Atomics](./concurrency/02-shared-state-mutex-and-atomics)
14. **Testing** — [Unit Tests & Assertions](./testing/01-unit-tests-and-assertions) · [Integration & Doc Tests](./testing/02-integration-and-doc-tests) · [should_panic, ignore & Test Organization](./testing/03-should-panic-ignore-and-test-organization) · [Benchmarks, Coverage & Tools](./testing/04-benchmarks-coverage-and-tools)

**Putting it together:** [Rust Patterns from a Real Codebase](./01-patterns-from-a-real-codebase) · [Testing & Cross-Language Parity Fixtures](./02-testing-and-parity-fixtures)

**Next level:** [Rust Advanced](../advanced/)
