---
title: "Advanced Go"
date: 2026-12-02
description: "Advanced Go guides covering the runtime, memory and GC, performance, profiling, concurrency patterns, generics, iterators, reflection, unsafe, tooling, errors, and API design."
tags: [go, advanced, overview]
lang: go
topic: advanced
---

# Advanced Go

Deep dives for developers who are comfortable with [Go basics](../basics/) and want to understand **how Go works underneath** and **how to build large, fast, maintainable Go systems**. Every page has runnable examples with real output, targets Go 1.23/1.24, and marks newer features with their version.

---

## Guides

| # | Guide | Key Topics |
|---|---|---|
| **01** | [Runtime & Scheduler](./01-runtime-and-scheduler) | G/M/P model, work stealing, async preemption, `GOMAXPROCS` in containers, blocking syscalls, stack growth |
| **02** | [Memory Model & Garbage Collector](./02-memory-model-and-garbage-collector) | Happens-before, data races, concurrent tri-color GC, `GOGC`, `GOMEMLIMIT`, `MemStats`, `AddCleanup` |
| **03** | [Escape Analysis & Allocations](./03-escape-analysis-and-allocations) | Stack vs heap, `-gcflags=-m`, preallocation, `strings.Builder`, `sync.Pool`, zero-alloc tests |
| **04** | [Profiling: pprof & trace](./04-profiling-pprof-and-trace) | `net/http/pprof`, CPU/heap/block/mutex profiles, `go tool pprof`, execution tracer, PGO |
| **05** | [Concurrency Patterns](./05-concurrency-patterns) | Pipelines, fan-out/fan-in, worker pools, semaphores, `errgroup.SetLimit`, rate limiting, graceful shutdown |
| **06** | [Advanced Generics](./06-advanced-generics) | Type sets and `~`, constraint design, generic containers, method limits, GC-shape stenciling cost |
| **07** | [Iterators: range-over-func](./07-iterators-range-over-func) | `iter.Seq`/`Seq2`, writing iterators, `iter.Pull`, `slices`/`maps` helpers, early termination |
| **08** | [Reflection](./08-reflection) | `reflect.Type`/`Value`, struct tags, settability, cost, alternatives |
| **09** | [unsafe & cgo](./09-unsafe-and-cgo) | `unsafe.Pointer` rules, `unsafe.String`/`Slice`, struct layout, calling C, `CGO_ENABLED` |
| **10** | [Build Tooling: Tags, Embed & Generate](./10-build-tooling-tags-embed-and-generate) | `//go:build`, `-ldflags -X`, `//go:embed`, `go generate`, cross-compiling, `go.work`, `toolchain` |
| **11** | [Error Handling at Scale](./11-error-handling-at-scale) | Wrapping policy, sentinel vs typed errors, `errors.Join`, panics in libraries, `log/slog` |
| **12** | [Designing Packages & APIs](./12-designing-packages-and-apis) | Layout, `internal/`, accept interfaces/return structs, functional options, zero values, v2+ modules |

---

## Suggested reading order

The pages are self-contained, but they build on each other in three tracks:

1. **How Go runs** — [01 Runtime](./01-runtime-and-scheduler) → [02 Memory & GC](./02-memory-model-and-garbage-collector). Foundation for everything about performance and concurrency.
2. **Performance** — [03 Escape analysis](./03-escape-analysis-and-allocations) → [04 Profiling](./04-profiling-pprof-and-trace). Learn what costs, then how to measure it. Read 04 before optimizing anything.
3. **Writing concurrent code** — [05 Concurrency patterns](./05-concurrency-patterns) (relies on 01 and 02).
4. **Language power tools** — [06 Generics](./06-advanced-generics) → [07 Iterators](./07-iterators-range-over-func) → [08 Reflection](./08-reflection) → [09 unsafe & cgo](./09-unsafe-and-cgo). Ordered from "use freely" to "use rarely".
5. **Shipping and maintaining** — [10 Build tooling](./10-build-tooling-tags-embed-and-generate) → [11 Errors at scale](./11-error-handling-at-scale) → [12 Package & API design](./12-designing-packages-and-apis).

If you're short on time: **01, 04, 05, 11, 12** cover what most production Go services need.

---

## Prerequisites

- [Variables, types & zero values](../basics/01-variables-and-types)
- [Strings, slices & maps](../basics/02-strings-slices-and-maps)
- [Functions, structs & interfaces](../basics/04-functions-structs-and-interfaces)
- [Testing & benchmarks](../basics/05-testing-and-benchmarks)
- [Error handling](../basics/06-error-handling)

**Start:** [Runtime & Scheduler](./01-runtime-and-scheduler)
