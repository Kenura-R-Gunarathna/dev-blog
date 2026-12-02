---
title: "Advanced Python"
date: 2026-12-02
description: "Advanced Python 3.12/3.13 guides: the data model, descriptors, metaclasses, typing, asyncio, concurrency, memory, performance, native extensions, generators, packaging, and design patterns."
tags: [python, advanced, overview]
lang: python
topic: advanced
---

# Advanced Python

These pages assume you're comfortable with the [Python basics](../basics/index) — variables and types, collections, control flow, functions, classes, exceptions, and testing — and want to understand **how Python works underneath** and how to write fast, well-typed, shippable code. Everything targets **Python 3.12 and 3.13**; newer or version-specific features carry a badge such as <span class="std-badge">since 3.13</span>.

Every page follows the same shape: syntax summary → explanation → numbered, runnable examples with their real output → pitfalls → see also.

---

## Suggested reading order

```mermaid
flowchart LR
    A["Object model 01-03"] --> B["Typing 04"]
    B --> C["Concurrency 05-06"]
    C --> D["Runtime and speed 07-09"]
    D --> E["Idioms and shipping 10-12"]
```

1. **Object model** (01–03) explains attribute lookup, which everything else builds on.
2. **Typing** (04) — the tools for writing reusable generic APIs.
3. **Concurrency** (05–06) — asyncio first, then threads, processes, and the GIL.
4. **Runtime & speed** (07–09) — memory, profiling, and native code, in the order you'd actually reach for them.
5. **Idioms & shipping** (10–12) — generators, packaging, and design patterns. These are fairly independent; read them in any order.

---

## Pages

### The object model

| # | Page | What you'll learn |
| --- | --- | --- |
| 01 | [Data model deep dive](./01-data-model-deep-dive) | Everything is an object, the attribute lookup order, `__getattr__` vs `__getattribute__`, `__slots__`, `__class_getitem__`, `__init_subclass__` |
| 02 | [Descriptors & properties](./02-descriptors-and-properties) | The descriptor protocol, data vs non-data descriptors, how `property` and methods work, `__set_name__`, a validated-field descriptor |
| 03 | [Metaclasses & class creation](./03-metaclasses-and-class-creation) | `type()`, each step of class creation, `__prepare__`, and when to use a metaclass vs a class decorator vs `__init_subclass__` |

### Types

| # | Page | What you'll learn |
| --- | --- | --- |
| 04 | [Advanced typing](./04-advanced-typing) | PEP 695 generics (3.12), `ParamSpec`, `TypeVarTuple`, `@overload`, `Protocol`, `TypeGuard` / `TypeIs` (3.13), `Self`, `Annotated`, variance, `NewType` |

### Concurrency

| # | Page | What you'll learn |
| --- | --- | --- |
| 05 | [asyncio deep dive](./05-asyncio-deep-dive) | Event loop, coroutines vs tasks, `gather` vs `TaskGroup`, cancellation, `asyncio.timeout`, async iterators, `to_thread`, structured concurrency |
| 06 | [Concurrency: GIL, threads & processes](./06-concurrency-gil-threads-processes) | What the GIL locks, threads for I/O, processes and `concurrent.futures`, shared memory, the free-threaded 3.13 build, how to choose |

### Runtime & performance

| # | Page | What you'll learn |
| --- | --- | --- |
| 07 | [Memory management & GC](./07-memory-management-and-gc) | Reference counting, the cyclic GC, `weakref`, `getsizeof` vs `tracemalloc`, `__slots__` savings, interning |
| 08 | [Performance & profiling](./08-performance-and-profiling) | `timeit`, `cProfile` + snakeviz, py-spy, line_profiler, algorithmic wins, caching, NumPy vectorisation |
| 09 | [C extensions: ctypes, cffi & PyO3](./09-c-extensions-ctypes-cffi-and-pyo3) | Calling C with ctypes and cffi, a Rust extension module with PyO3 + maturin, choosing an approach |

### Idioms & shipping

| # | Page | What you'll learn |
| --- | --- | --- |
| 10 | [Iterators, generators & itertools](./10-iterators-generators-and-itertools-advanced) | The iterator protocol, `yield from`, `send`/`throw`/`close`, lazy pipelines, itertools recipes, `@contextmanager` |
| 11 | [Packaging & publishing](./11-packaging-and-publishing) | `pyproject.toml`, build backends, `src/` layout, versioning, console scripts, entry points, wheels, `uv build` / `uv publish`, trusted publishing |
| 12 | [Pythonic design patterns](./12-design-patterns-pythonic) | Duck typing, EAFP, dependency injection with `Protocol`, decorator registries, context managers, value objects, `singledispatch` |

---

## Running the examples

Each example is a standalone script. Save it as `main.py` and run it with a specific interpreter via [uv](../index):

```bash
uv run --python 3.13 main.py
uv run --python 3.13 --with numpy main.py   # examples that need a third-party package
```

Outputs were captured on CPython 3.13 (macOS, arm64). Addresses, timings, and memory sizes vary by machine and version — the examples call this out where it matters.

---

## See also

- [Python basics](../basics/index) — the quick references these pages build on
- [Python toolchain setup](../index) — installing uv, Ruff, and Pyright
- [Rust](../../rust/index) — the language behind PyO3 extensions

---

Next: [Data model deep dive →](./01-data-model-deep-dive)
