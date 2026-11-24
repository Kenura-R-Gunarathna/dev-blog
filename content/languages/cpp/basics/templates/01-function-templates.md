---
title: "Function templates"
date: 2026-11-24
description: "Writing your first generic function, letting the compiler deduce types, and working with multiple type parameters."
tags: [cpp, basics, templates, functions]
lang: cpp
topic: fundamentals
---

# Function templates

A **function template** lets you write a function's logic once using placeholder types (like `T`), and the compiler stamps out concrete, zero-overhead versions for each set of types you actually call it with.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>&gt;<br><i>ReturnType</i> <i>name</i>(<i>params...</i>) { ... }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>, typename <i>U</i>&gt;<br>auto <i>name</i>(const <i>T</i>&amp; <i>a</i>, const <i>U</i>&amp; <i>b</i>) { ... }</code>
    <span class="syntax-num">(2) <span class="std-badge">auto return since C++14</span></span>
  </div>
  <div class="syntax-row">
    <code><i>name</i>&lt;<i>ExplicitType</i>&gt;(<i>args...</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`template <typename T>`** *(1)* — introduces a type parameter `T` (`class T` is an equivalent synonym).
- **Multiple parameters + `auto` return** *(2)* — accepts arguments of different types and deduces the return type from the `return` statement.
- **Explicit template arguments** *(3)* — supplies `T` directly when deduction would be ambiguous or impossible (e.g., when `T` only appears in the return type).

---

## Explanation

1. **Instantiation on demand:** Calling `max_of(3, 7)` deduces `T = int` and generates an `int` version at compile time. Calling it with `double` or `std::string` generates separate versions — with no runtime type erasure or boxing.
2. **Template argument deduction:** The compiler matches each parameter's type against the argument you pass. If two parameters share the same `T`, both arguments must deduce to the exact same type (`max_of(3, 4.5)` won't compile unless you specify `max_of<double>(3, 4.5)`).
3. **Multiple type parameters:** When mixed types are intentional (like adding `int + double`), give each parameter its own template type (`T`, `U`) and use `auto` for the return type.

---

## Examples

### 1. Writing your first generic function

One definition of `max_of` works for `int`, `double`, and `std::string`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

template <typename T>
T max_of(const T& a, const T& b) {
    return (a > b) ? a : b;
}

int main() {
    fmt::print("int:    {}\n", max_of(3, 7));
    fmt::print("double: {}\n", max_of(2.5, 1.8));
    fmt::print("string: {}\n", max_of(std::string("apple"), std::string("pear")));
}
```

</CppRun>

Output:

```text
int:    7
double: 2.5
string: pear
```

### 2. Explicit template arguments

Specify `<Type>` when two arguments have different types or when `T` only appears in the return type.

<CppRun>

```cpp
#include <fmt/core.h>

template <typename T>
T max_of(const T& a, const T& b) {
    return (a > b) ? a : b;
}

template <typename T>
T zero() {
    return T{};
}

int main() {
    // Explicit type resolves the int vs double mismatch
    fmt::print("mixed: {}\n", max_of<double>(3, 4.5));

    // Return-type-only template parameter must be specified explicitly
    fmt::print("zero<int>()    = {}\n", zero<int>());
    fmt::print("zero<double>() = {}\n", zero<double>());
}
```

</CppRun>

Output:

```text
mixed: 4.5
zero<int>()    = 0
zero<double>() = 0
```

### 3. Multiple type parameters

Listing `typename T, typename U` lets a function accept distinct types and deduce the combined return type with `auto`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

template <typename T, typename U>
auto add(const T& a, const U& b) {
    return a + b;
}

template <typename K, typename V>
void print_entry(const K& key, const V& value) {
    fmt::print("{} -> {}\n", key, value);
}

int main() {
    fmt::print("3 + 4.5 = {}\n", add(3, 4.5));
    fmt::print("10 + 20 = {}\n", add(10, 20));

    print_entry("port", 8080);
    print_entry(404, std::string("Not Found"));
}
```

</CppRun>

Output:

```text
3 + 4.5 = 7.5
10 + 20 = 30
port -> 8080
404 -> Not Found
```

---

## Notes & gotchas

- **`typename` vs. `class`:** Inside `template <...>`, `typename T` and `class T` mean the exact same thing — `typename` is usually preferred because `T` can be a built-in type like `int`.
- **No implicit conversions during deduction:** Template argument deduction matches exact types first; `max_of(3, 4.5)` fails instead of converting `3` to `double`, unless you write `max_of<double>(3, 4.5)` or use two type parameters.
- **Definitions belong in headers:** Because the compiler instantiates templates at each call site, put function template definitions in header files (`.hpp`) rather than `.cpp` files.

---

## See also

- [Class templates](/languages/cpp/basics/templates/02-class-templates) — building generic structs and classes
- [Specialization and if constexpr](/languages/cpp/basics/templates/04-specialization-and-if-constexpr) — customizing behavior for specific types
- [Concepts](/languages/cpp/modern-cpp/01-concepts) — constraining template parameters in C++20

## Official reference

- [cppreference: Function template](https://en.cppreference.com/w/cpp/language/function_template)
- [cppreference: Template argument deduction](https://en.cppreference.com/w/cpp/language/template_argument_deduction)
- [cppreference: Templates](https://en.cppreference.com/w/cpp/language/templates)
