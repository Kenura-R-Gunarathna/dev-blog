---
title: "Go Basics: Quick Reference"
date: 2026-12-02
description: "Core Go fundamentals: variables, zero values, strings, slices, maps, control flow, loops, functions, structs, interfaces, testing, and error handling."
tags: [go, basics]
lang: go
topic: basics
---

# Go Basics: Quick Reference

Concise, practical reference for everyday Go — syntax, idioms, and the small gotchas you hit when switching from C++, Python, or Rust.

| # | Guide | Key Topics |
|---|---|---|
| **01** | [Variables, Types & Zero Values](./01-variables-and-types) | `var` vs `:=`, zero values, `const`/`iota`, numeric types, pointers |
| **02** | [Strings, Slices & Maps](./02-strings-slices-and-maps) | UTF-8 `rune` vs `byte`, `strings` package, `make`/`append`/capacity, maps |
| **03** | [Control Flow & Loops](./03-control-flow-and-loops) | `if` init statements, `switch`, `for` / `range` / `range n` |
| **04** | [Functions, Structs & Interfaces](./04-functions-structs-and-interfaces) | Multi-return, `defer`, value vs pointer receivers, implicit interfaces |
| **05** | [Testing & Benchmarks](./05-testing-and-benchmarks) | `testing.T`, table-driven `t.Run`, `go test -race`, `testing.B` |
| **06** | [Error Handling](./06-error-handling) | `fmt.Errorf("%w")`, `errors.Is`, `errors.As`, sentinel & custom errors |

---

## Detailed Guides (one topic per page)

The quick references above are summaries. These folders cover each topic in depth, in a suggested reading order:

1. **Program Structure** — [Hello world, packages & main](./program-structure/01-hello-world-packages-and-main) · [Printing & formatting](./program-structure/02-printing-and-formatting) · [Comments & godoc](./program-structure/03-comments-and-godoc) · [Input, flags & environment](./program-structure/04-input-flags-and-env) · [Operators](./program-structure/05-operators)
2. **Variables & Types** — [Variables & zero values](./variables-and-types/01-variables-and-zero-values) · [Constants & iota](./variables-and-types/02-constants-and-iota) · [Numbers & conversions](./variables-and-types/03-numbers-and-conversions) · [Pointers](./variables-and-types/04-pointers)
3. **Strings** — [Strings, bytes & runes](./strings/01-strings-bytes-and-runes) · [The strings package cookbook](./strings/02-strings-package-cookbook) · [Building strings & strconv](./strings/03-building-strings-and-strconv)
4. **Loops** — [The three forms of for](./loops/01-the-three-forms-of-for) · [range](./loops/02-range) · [break, continue, labels & goto](./loops/03-break-continue-labels-and-goto) · [Loop pitfalls](./loops/04-loop-pitfalls)
5. **Functions** — [Functions and multiple returns](./functions/01-functions-and-multiple-returns) · [Variadic and first-class functions](./functions/02-variadic-and-first-class-functions) · [Closures](./functions/03-closures) · [defer, panic and recover](./functions/04-defer-panic-and-recover) · [Methods and receivers](./functions/05-methods-and-receivers)
6. **Collections** — [Arrays and slices](./collections/01-arrays-and-slices) · [Slice internals: append and copy](./collections/02-slice-internals-append-and-copy) · [Maps](./collections/03-maps) · [The slices and maps packages](./collections/04-slices-and-maps-packages)
7. **Types** — [Structs and embedding](./types/01-structs-and-embedding) · [Interfaces](./types/02-interfaces) · [Generics](./types/03-generics)
8. **Testing** — [go test basics](./testing/01-go-test-basics) · [Table-driven tests and subtests](./testing/02-table-driven-tests-and-subtests) · [Helpers, testdata and golden files](./testing/03-helpers-testdata-and-golden-files) · [Mocks, fakes and httptest](./testing/04-mocks-fakes-and-httptest) · [Benchmarks, fuzzing and coverage](./testing/05-benchmarks-fuzzing-and-coverage)
9. **Concurrency** — [Goroutines and WaitGroups](./concurrency/01-goroutines-and-waitgroups) · [Channels and select](./concurrency/02-channels-and-select) · [Mutexes and sync](./concurrency/03-mutexes-and-sync) · [Context and cancellation](./concurrency/04-context-and-cancellation)

**Next level:** [Go Advanced](../advanced/)
