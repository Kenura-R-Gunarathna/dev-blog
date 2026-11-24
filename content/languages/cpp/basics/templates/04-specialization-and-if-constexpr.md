---
title: "Specialization and if constexpr"
date: 2026-11-24
description: "Customizing template behavior for specific types with full and partial specialization, and writing cleaner compile-time branches with if constexpr."
tags: [cpp, basics, templates, specialization, if-constexpr]
lang: cpp
topic: fundamentals
---

# Specialization and `if constexpr`

When a generic template needs custom behavior for certain types (like formatting `bool` as `"yes"`/`"no"` or dereferencing pointers), C++ gives you two complementary tools: **template specialization** for customizing whole structs/classes, and **`if constexpr`** for clean compile-time branching inside functions.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;&gt;<br>struct <i>Name</i>&lt;<i>ConcreteType</i>&gt; { ... };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>&gt;<br>struct <i>Name</i>&lt;<i>T</i>*&gt; { ... };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>if constexpr (<i>compile_time_cond</i>) { ... } else { ... }</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **Full specialization** *(1)* — `template <>` provides a completely custom definition for one exact set of template arguments.
- **Partial specialization** *(2)* — leaves one or more parameters open to match a family of types (such as any pointer `T*`). Allowed on class and variable templates, not function templates.
- **`if constexpr`** *(3)* — evaluates `compile_time_cond` at compile time and **discards** untaken branches so they don't need to be valid for the current `T`.

---

## Explanation

1. **Primary template + specializations:** Always declare the general primary template first. When the compiler instantiates `Name<Arg>`, it picks the most specific matching specialization, falling back to the primary template if none matches.
2. **Compile-time branch discarding:** Unlike a regular `if`, `if constexpr` drops untaken branches before type-checking them for the current `T` — so `x * 2` in an integral branch won't break instantiation when `T` is `std::string`.
3. **Which tool to pick:**
   - Use **`if constexpr`** inside function templates to keep all logic readable in one place.
   - Use **class specialization** when different types need different member variables, member types, or type traits (like `TypeName<T>` or `std::hash<T>`).

---

## Examples

### 1. Full template specialization

`TypeName<T>` provides exact overrides for `int` and `bool`, and falls back to `"unknown"` for every other type.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string_view>

// Primary (general) template
template <typename T>
struct TypeName {
    static constexpr std::string_view value = "unknown";
};

// Full specializations
template <>
struct TypeName<int> {
    static constexpr std::string_view value = "int";
};

template <>
struct TypeName<bool> {
    static constexpr std::string_view value = "bool";
};

int main() {
    fmt::print("int    -> {}\n", TypeName<int>::value);
    fmt::print("bool   -> {}\n", TypeName<bool>::value);
    fmt::print("double -> {}\n", TypeName<double>::value);
}
```

</CppRun>

Output:

```text
int    -> int
bool   -> bool
double -> unknown
```

### 2. Partial template specialization

`Printer<T*>` matches every pointer type `T*` while keeping `T` generic.

<CppRun>

```cpp
#include <fmt/core.h>

// Primary template
template <typename T>
struct Printer {
    static void print(const T& x) {
        fmt::print("value: {}\n", x);
    }
};

// Partial specialization for any pointer type T*
template <typename T>
struct Printer<T*> {
    static void print(const T* ptr) {
        if (ptr) {
            fmt::print("pointer -> {}\n", *ptr);
        } else {
            fmt::print("pointer -> null\n");
        }
    }
};

int main() {
    int n = 42;
    int* p = &n;
    int* empty = nullptr;

    Printer<int>::print(n);
    Printer<int*>::print(p);
    Printer<int*>::print(empty);
}
```

</CppRun>

Output:

```text
value: 42
pointer -> 42
pointer -> null
```

### 3. Cleaner branching with `if constexpr`

Untaken branches are discarded at compile time, so `x * 2` compiles cleanly even when `describe` is called with `std::string`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <type_traits>

template <typename T>
void describe(const T& x) {
    if constexpr (std::is_same_v<T, bool>) {
        fmt::print("bool: {}\n", x ? "yes" : "no");
    } else if constexpr (std::is_integral_v<T>) {
        fmt::print("integer: {} (doubled = {})\n", x, x * 2);
    } else if constexpr (std::is_floating_point_v<T>) {
        fmt::print("float: {:.2f}\n", x);
    } else {
        fmt::print("other: {}\n", x);
    }
}

int main() {
    describe(true);
    describe(21);
    describe(3.14159);
    describe(std::string("hello"));
}
```

</CppRun>

Output:

```text
bool: yes
integer: 21 (doubled = 42)
float: 3.14
other: hello
```

---

## Notes & gotchas

- **No partial specialization for functions:** Function templates cannot be partially specialized — use overloading, `if constexpr`, or C++20 concepts instead.
- **`bool` counts as integral:** `std::is_integral_v<bool>` is `true`, so check `std::is_same_v<T, bool>` *before* `std::is_integral_v<T>`.
- **Watch out for `else` without `constexpr`:** Writing `if constexpr (...) { ... } else if (...)` makes the second check a *runtime* `if`. Keep `else if constexpr` on every compile-time branch.

---

## See also

- [Function templates](/languages/cpp/basics/templates/01-function-templates) — writing and deducing generic functions
- [Concepts](/languages/cpp/modern-cpp/01-concepts) — constraining templates cleanly in C++20
- [Template metaprogramming](/languages/cpp/modern-cpp/10-template-metaprogramming) — deeper compile-time type traits and computation

## Official reference

- [cppreference: Explicit (full) template specialization](https://en.cppreference.com/w/cpp/language/template_specialization)
- [cppreference: Partial template specialization](https://en.cppreference.com/w/cpp/language/partial_specialization)
- [cppreference: `if constexpr`](https://en.cppreference.com/w/cpp/language/if#Constexpr_if)
- [cppreference: Type traits (`<type_traits>`)](https://en.cppreference.com/w/cpp/header/type_traits)
