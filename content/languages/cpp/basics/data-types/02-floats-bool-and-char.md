---
title: "Floats, bool, and char"
date: 2026-11-24
description: "Working with non-integer primitives in C++: float vs double, why 0.1 + 0.2 != 0.3, booleans, and when to use std::byte instead of char."
tags: [cpp, basics, data-types, floats, bool, char]
lang: cpp
topic: fundamentals
---

# Floats, `bool`, and `char`

Beyond integers, C++ gives you three everyday primitive families: floating-point numbers (`float`, `double`) for decimals, `bool` for logical truth values, and `char` (plus modern `std::byte`) for characters and raw binary data. Knowing their precision limits and conversion quirks prevents subtle bugs.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>float <i>name</i> = <i>value</i>f; &nbsp;/&nbsp; double <i>name</i> = <i>value</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bool <i>name</i> = true | false;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>char <i>name</i> = '<i>c</i>';</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::byte <i>name</i>{<i>value</i>}; <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`float` / `double`** *(1)* — IEEE 754 binary floating-point types. Decimal literals like `3.14` are `double` by default; append `f` (`3.14f`) for a `float`.
- **`bool`** *(2)* — 1-byte truth type holding `true` or `false`. Numeric values and pointers convert implicitly (`0` / `nullptr` → `false`, anything else → `true`).
- **`char`** *(3)* — 1-byte character type for single characters like `'A'` or `'\n'`.
- **`std::byte`** *(4)* — defined in `<cstddef>`. Represents a raw untyped byte supporting bitwise operations (`&`, `|`, `^`, `~`, shifts) and explicit conversion via `std::to_integer<T>`, with no arithmetic.

---

## Explanation

1. **Default to `double`:** `float` (4 bytes) holds ~7 decimal digits of precision; `double` (8 bytes) holds ~15–17 decimal digits. Use `double` unless memory bandwidth or GPU layout demands `float`.
2. **Binary rounding means no exact `==`:** Numbers like `0.1` and `0.2` repeat infinitely in base 2, so `0.1 + 0.2` rounds slightly differently from `0.3`. Compare computed floats using a tolerance (`std::abs(a - b) < eps`) instead of `==`.
3. **Separate text, tiny numbers, and raw bytes:** Use `char` for text, `uint8_t` for small unsigned integers, and `std::byte` for raw binary buffers so the compiler catches accidental arithmetic on raw bytes.

---

## Examples

### 1. `float` vs `double`

`float` drifts after roughly the 7th decimal digit, while `double` stays accurate across all 15 shown.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    float  f = 1.0f / 3.0f;
    double d = 1.0  / 3.0;

    fmt::print("float  ({} bytes): {:.15f}\n", sizeof(f), f);
    fmt::print("double ({} bytes): {:.15f}\n", sizeof(d), d);
}
```

</CppRun>

Output:

```text
float  (4 bytes): 0.333333343267441
double (8 bytes): 0.333333333333333
```

### 2. Floating-point precision (`0.1 + 0.2`)

Because `0.1` and `0.2` cannot be represented exactly in binary, check whether the difference falls within a small epsilon rather than testing exact equality.

<CppRun>

```cpp
#include <cmath>
#include <fmt/core.h>

int main() {
    double sum = 0.1 + 0.2;
    double target = 0.3;

    fmt::print("0.1 + 0.2      = {:.17g}\n", sum);
    fmt::print("0.3            = {:.17g}\n", target);
    fmt::print("sum == target?   {}\n", sum == target);

    double eps = 1e-9;
    bool close = std::abs(sum - target) < eps;
    fmt::print("within 1e-9?     {}\n", close);
}
```

</CppRun>

Output:

```text
0.1 + 0.2      = 0.30000000000000004
0.3            = 0.29999999999999999
sum == target?   false
within 1e-9?     true
```

### 3. Booleans (`bool`)

`bool` takes 1 byte and converts from integers or pointers using the zero / non-zero rule.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    bool is_ready = true;
    bool has_error = false;
    bool from_number = 42;     // non-zero -> true
    bool from_zero = 0;        // zero -> false

    fmt::print("sizeof(bool) = {} byte\n", sizeof(bool));
    fmt::print("ready = {}, error = {}\n", is_ready, has_error);
    fmt::print("from_number = {}, from_zero = {}\n", from_number, from_zero);
}
```

</CppRun>

Output:

```text
sizeof(bool) = 1 byte
ready = true, error = false
from_number = true, from_zero = false
```

### 4. `char` vs `std::byte`

`char` works for text characters, while `std::byte` models raw binary flags and blocks accidental arithmetic at compile time.

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>

int main() {
    char letter = 'A';
    fmt::print("char '{}' has ASCII code {}\n", letter, static_cast<int>(letter));

    std::byte flags{0b0000'0101};
    std::byte mask{0b0000'0011};
    std::byte result = flags & mask;
    // result = result + std::byte{1};  // compile error: no arithmetic on std::byte

    fmt::print("flags & mask = 0x{:02x} ({})\n",
               std::to_integer<int>(result),
               std::to_integer<int>(result));
}
```

</CppRun>

Output:

```text
char 'A' has ASCII code 65
flags & mask = 0x01 (1)
```

---

## Notes & gotchas

- **Never store money in `float` or `double`:** Binary rounding errors accumulate in financial calculations. Store integer minor units (e.g. cents in `int64_t`) or use a decimal type instead.
- **Plain `char` signedness is platform-dependent:** `char` is signed (`-128..127`) on x86 Linux/Windows, but unsigned (`0..255`) on many ARM targets. Never rely on `char` holding negative values; use `signed char` or `int8_t` explicitly.
- **`NaN` breaks equality:** A floating-point `NaN` is never equal to anything — not even itself (`x == x` is `false`). Use `std::isnan(x)` to test for it.

---

## See also

- [Integers and fixed-width types](/languages/cpp/basics/data-types/01-integers-and-fixed-width) — exact integer widths and overflow rules
- [Casts and conversions](/languages/cpp/basics/data-types/05-casts-and-conversions) — integer division traps and `std::bit_cast`
- [Formatting numbers and precision (`fmt`)](/languages/cpp/fmt/04-numbers-and-precision) — controlling decimal digits in `fmt::print`

## Official reference

- [Fundamental types](https://en.cppreference.com/w/cpp/language/types)
- [Floating-point types](https://en.cppreference.com/w/cpp/language/types#Floating-point_types)
- [`std::abs` (floating-point)](https://en.cppreference.com/w/cpp/numeric/math/fabs)
- [`std::byte`](https://en.cppreference.com/w/cpp/types/byte)
