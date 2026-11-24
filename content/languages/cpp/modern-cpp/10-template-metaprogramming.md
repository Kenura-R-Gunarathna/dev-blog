---
title: "Modern template metaprogramming"
date: 2026-11-24
description: "See how C++20 replaces recursive template structs and cryptic SFINAE enable_if hacks with consteval, concepts, and if constexpr."
tags: [cpp, modern-cpp, templates, metaprogramming, concepts]
lang: cpp
topic: modern-cpp
---

# Modern template metaprogramming <span class="std-badge">since C++20</span>

Writing compile-time computations and type-based dispatch using readable, procedural C++ (`consteval`, concepts, and `if constexpr`) instead of recursive template structs and SFINAE `std::enable_if` boilerplate.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>consteval <i>T</i> <i>compute</i>(<i>params</i>) { <i>normal loops</i> }</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>R</i> <i>func</i>(<i>Concept</i> auto <i>val</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>if constexpr (<i>compile-time-bool</i>) { ... }</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **(1) `consteval` functions** — compute values strictly at compile time using ordinary variables and loops, replacing recursive `struct` templates.
- **(2) Constrained `auto` / concepts** — dispatch overloads by type properties directly in the signature, replacing `std::enable_if` SFINAE.
- **(3) `if constexpr`** — branch on compile-time type traits or concepts inside a single function; untaken branches are discarded without being instantiated.

---

## Explanation

**Metaprogramming** runs inside the compiler during compilation — computing constants, inspecting types, and emitting specialized machine code with zero runtime cost.

For decades, C++ template metaprogramming meant writing recursive template structs, base-case specializations, and tangles of `std::enable_if` angle brackets. Modern C++ replaces each classic idiom with a direct, readable counterpart:

| Task | Old way (C++98–14) | Modern C++20 way |
|---|---|---|
| Compile-time math | Recursive template structs (`struct Fact<N>`) | Normal `for` loop with `consteval` |
| Constrain types | SFINAE (`std::enable_if`) | Concepts (`std::integral auto`) |
| Branch on types | Template specialization hacks | `if constexpr` + concepts |

---

## Examples

### 1. Compile-time math: template recursion vs `consteval`

Computing $6! = 720$ at compile time used to require a recursive template `struct` plus a `template <>` base case; `consteval` lets you write an ordinary `for` loop.

<CppRun>

```cpp
#include <fmt/core.h>

// Old way (C++98–14): recursive template struct + base-case specialization
namespace old_way {
    template <int N>
    struct Factorial {
        static constexpr int value = N * Factorial<N - 1>::value;
    };

    template <>
    struct Factorial<0> {
        static constexpr int value = 1;
    };
}

// C++20 way: a normal loop in a consteval function
namespace cpp20_way {
    consteval int factorial(int n) {
        int result = 1;
        for (int i = 2; i <= n; ++i) {
            result *= i;
        }
        return result;
    }
}

int main() {
    constexpr int old_fact = old_way::Factorial<6>::value;
    constexpr int new_fact = cpp20_way::factorial(6);
    static_assert(old_fact == new_fact);

    fmt::print("old_way::Factorial<6>::value = {}\n", old_fact);
    fmt::print("cpp20_way::factorial(6)      = {}\n", new_fact);
}
```

</CppRun>

Output:

```text
old_way::Factorial<6>::value = 720
cpp20_way::factorial(6)      = 720
```

### 2. Type dispatch: SFINAE `std::enable_if` vs concepts

Dispatching between integers and floating-point numbers with C++20 concepts removes the `std::enable_if` clutter and produces clear error messages on invalid types.

<CppRun>

```cpp
#include <concepts>
#include <fmt/core.h>
#include <string>
#include <type_traits>

// Old way: SFINAE with std::enable_if
namespace old_way {
    template <typename T, typename std::enable_if<std::is_integral<T>::value, int>::type = 0>
    std::string format_value(T val) {
        return "Integer: " + std::to_string(val);
    }

    template <typename T, typename std::enable_if<std::is_floating_point<T>::value, int>::type = 0>
    std::string format_value(T val) {
        return "Float: " + std::to_string(val);
    }
}

// C++20 way: clean concepts directly in function signatures
namespace cpp20_way {
    std::string format_value(std::integral auto val) {
        return "Integer: " + std::to_string(val);
    }

    std::string format_value(std::floating_point auto val) {
        return "Float: " + std::to_string(val);
    }
}

int main() {
    fmt::print("old (int):   {}\n", old_way::format_value(42));
    fmt::print("new (int):   {}\n", cpp20_way::format_value(42));
    fmt::print("old (float): {}\n", old_way::format_value(3.14));
    fmt::print("new (float): {}\n", cpp20_way::format_value(3.14));
}
```

</CppRun>

Output:

```text
old (int):   Integer: 42
new (int):   Integer: 42
old (float): Float: 3.140000
new (float): Float: 3.140000
```

### 3. Branching on types inside one function with `if constexpr`

Pair `if constexpr` with concepts to handle multiple types inside a single function — the compiler discards untaken branches at compile time.

<CppRun>

```cpp
#include <concepts>
#include <fmt/format.h>
#include <string>
#include <string_view>

template <typename T>
std::string describe(const T& val) {
    if constexpr (std::integral<T>) {
        return fmt::format("integer ({})", val);
    } else if constexpr (std::floating_point<T>) {
        return fmt::format("float ({:.2f})", val);
    } else {
        return fmt::format("other ({})", val);
    }
}

int main() {
    fmt::print("{}\n", describe(42));
    fmt::print("{}\n", describe(3.14159));
    fmt::print("{}\n", describe(std::string_view{"hello"}));
}
```

</CppRun>

Output:

```text
integer (42)
float (3.14)
other (hello)
```

---

## Notes & gotchas

- **Faster compile times:** Replacing deep recursive template instantiations (`Factorial<N>`) with `consteval` loops avoids generating hundreds of distinct class types in the compiler's symbol table.
- **`if constexpr` vs. separate overloads:** Prefer `if constexpr` inside one function when all types share the same interface; prefer concept-constrained overloads when external callers should be able to add new overloads or rely on subsumption.
- **`static_assert(false)` in `else` branches** <span class="std-badge">changed in C++23</span>: Before C++23, putting `static_assert(false)` in an `else` branch of `if constexpr` failed to compile even when untaken; C++23 fixed this so it only triggers if that branch is instantiated.

---

## See also

- [Concepts and constraints](/languages/cpp/modern-cpp/01-concepts) — writing custom concepts and `requires` expressions
- [`consteval` and `constinit`](/languages/cpp/modern-cpp/07-consteval-and-constinit) — enforcing compile-time execution and safe static initialization
- [Specialization and `if constexpr`](/languages/cpp/basics/templates/04-specialization-and-if-constexpr) — deep dive on `if constexpr` and template specialization

## Official reference

- [Constraints and concepts (C++20)](https://en.cppreference.com/w/cpp/language/constraints)
- [if constexpr](https://en.cppreference.com/w/cpp/language/if#Constexpr_if)
- [consteval specifier](https://en.cppreference.com/w/cpp/language/consteval)
- [std::enable_if](https://en.cppreference.com/w/cpp/types/enable_if)
