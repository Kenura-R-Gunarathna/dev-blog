---
title: "Operators and comparisons"
date: 2026-11-09
description: "Getting all six comparisons in one line with operator<=>, using your type in std::set, and writing custom arithmetic operators."
tags: [cpp, class, operators]
lang: cpp
topic: fundamentals
---

# Operators and comparisons

C++ lets your own structs and classes use operators like `==`, `<`, and `+` just like built-in types. Since C++20, a single defaulted three-way comparison (`operator<=>`) generates all six relational operators automatically, while custom arithmetic operators let math-like types express operations cleanly.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto operator&lt;=&gt;( const <i>T</i>&amp; ) const = default;</code>
    <span class="std-badge">since C++20</span>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bool operator==( const <i>T</i>&amp; ) const = default;</code>
    <span class="std-badge">since C++20</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i> operator+( const <i>T</i>&amp; <i>other</i> ) const { <i>body</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Defaulted `<=>` (spaceship operator)** *(1)* — compares base classes and members lexicographically in declaration order and synthesizes `==`, `!=`, `<`, `<=`, `>`, and `>=`. Requires `#include <compare>`.
- **Defaulted `==`** *(2)* — generates `==` and `!=` without defining an ordering, useful when types have equality but no natural `<` order.
- **Custom operator overload** *(3)* — defines an operator like `+`, `-`, or `*` as a `const` member function (or non-member `friend`) returning a new value.

---

## Explanation

1. **One line for all six comparisons:** `auto operator<=>(const Version&) const = default;` compares `major`, then `minor`, then `patch` in declaration order.
2. **Instant STL compatibility:** Once `<` works, your type immediately works in `std::set`, `std::map` keys, `std::sort`, `std::min`, and `std::max`.
3. **Custom arithmetic operators:** Mark binary operators like `operator+` as `const` so neither operand is mutated, and return a new value by value.
4. **Keep meanings obvious:** Only overload an operator when its meaning is unmistakable (like `+` on `Vec2` or `Money`). For ambiguous operations, write a named function like `merge(a, b)`.

---

## Examples

### 1. All six comparisons in one line

Defaulting `operator<=>` on `Version` gives you `==`, `!=`, `<`, `<=`, `>`, and `>=` in declaration order.

<CppRun>

```cpp
#include <compare>
#include <fmt/core.h>

struct Version {
    int major = 0, minor = 0, patch = 0;

    // Generates ==, !=, <, <=, >, >= by comparing members in declaration order
    auto operator<=>(const Version&) const = default;
};

template <>
struct fmt::formatter<Version> {
    constexpr auto parse(format_parse_context& ctx) { return ctx.begin(); }
    auto format(const Version& v, format_context& ctx) const {
        return fmt::format_to(ctx.out(), "{}.{}.{}", v.major, v.minor, v.patch);
    }
};

int main() {
    Version a{1, 2, 3};
    Version b{1, 10, 0};

    fmt::print("{} < {}  -> {}\n", a, b, a < b);   // 2 < 10 as numbers
    fmt::print("{} == {} -> {}\n", a, a, a == a);
    fmt::print("{} != {} -> {}\n", a, b, a != b);
}
```

</CppRun>

Output:

```text
1.2.3 < 1.10.0  -> true
1.2.3 == 1.2.3 -> true
1.2.3 != 1.10.0 -> true
```

### 2. Sorting and ordered containers for free

Because `Version` supports `<`, `std::set<Version>` keeps elements automatically sorted.

<CppRun>

```cpp
#include <compare>
#include <fmt/core.h>
#include <set>

struct Version {
    int major = 0, minor = 0, patch = 0;
    auto operator<=>(const Version&) const = default;
};

template <>
struct fmt::formatter<Version> {
    constexpr auto parse(format_parse_context& ctx) { return ctx.begin(); }
    auto format(const Version& v, format_context& ctx) const {
        return fmt::format_to(ctx.out(), "{}.{}.{}", v.major, v.minor, v.patch);
    }
};

int main() {
    std::set<Version> versions{{1, 10, 0}, {1, 2, 3}, {0, 9, 9}};

    for (const auto& v : versions) {
        fmt::print("{} ", v);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
0.9.9 1.2.3 1.10.0 
```

### 3. Custom arithmetic operators

Define `operator+` as a `const` member function returning a new `Vec2`.

<CppRun>

```cpp
#include <fmt/core.h>

struct Vec2 {
    double x = 0, y = 0;

    Vec2 operator+(const Vec2& other) const {
        return {x + other.x, y + other.y};
    }
};

int main() {
    Vec2 a{1.5, 2.0};
    Vec2 b{0.5, 3.0};
    Vec2 sum = a + b;

    fmt::print("({}, {})\n", sum.x, sum.y);
}
```

</CppRun>

Output:

```text
(2, 5)
```

---

## Notes & gotchas

- **Member declaration order defines sort order:** Reordering fields in `Version` silently changes how `<=>` compares them.
- **Custom `<=>` does not generate `==`:** Only a **`= default`** `operator<=>` automatically synthesizes `operator==`. If you write a custom `operator<=>` body, define `operator==` as well.
- **Don't forget `#include <compare>`:** Using `operator<=>` without `<compare>` is a compile error on standard-conforming compilers.
- **Skip clever overloads:** If you have to explain what `a + b` means on a type like `Customer` or `Version`, use a named function instead.

---

## See also

- [Structs: grouping data](/languages/cpp/basics/classes/01-structs) — plain data types and `fmt::formatter`
- [Classes: private data and invariants](/languages/cpp/basics/classes/02-classes-and-access) — `const` member functions and encapsulation
- [Formatting custom types with fmt](/languages/cpp/fmt/08-custom-types) — printing your structs cleanly

## Official reference

- [cppreference: Default comparisons](https://en.cppreference.com/w/cpp/language/default_comparisons)
- [cppreference: Operator overloading](https://en.cppreference.com/w/cpp/language/operators)
