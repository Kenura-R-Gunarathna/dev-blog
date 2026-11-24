---
title: "Modern C++ (C++20 to C++23)"
date: 2026-11-24
description: "A side-by-side guide to modern C++ features — comparing classic C++ idioms with their cleaner C++20 and C++23 replacements, plus the historical lineage behind each feature."
tags: [cpp, modern-cpp]
lang: cpp
topic: modern-cpp
---

# Modern C++ (C++20 to C++23)

Modern C++ has evolved dramatically since C++98 and C++11. Features that once required dense template tricks, heaps of boilerplate, or third-party libraries are now first-class parts of the language and standard library.

This series walks through **27 core modern C++ topics** side by side with the older C++ (and C) idioms they replace. Every post focuses on the practical difference — what was painful before, how modern C++ simplifies it, and small runnable examples you can test right in the page.

---

## Origins & Historical Lineage

The ISO C++ committee's golden rule is **"standardize existing, battle-tested practice."** Almost every feature in modern C++ grew out of real-world libraries, other programming languages, or years of production experience:

| # | Feature | Origin / Predecessor Library | Original Pioneer / Influence |
|---|---|---|---|
| **01** | [**Concepts** (`requires`)](./01-concepts) | **Boost.ConceptCheck (2001)** | Bjarne Stroustrup, Haskell Typeclasses, Rust Traits |
| **02** | [**Spaceship Operator** (`<=>`)](./02-spaceship-operator) | **Boost.Operators** | Perl (`<=>`), Ruby, Herb Sutter proposal |
| **03** | [**Ranges & Views** (`std::views`)](./03-ranges-and-views) | **`range-v3` library** | Eric Niebler, D Language (Andrei Alexandrescu), Unix pipes |
| **04** | [**`std::span`**](./04-span) | **Microsoft GSL (`gsl::span`)** | Bjarne Stroustrup, `llvm::ArrayRef`, Google `base::span` |
| **05** | [**Designated Initializers**](./05-designated-initializers) | **C Language (C99 standard)** | Adapted 21 years later with strict C++ declaration order |
| **06** | [**Container `.contains()`**](./06-container-contains) | Python (`in`), Java (`contains`) | Replacing verbose `map.find() != map.end()` idiom |
| **07** | [**`consteval` & `constinit`**](./07-consteval-and-constinit) | Evolution of C++11 `constexpr` | Compile-time metaprogramming safety & zero-cost initialization |
| **08** | [**Coroutines** (`co_yield`)](./08-coroutines) | **Microsoft VC++ & `cppcoro`** | Gor Nishanov (Microsoft), Lewis Baker, C# async/await |
| **09** | [**`std::jthread` & Stop Tokens**](./09-jthread-and-stop-tokens) | **`jthread` proposal / Boost.Thread** | Nicolai Josuttis (fixing C++11 `std::thread` crashes) |
| **10** | [**Template Metaprogramming**](./10-template-metaprogramming) | **Boost.MPL** & Erwin Unruh (1994) | Evolution from template recursion hacks to clean `consteval` |
| **11** | [**Range-Based `for`**](./11-range-based-for) | D / Java / C# `foreach` | C++11 feature enhanced in C++20 with scoped init-statements |
| **12** | [**Smart Pointers & RAII**](./12-smart-pointers-and-raii) | C++98 `std::auto_ptr` failure | Bjarne Stroustrup (RAII), C++11 `std::unique_ptr` |
| **13** | [**References vs Pointers**](./13-references-vs-pointers) | Early C++ (1983) | Bjarne Stroustrup (to enable operator overloading without raw pointers) |
| **14** | [**`std::string` & `std::string_view`**](./14-string-and-string-view) | **`boost::string_ref` & `{fmt}`** | Victor Zverovich, Google `absl::string_view` |
| **15** | [**Lambdas & Closures**](./15-lambdas-and-closures) | **Boost.Lambda** | Lisp/Scheme closures, C++11 lambda standardization |
| **16** | [**Database Engine Ownership Pattern**](./16-db-engine-ownership) | **DuckDB, SQLite C++, ClickHouse** | Production database RAII and query ownership transfers |
| **17** | [**Move Semantics & `std::move`**](./17-move-semantics) | **Howard Hinnant, C++11** | Fixing C++98 expensive copies; influenced Rust move-by-default |
| **18** | [**`std::format`**](./18-std-format) | **`{fmt}` library (fmtlib)** | Victor Zverovich, type-safe fast formatting vs `printf` |
| **19** | [**`std::source_location`**](./19-source-location) | **Python `inspect` / C# `[CallerLine]`** | Eliminating 40-year-old preprocessor logging macros |
| **20** | [**Bit Operations (`<bit>`)**](./20-bit-operations) | **GCC/Clang builtins (`__builtin_popcount`), `memcpy`** | Safe fast type punning (`std::bit_cast`), rotation, endianness |
| **21** | [**Concurrency Sync (`<latch>`, `<barrier>`, `<semaphore>`)**](./21-concurrency-sync) | **Boost.Thread, Java (`CountDownLatch`, `CyclicBarrier`), Go (`sync.WaitGroup`)** | Native hardware rendezvous, multi-phase steps, non-ownership resource limiting |
| **22** | [**`std::expected<T, E>`**](./22-std-expected) | **Rust `Result<T, E>`, Haskell `Either`, `tl::expected`** | Andrei Alexandrescu, Sy Brand; monadic error handling without exceptions |
| **23** | [**`<print>` (`std::println`)**](./23-std-print) | **`{fmt}` library (`fmt::print`)** | Victor Zverovich; type-safe direct OS buffer output bypassing `std::cout` overhead |
| **24** | [**Deducing `this`**](./24-deducing-this) | **Python `self`, Rust `&self`, P0847** | Gašper Ažman, Sy Brand, Ben Deane, Barry Revzin; overload deduplication & recursive lambdas |
| **25** | [**`std::mdspan` & `matrix[i, j]`**](./25-mdspan) | **Fortran arrays (1957), Kokkos (`Kokkos::View`), NumPy** | Christian Trott, Carter Edwards, Bryce Adelstein Lelbach; cache-friendly multidimensional views |
| **26** | [**Monadic `std::optional`**](./26-monadic-optional) | **Haskell `Maybe`, Rust `Option<T>`, Swift optional chaining** | Fernando Cacciola, Sy Brand; eliminating nested `if (opt)` pyramids of doom |
| **27** | [**Flat Containers (`std::flat_map`, `std::flat_set`)**](./27-flat-containers) | **`boost::container::flat_map` (2008), EASTL `vector_map`** | Alexander Stepanov (STL), P0429; cache-friendly SoA sorted contiguous vectors |
| **28** | [**Modules (`export module`, `import`)**](./28-modules) | **Clang Modules, Java / Rust / Python modules** | Gabriel Dos Reis, Richard Smith, Nathan Sidwell; replacing `#include` copy-paste |

---

## How to read this series

Each article stands on its own, so you can jump straight to whichever feature you are curious about — or read from [01. Concepts](./01-concepts) straight through to [28. Modules](./28-modules) to see how C++20 and C++23 fit together.
