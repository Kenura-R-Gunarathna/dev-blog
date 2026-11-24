---
title: "The spaceship operator (<=>)"
date: 2026-11-24
description: "Replacing six boilerplate comparison operators with a single defaulted three-way comparison operator in C++20."
tags: [cpp, modern-cpp, cpp20, spaceship, comparison]
lang: cpp
topic: modern-cpp
---

# The spaceship operator (`<=>`) <span class="std-badge">since C++20</span>

Three-way comparison operator that compares two values in one expression and lets the compiler automatically generate all six relational operators (`==`, `!=`, `<`, `<=`, `>`, `>=`) from a single defaulted line.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto operator&lt;=&gt;(const <i>T</i>&amp;) const = default;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>ordering</i> operator&lt;=&gt;(const <i>T</i>&amp; <i>rhs</i>) const;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>lhs</i> &lt;=&gt; <i>rhs</i></code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Defaulted `<=>`** — compares base classes and non-static data members in declaration order and synthesizes `==`, `!=`, `<`, `<=`, `>`, and `>=` automatically.
- **(2) Custom `<=>`** — returns an explicit ordering category (`std::strong_ordering`, `std::weak_ordering`, or `std::partial_ordering` from `<compare>`) when you need custom comparison logic.
- **(3) Direct expression** — evaluates to an ordering object that you compare against `0` (`< 0`, `== 0`, `> 0`).

---

## Explanation

Before C++20, making a struct sortable and comparable meant writing six repetitive operator functions (often using `std::tie` to avoid nested `if`/`else` chains) and remembering to update every one of them whenever you added a new field.

With C++20's `<=>` (proposed by Herb Sutter and borrowed from Perl/Ruby), the compiler rewrites expressions like `a < b` into `(a <=> b) < 0` and returns a strongly typed ordering category instead of a raw `int`:

- **`std::strong_ordering`** — equal values are completely indistinguishable (e.g., `int`, `std::string`).
- **`std::weak_ordering`** — values can be equivalent in order without being identical (e.g., case-insensitive strings).
- **`std::partial_ordering`** — some values are unordered (e.g., `double` with `NaN`).

---

## Examples

### 1. The old way: six operators by hand

In C++11–C++17, even the cleanest `std::tie` pattern still required six member functions and broke silently if you added a field and forgot to update one of the `std::tie(...)` calls.

<CppRun>

```cpp
#include <iostream>
#include <tuple>

struct Version {
    int major;
    int minor;
    int patch;

    bool operator==(const Version& other) const {
        return std::tie(major, minor, patch) == std::tie(other.major, other.minor, other.patch);
    }
    bool operator!=(const Version& other) const { return !(*this == other); }

    bool operator<(const Version& other) const {
        return std::tie(major, minor, patch) < std::tie(other.major, other.minor, other.patch);
    }
    bool operator<=(const Version& other) const { return !(other < *this); }
    bool operator>(const Version& other) const  { return other < *this; }
    bool operator>=(const Version& other) const { return !(*this < other); }
};

int main() {
    Version v1{1, 2, 0};
    Version v2{1, 2, 4};

    std::cout << std::boolalpha;
    std::cout << "v1 == v2: " << (v1 == v2) << "\n";
    std::cout << "v1 <  v2: " << (v1 < v2) << "\n";
    std::cout << "v2 >= v1: " << (v2 >= v1) << "\n";
}
```

</CppRun>

Output:

```text
v1 == v2: false
v1 <  v2: true
v2 >= v1: true
```

### 2. The C++20 way: one defaulted line

Defaulting `operator<=>` compares `major`, then `minor`, then `patch`, and automatically synthesizes all six comparison operators — enough for `std::sort` and equality checks.

<CppRun>

```cpp
#include <algorithm>
#include <compare>
#include <iostream>
#include <vector>

struct Version {
    int major;
    int minor;
    int patch;

    auto operator<=>(const Version&) const = default;
};

int main() {
    Version v1{1, 2, 0};
    Version v2{1, 2, 4};
    Version v3{1, 2, 0};

    std::cout << std::boolalpha;
    std::cout << "v1 == v3: " << (v1 == v3) << "\n";
    std::cout << "v1 <  v2: " << (v1 < v2) << "\n";
    std::cout << "v2 >= v1: " << (v2 >= v1) << "\n";

    std::vector<Version> list = {{2, 0, 0}, {1, 1, 0}, {1, 0, 5}, {1, 1, 2}};
    std::sort(list.begin(), list.end());

    std::cout << "sorted:";
    for (const auto& v : list) {
        std::cout << " " << v.major << "." << v.minor << "." << v.patch;
    }
    std::cout << "\n";
}
```

</CppRun>

Output:

```text
v1 == v3: true
v1 <  v2: true
v2 >= v1: true
sorted: 1.0.5 1.1.0 1.1.2 2.0.0
```

### 3. Inspecting the ordering result directly

You can store the result of `v1 <=> v2` and compare it directly against `0`.

<CppRun>

```cpp
#include <compare>
#include <iostream>

struct Version {
    int major;
    int minor;
    int patch;

    auto operator<=>(const Version&) const = default;
};

int main() {
    Version v1{1, 2, 0};
    Version v2{1, 2, 4};

    auto cmp = (v1 <=> v2);

    if (cmp < 0) {
        std::cout << "v1 is older than v2 (std::strong_ordering::less)\n";
    } else if (cmp > 0) {
        std::cout << "v1 is newer than v2\n";
    } else {
        std::cout << "v1 and v2 are identical\n";
    }
}
```

</CppRun>

Output:

```text
v1 is older than v2 (std::strong_ordering::less)
```

---

## Notes & gotchas

- **Custom `<=>` does NOT generate `==` or `!=`:** For performance (equality can short-circuit on string length, whereas ordering cannot), a user-written `operator<=>` only synthesizes `<`, `<=`, `>`, `>=`. Always define `operator==` alongside a custom `<=>`. When you use `= default`, the compiler synthesizes `==` for you.
- **Include `<compare>`:** Even when using `auto operator<=>(const T&) const = default;`, you must `#include <compare>` so the ordering types are defined.
- **Declaration order is comparison order:** Defaulted `<=>` compares members top-to-bottom. Adding a new field automatically includes it in comparisons; reordering fields changes how the type sorts.
- **Floating-point members weaken the ordering:** If a struct contains a `double` or `float`, `auto operator<=>` deduces `std::partial_ordering` (because `NaN` is unordered), not `std::strong_ordering`.

---

## See also

- [Operators](/languages/cpp/basics/classes/06-operators) — overloading comparison, arithmetic, and stream operators
- [Structs](/languages/cpp/basics/classes/01-structs) — defining value types with public data members
- [Designated initializers](/languages/cpp/modern-cpp/05-designated-initializers) — another C++20 feature that keeps simple structs clean

## Official reference

- [Three-way comparison operator (cppreference)](https://en.cppreference.com/w/cpp/language/operator_comparison#Three-way_comparison)
- [Comparison support `<compare>` (cppreference)](https://en.cppreference.com/w/cpp/header/compare)
