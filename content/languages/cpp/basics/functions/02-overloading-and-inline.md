---
title: "Overloading and inline functions"
date: 2026-11-24
description: "Writing overloaded functions, understanding how C++ picks the best match, blocking unwanted conversions with = delete, and what inline actually means in headers."
tags: [cpp, basics, functions, overloading, inline]
lang: cpp
topic: fundamentals
---

# Overloading and `inline` functions

C++ lets multiple functions share the same name as long as their parameter lists differ, making APIs feel natural across types. Understanding how overload resolution ranks candidates, how `= delete` blocks unintended conversions, and what `inline` actually tells the linker prevents common compile and link errors.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>Ret</i> <i>name</i>( <i>ParamsA</i> ); &nbsp;/&nbsp; <i>Ret</i> <i>name</i>( <i>ParamsB</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>Ret</i> <i>name</i>( <i>UnwantedType</i> ) = delete; <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>inline <i>Ret</i> <i>name</i>( <i>Params</i> ) { <i>body</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Overloaded declarations** *(1)* — functions with the same name in the same scope distinguished by the **number or types** of their parameters (differing *only* in return type is invalid).
- **Deleted overload** *(2)* — still participates in overload resolution, but if selected as the best match, compilation stops with a clear error instead of silently converting arguments.
- **`inline` function definition** *(3)* — relaxes the One Definition Rule (ODR) so the same function definition can live in a header included by multiple `.cpp` files without duplicate-symbol linker errors.

---

## Explanation

1. **How overload resolution picks a winner:** At a call site, the compiler ranks viable overloads roughly in order:
   1. **Exact match** (including adding `const` or binding to `const T&`).
   2. **Numeric promotion** (lossless widening like `char` → `int`, `float` → `double`).
   3. **Standard conversion** (`int` → `double`, `int` → `long`, `double` → `int`).
   4. **User-defined conversion** (converting constructors or conversion operators).
   If two candidates tie for best rank, the call is **ambiguous** and fails to compile.
2. **Blocking implicit conversions with `= delete`:** Adding `bool is_even(double) = delete;` keeps callers from silently truncating `3.9` to `3`. You can even delete a catch-all template (`template <typename T> bool is_even(T) = delete;`) to accept *only* an exact `int`.
3. **What `inline` really means:** Modern compilers decide for themselves whether to inline function bodies for performance. In C++, `inline` is primarily a **linker directive** telling the linker: *"this identical definition may appear in multiple translation units — keep one and discard the duplicates."*

---

## Examples

### 1. Function overloading

One function name handles `int`, `double`, and `std::string_view` cleanly based on argument type.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string_view>

void log_value(int v) {
    fmt::print("int:    {}\n", v);
}

void log_value(double v) {
    fmt::print("double: {:.2f}\n", v);
}

void log_value(std::string_view v) {
    fmt::print("text:   \"{}\"\n", v);
}

int main() {
    log_value(42);
    log_value(3.14159);
    log_value("hello");
}
```

</CppRun>

Output:

```text
int:    42
double: 3.14
text:   "hello"
```

### 2. How C++ picks an overload

Exact matches win first, followed by lossless promotions (`char` → `int`, `float` → `double`).

<CppRun>

```cpp
#include <fmt/core.h>

void inspect(int x) {
    fmt::print("picked inspect(int):    {}\n", x);
}

void inspect(double x) {
    fmt::print("picked inspect(double): {}\n", x);
}

int main() {
    inspect(7);       // exact match -> int
    inspect('A');     // char promotes to int (65) -> int
    inspect(2.5f);    // float promotes to double -> double
    inspect(2.5);     // exact match -> double
}
```

</CppRun>

Output:

```text
picked inspect(int):    7
picked inspect(int):    65
picked inspect(double): 2.5
picked inspect(double): 2.5
```

### 3. Blocking unwanted conversions with `= delete`

Deleting specific overloads stops silent conversions from `double` or `bool` into `int`.

<CppRun>

```cpp
#include <fmt/core.h>

bool is_even(int n) {
    return n % 2 == 0;
}

// Block silent conversions from other types
bool is_even(double) = delete;
bool is_even(bool)   = delete;

int main() {
    fmt::print("is_even(4) = {}\n", is_even(4));
    fmt::print("is_even(7) = {}\n", is_even(7));

    // These would fail to compile with "use of deleted function":
    // is_even(3.9);
    // is_even(true);
}
```

</CppRun>

Output:

```text
is_even(4) = true
is_even(7) = false
```

### 4. Header-safe `inline` and `constexpr` functions

`inline` allows defining small utility functions directly in headers; `constexpr` functions are implicitly `inline`.

<CppRun>

```cpp
#include <fmt/core.h>

// Safe to put in a shared header (e.g. math_utils.hpp) included by many .cpp files
inline int clamp_value(int value, int lo, int hi) {
    if (value < lo) return lo;
    if (value > hi) return hi;
    return value;
}

// constexpr functions are implicitly inline too
constexpr int square(int x) {
    return x * x;
}

int main() {
    fmt::print("clamp_value(150, 0, 100) = {}\n", clamp_value(150, 0, 100));
    fmt::print("square(9)                = {}\n", square(9));
}
```

</CppRun>

Output:

```text
clamp_value(150, 0, 100) = 100
square(9)                = 81
```

---

## Notes & gotchas

- **Classic ambiguity traps:** Overloading `f(long)` and `f(double)` makes `f(42)` ambiguous (both `int` → `long` and `int` → `double` are standard conversions of equal rank). Similarly, combining `f(int)` with `f(int, int = 0)` makes `f(1)` ambiguous.
- **Return type is not part of overload resolution:** Two functions that differ *only* in their return type cannot coexist in the same scope.
- **Implicitly `inline` functions:** `constexpr` functions, function templates, and member functions defined directly inside a `class` or `struct` body are automatically `inline` — no need to repeat the keyword.

---

## See also

- [Parameters and return values](/languages/cpp/basics/functions/01-parameters-and-return-values) — passing modes, default arguments, and return structs
- [Function templates](/languages/cpp/basics/templates/01-function-templates) — when one generic function beats writing many overloads
- [Casts and conversions](/languages/cpp/basics/data-types/05-casts-and-conversions) — implicit conversion rules behind overload ranking

## Official reference

- [Overload resolution](https://en.cppreference.com/w/cpp/language/overload_resolution)
- [Deleted functions](https://en.cppreference.com/w/cpp/language/function#Deleted_functions)
- [inline specifier](https://en.cppreference.com/w/cpp/language/inline)
- [Definitions and ODR](https://en.cppreference.com/w/cpp/language/definition)
