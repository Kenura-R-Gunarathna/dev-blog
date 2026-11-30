---
title: "Declarations, initialization, and scope"
date: 2026-11-24
description: "Comparing copy, direct, and brace initialization, understanding const vs constexpr, navigating block scope and shadowing, and organizing code with namespaces."
tags: [cpp, basics, initialization, scope, namespaces]
lang: cpp
topic: fundamentals
---

# Declarations, initialization, and scope

Every variable in C++ has an initialization form (`=`, `()`, or `{}`), a mutability/compile-time qualifier (`const` or `constexpr`), and a lexical **scope** that controls its visibility and lifetime. Understanding these rules — along with namespaces for grouping names — prevents uninitialized reads, silent truncation, and name collisions.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>T</i> <i>a</i> = <i>val</i>; &nbsp;/&nbsp; <i>T</i> <i>b</i>(<i>val</i>); &nbsp;/&nbsp; <i>T</i> <i>c</i>{<i>val</i>};</code>
    <span class="std-badge">{} since C++11</span>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>const <i>T</i> <i>x</i> = <i>runtime_expr</i>; &nbsp;/&nbsp; constexpr <i>T</i> <i>y</i> = <i>const_expr</i>;</code>
    <span class="std-badge">constexpr since C++11</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>namespace <i>outer</i>::<i>inner</i> { <i>declarations</i> }</code>
    <span class="std-badge">nested since C++17</span>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Copy, direct, and brace initialization** *(1)* — `T b(arg1, arg2);` calls a constructor directly (it declares a **variable** `b`, not a function call); `{}` value-initializes built-ins to `0` when empty (`int zero{};`) and rejects narrowing conversions at compile time.
- **`const` vs. `constexpr`** *(2)* — `const` forbids modification after initialization (runtime or compile-time); `constexpr` requires the value to be known at compile time so it can be used in `std::array` sizes and `static_assert`.
- **`namespace outer::inner`** *(3)* — groups related declarations under a qualified prefix (`outer::inner::name`), shortening access via namespace aliases (`namespace ui = app::ui;`) or targeted `using` declarations.

---

## Explanation

1. **Prefer `{}` initialization:** Copy initialization (`int truncated = 3.9;`) silently truncates, whereas brace initialization (`int bad{3.9};`) fails to compile and catches lossy conversions immediately.
2. **Choose `constexpr` when compile-time is possible:** A `constexpr` function works in *both* worlds — at compile time when given constant arguments, and at runtime when given runtime inputs.
3. **Block scope and shadowing:** Local variables live until the closing `}` of their block. Declaring the same name in an inner block **shadows** the outer variable until the inner block ends.
4. **Namespaces prevent collisions:** Qualify names with `::` or use scoped aliases/`using` declarations inside functions instead of polluting global scope.

---

## Examples

### 1. Copy, direct, and brace initialization

Compare `=`, `()`, and `{}`, and see how `{}` zero-initializes and blocks narrowing conversions.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int a = 10;   // copy initialization
    int b(20);    // direct initialization
    int c{30};    // brace initialization
    int zero{};   // value-initialized to 0

    // Copy initialization silently truncates 3.9 -> 3
    int truncated = 3.9;

    // Brace initialization rejects narrowing at compile time:
    // int bad{3.9};      // error: narrowing conversion from double to int
    // char big{1000};    // error: constant 1000 does not fit in char

    fmt::print("a = {}, b = {}, c = {}, zero = {}\n", a, b, c, zero);
    fmt::print("truncated = {}\n", truncated);
}
```

</CppRun>

Output:

```text
a = 10, b = 20, c = 30, zero = 0
truncated = 3
```

### 2. `const` vs. `constexpr`

Use `constexpr` for compile-time constants (`static_assert`, `std::array` size) and `const` for immutable runtime values.

<CppRun>

```cpp
#include <array>
#include <fmt/core.h>

constexpr int square(int x) {
    return x * x;
}

int read_runtime_value() {
    return 7;
}

int main() {
    // Known at compile time — usable in static_assert and array sizes
    constexpr int side = 4;
    constexpr int area = square(side);
    static_assert(area == 16);
    std::array<int, area> grid{};

    // Decided at runtime — cannot be modified after initialization
    const int input = read_runtime_value();
    const int runtime_area = square(input);

    fmt::print("compile-time area = {}, grid size = {}\n", area, grid.size());
    fmt::print("runtime input = {}, runtime_area = {}\n", input, runtime_area);
}
```

</CppRun>

Output:

```text
compile-time area = 16, grid size = 16
runtime input = 7, runtime_area = 49
```

### 3. Block scope and shadowing

An inner `count` hides the outer `count` only until the inner block ends, leaving the outer variable unchanged.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int count = 10;
    fmt::print("before block: count = {}\n", count);

    {
        int count = 99; // shadows the outer `count`
        fmt::print("inside block: count = {}\n", count);
    } // inner `count` is destroyed here

    fmt::print("after block:  count = {}\n", count);
}
```

</CppRun>

Output:

```text
before block: count = 10
inside block: count = 99
after block:  count = 10
```

### 4. Organizing names with namespaces

Use nested namespaces, namespace aliases, and function-scoped `using` declarations to keep identical names (`clamp`) unambiguous.

<CppRun>

```cpp
#include <fmt/core.h>

namespace app::math {
    int clamp(int value, int lo, int hi) {
        if (value < lo) return lo;
        if (value > hi) return hi;
        return value;
    }
}

namespace app::ui {
    int clamp(int value) {
        return app::math::clamp(value, 0, 100);
    }
}

int main() {
    // Full qualification
    fmt::print("math::clamp(150, 0, 50) = {}\n", app::math::clamp(150, 0, 50));

    // Namespace alias
    namespace ui = app::ui;
    fmt::print("ui::clamp(150) = {}\n", ui::clamp(150));

    // Targeted using declaration (scoped to this function)
    using app::math::clamp;
    fmt::print("clamp(-5, 0, 10) = {}\n", clamp(-5, 0, 10));
}
```

</CppRun>

Output:

```text
math::clamp(150, 0, 50) = 50
ui::clamp(150) = 100
clamp(-5, 0, 10) = 0
```

---

## Notes & gotchas

- **Direct initialization `Type name(arg1, arg2);` is NOT a function call:** Even though it uses parentheses, whenever a **type name** comes first (e.g., `std::string stars(5, '*');` or `std::unique_ptr<T, D> state(ptr, deleter);`), C++ is creating a variable named `stars` / `state` and passing those arguments to its constructor.
- **Watch out for the "Most Vexing Parse":** Writing `MyClass x();` with empty parentheses declares a **function** named `x` returning `MyClass`, not a variable! Use `MyClass x;` or `MyClass x{};` for default construction.
- **Avoid `using namespace std;` in headers:** A file-scope `using namespace` leaks into every translation unit that includes the header and can cause subtle overload ambiguities. Prefer `std::` qualification or function-scoped `using` declarations.
- **Avoid shadowing with `-Wshadow`:** Accidentally redeclaring a variable name in an inner block makes it easy to think you updated the outer variable when you didn't.
- **Watch out for `std::vector` with `{}` vs `()`:** `std::vector<int>(5, 1)` creates five `1`s, while `std::vector<int>{5, 1}` creates two elements (`5` and `1`) because `{}` prefers `std::initializer_list` constructors.

---

## See also

- [if, switch, and the ternary operator](/languages/cpp/basics/control-flow/01-if-and-switch) — scoping variables inside C++17 `if`/`switch` init-statements
- [auto and type aliases](/languages/cpp/basics/data-types/03-auto-and-type-aliases) — deducing types cleanly with `auto` and `using`
- [Member initializer lists](/languages/cpp/basics/classes/09-member-initializer-lists) — initializing class members before the constructor body

## Official reference

- [cppreference: Initialization](https://en.cppreference.com/w/cpp/language/initialization)
- [cppreference: List-initialization (`{}`)](https://en.cppreference.com/w/cpp/language/list_initialization)
- [cppreference: cv (`const` and `volatile`) type qualifiers](https://en.cppreference.com/w/cpp/language/cv)
- [cppreference: `constexpr` specifier](https://en.cppreference.com/w/cpp/language/constexpr)
- [cppreference: Scope](https://en.cppreference.com/w/cpp/language/scope)
- [cppreference: Namespaces](https://en.cppreference.com/w/cpp/language/namespace)
