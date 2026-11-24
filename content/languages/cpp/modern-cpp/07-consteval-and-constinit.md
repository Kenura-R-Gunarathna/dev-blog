---
title: "consteval and constinit"
date: 2026-11-24
description: "Enforce compile-time execution with consteval, eliminate static initialization bugs with constinit, and branch between compile-time and runtime paths."
tags: [cpp, modern-cpp, consteval, constinit, constexpr]
lang: cpp
topic: modern-cpp
---

# `consteval` and `constinit` <span class="std-badge">since C++20</span>

Specifiers that give you exact control over compile-time evaluation: `consteval` forces a function to run *only* at compile time, `constinit` guarantees compile-time initialization of mutable static variables, and `std::is_constant_evaluated()` lets dual-mode functions branch between compile-time and runtime paths.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>consteval <i>return-type</i> <i>func</i>(<i>params</i>) { ... }</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>constinit <i>type</i> <i>var</i> = <i>const-expr</i>;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>if (std::is_constant_evaluated()) { ... }</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>if consteval { ... }</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **(1) `consteval` (immediate function)** — every call *must* produce a compile-time constant; calling it with a runtime variable is a hard compiler error, and no code is emitted into the binary.
- **(2) `constinit`** — applies to variables with static or thread-local storage duration; guarantees constant initialization (preventing the Static Initialization Order Fiasco) while keeping the variable **mutable** at runtime.
- **(3) `std::is_constant_evaluated()`** — from `<type_traits>`; returns `true` inside a constant-evaluated call and `false` at runtime.
- **(4) `if consteval`** — C++23 shorthand for (3) that avoids the `if constexpr (std::is_constant_evaluated())` trap and allows calling `consteval` functions inside the true branch.

---

## Explanation

`constexpr` (since C++11) is intentionally permissive: a `constexpr` function *may* run at compile time, or silently fall back to runtime if given a non-constant argument. Similarly, `constexpr` variables are always `const`, so they couldn't protect mutable globals from dynamic startup initialization order bugs.

Quick rule of thumb:
- **`constexpr`** = *can* run at compile time (functions) / compile-time initialized **and `const`** (variables).
- **`consteval`** = *must* run at compile time (functions only — powers compile-time format-string checks in `std::format` and `fmt::format`).
- **`constinit`** = compile-time initialized **and mutable** (static / thread-local variables only).

---

## Examples

### 1. Enforcing compile-time execution with `consteval`

Before C++20, forcing a `constexpr` function to run strictly at compile time required wrapping it in a template struct. `consteval` enforces it directly.

<CppRun>

```cpp
#include <fmt/core.h>

// Old way (C++11–17): constexpr can silently fall back to runtime,
// so forcing compile-time evaluation required a template wrapper.
namespace old_way {
    constexpr int square(int n) {
        return n * n;
    }

    template <int Value>
    struct ForceCompileTime {
        static constexpr int value = Value;
    };
}

// C++20 way: consteval strictly enforces compile-time evaluation.
namespace cpp20_way {
    consteval int square(int n) {
        return n * n;
    }
}

int main() {
    constexpr int old_sq = old_way::ForceCompileTime<old_way::square(6)>::value;
    constexpr int new_sq = cpp20_way::square(6);

    fmt::print("old_way::square(6)   = {}\n", old_sq);
    fmt::print("cpp20_way::square(6) = {}\n", new_sq);

    int runtime_val = 6;
    // old_way::square(runtime_val);   // Compiles, silently runs at runtime
    // cpp20_way::square(runtime_val); // Compiler error! Not a constant expression
    fmt::print("runtime old_way      = {}\n", old_way::square(runtime_val));
}
```

</CppRun>

Output:

```text
old_way::square(6)   = 36
cpp20_way::square(6) = 36
runtime old_way      = 36
```

### 2. Safe static initialization with `constinit`

`constinit` initializes `global_counter` at compile time (zero startup code, zero cross-file initialization order bugs), yet still lets you mutate it in `main()`.

<CppRun>

```cpp
#include <fmt/core.h>

consteval int square(int n) {
    return n * n;
}

// Initialized at compile time to 25 (no runtime startup code),
// yet still mutable during program execution.
constinit static int global_counter = square(5);

int main() {
    fmt::print("initial global_counter  = {}\n", global_counter);

    global_counter += 10;
    fmt::print("modified global_counter = {}\n", global_counter);
}
```

</CppRun>

Output:

```text
initial global_counter  = 25
modified global_counter = 35
```

### 3. Dual-mode functions with `std::is_constant_evaluated()`

Use `std::is_constant_evaluated()` to run a pure compile-time algorithm during compilation and an iterative (or SIMD-accelerated) implementation at runtime.

<CppRun>

```cpp
#include <fmt/core.h>
#include <type_traits>

constexpr int smart_factorial(int n) {
    if (std::is_constant_evaluated()) {
        // Compile-time path: pure recursion
        return (n <= 1) ? 1 : n * smart_factorial(n - 1);
    } else {
        // Runtime path: iterative loop (could use SIMD or hardware intrinsics)
        int result = 1;
        for (int i = 2; i <= n; ++i) {
            result *= i;
        }
        return result;
    }
}

int main() {
    constexpr int compile_fact = smart_factorial(5); // takes compile-time branch

    int runtime_n = 5;
    int runtime_fact = smart_factorial(runtime_n);   // takes runtime branch

    fmt::print("compile-time factorial(5) = {}\n", compile_fact);
    fmt::print("runtime factorial(5)      = {}\n", runtime_fact);
}
```

</CppRun>

Output:

```text
compile-time factorial(5) = 120
runtime factorial(5)      = 120
```

---

## Notes & gotchas

- **Never write `if constexpr (std::is_constant_evaluated())`:** Inside `if constexpr`, the condition is *always* evaluated at compile time, so `std::is_constant_evaluated()` will unconditionally return `true`! Use plain `if (std::is_constant_evaluated())` (or `if consteval` in C++23).
- **`constinit` does NOT imply `const`:** Unlike `constexpr`, a `constinit` variable is mutable unless you also write `const` (and you cannot combine `constinit` with `constexpr`).
- **Static or thread-local only:** `constinit` cannot be applied to ordinary local stack variables — only `static`, global, or `thread_local` variables.
- **No address of `consteval` functions:** Because `consteval` functions do not exist at runtime, you cannot take a runtime function pointer to one.

---

## See also

- [Modern template metaprogramming](/languages/cpp/modern-cpp/10-template-metaprogramming) — replacing recursive template structs with `consteval` loops
- [Specialization and `if constexpr`](/languages/cpp/basics/templates/04-specialization-and-if-constexpr) — compile-time branching on types
- [`std::format`](/languages/cpp/modern-cpp/18-std-format) — real-world compile-time format-string validation powered by `consteval`

## Official reference

- [consteval specifier](https://en.cppreference.com/w/cpp/language/consteval)
- [constinit specifier](https://en.cppreference.com/w/cpp/language/constinit)
- [std::is_constant_evaluated](https://en.cppreference.com/w/cpp/types/is_constant_evaluated)
