---
title: "Structs: grouping data"
date: 2026-11-09
description: "Aggregate initialization, default member initializers, designated initializers, copying, and printing a struct with fmt."
tags: [cpp, struct]
lang: cpp
topic: fundamentals
---

# Structs: grouping data

A `struct` bundles related values under a single type name with `public` members by default. When a `struct` has no user-declared constructors or private members, it is an **aggregate** — you can initialize its fields directly with braces in declaration order, or by name using C++20 designated initializers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>struct <i>Name</i> { <i>type</i> <i>member</i> = <i>default_val</i>; ... };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>Name</i> <i>obj</i>{ <i>val1</i>, <i>val2</i>, ... };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>Name</i> <i>obj</i>{ .<i>member1</i> = <i>val1</i>, .<i>member2</i> = <i>val2</i> };</code>
    <span class="std-badge">since C++20</span>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`struct Name { ... };`** *(1)* — defines a new type whose members are `public` by default. Note the trailing semicolon `;`.
- **`= default_val`** *(1)* — a **default member initializer** used whenever an initializer omits that field.
- **Aggregate initialization** *(2)* — fills members positionally in declaration order; omitted trailing members use their defaults (or zero-initialization).
- **Designated initializers** *(3)* — initializes specific members by `.name` while letting skipped members fall back to their defaults.

---

## Explanation

1. **Plain data grouping:** Use a `struct` when the data itself is the abstraction and any combination of field values is valid (a 2D point, a color, a settings bundle).
2. **Member-wise copying:** Copying a `struct` (`Point d = b;`) copies each member independently; mutating the copy does not affect the original.
3. **Memory layout:** A `struct` lays its members out sequentially in memory, with optional compiler padding between fields to satisfy alignment requirements.
4. **Custom formatting:** Libraries like `fmt` don't automatically know how to print your `struct`, so specializing `fmt::formatter<T>` once lets `{}` work everywhere.

---

## Examples

### 1. Aggregate, default, and designated initialization

Give members default initializers so fields are never left uninitialized, then construct values positionally or by field name.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

struct Point {
    int x = 0;      // default member initializers
    int y = 0;
};

struct User {
    std::string name;
    int age = 0;
    bool active = true;
};

int main() {
    Point a;                 // x=0, y=0 from the defaults
    Point b{3, 4};           // aggregate initialization, in member order
    Point c{.y = 9};         // C++20 designated initializer: x stays 0

    fmt::print("a=({}, {}) b=({}, {}) c=({}, {})\n", a.x, a.y, b.x, b.y, c.x, c.y);

    User u{"Kenura", 20};    // active keeps its default, true
    u.age += 1;
    fmt::print("{} {} {}\n", u.name, u.age, u.active);

    Point d = b;             // structs copy member by member
    d.x = 100;
    fmt::print("b.x={} d.x={}\n", b.x, d.x);
}
```

</CppRun>

Output:

```text
a=(0, 0) b=(3, 4) c=(0, 9)
Kenura 21 true
b.x=3 d.x=100
```

### 2. Printing a struct with `fmt::formatter`

Specialize `fmt::formatter<Point>` once so `fmt::print` (and spdlog) can format `Point` with `{}`.

<CppRun>

```cpp
#include <fmt/core.h>

struct Point {
    int x, y;
};

template <>
struct fmt::formatter<Point> {
    constexpr auto parse(format_parse_context& ctx) { return ctx.begin(); }
    auto format(const Point& p, format_context& ctx) const {
        return fmt::format_to(ctx.out(), "({}, {})", p.x, p.y);
    }
};

int main() {
    Point p{3, 4};
    fmt::print("p = {}\n", p);
    fmt::print("sizeof(Point) = {}\n", sizeof(Point));
}
```

</CppRun>

Output:

```text
p = (3, 4)
sizeof(Point) = 8
```

---

## Notes & gotchas

- **Designated initializers must stay in declaration order:** `Point{.y = 9, .x = 1}` is a compile error in C++20 (unlike C99). You may skip members, but never reorder them.
- **Don't forget the trailing semicolon:** Leaving off `;` after `struct Point { ... }` produces confusing errors on whatever declaration follows.
- **Padding can inflate `sizeof`:** `sizeof(Point)` is `8` for two 4-byte `int`s, but mixing `char`, `int`, and `double` adds alignment padding bytes.
- **Switch to `class` when invariants exist:** If certain combinations of field values would be invalid (such as a negative balance), hide the data behind `private` members in a `class`.

---

## See also

- [Classes: private data and invariants](/languages/cpp/basics/classes/02-classes-and-access) — encapsulating data when values must obey rules
- [Alignment and padding](/languages/cpp/basics/memory/04-alignment-and-padding) — why `sizeof(struct)` can be larger than the sum of its fields
- [Formatting custom types with fmt](/languages/cpp/fmt/08-custom-types) — more patterns for `fmt::formatter`

## Official reference

- [cppreference: Aggregate initialization](https://en.cppreference.com/w/cpp/language/aggregate_initialization)
- [cppreference: Default member initializer](https://en.cppreference.com/w/cpp/language/data_members#Member_initialization)
- [fmt: Formatting user-defined types](https://fmt.dev/12.0/api/#formatting-user-defined-types)
