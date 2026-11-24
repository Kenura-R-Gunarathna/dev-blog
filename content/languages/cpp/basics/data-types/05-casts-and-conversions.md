---
title: "Casts and conversions"
date: 2026-11-24
description: "Navigating C++ type conversions safely: implicit narrowing traps, static_cast, why to avoid C-style casts, and std::bit_cast vs reinterpret_cast."
tags: [cpp, basics, data-types, casts]
lang: cpp
topic: fundamentals
---

# Casts and conversions

C++ converts between types implicitly in more places than you might expect — sometimes helpfully, sometimes with subtle bugs. Knowing when implicit promotions kick in, and choosing the right named C++ cast when you actually want a conversion, keeps intent explicit and compiler-checked.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>static_cast&lt;<i>TargetType</i>&gt;( <i>expression</i> )</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>const_cast&lt;<i>TargetType</i>&gt;( <i>expression</i> )</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>dynamic_cast&lt;<i>TargetType</i>&gt;( <i>expression</i> )</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>reinterpret_cast&lt;<i>TargetType</i>&gt;( <i>expression</i> )</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>std::bit_cast&lt;<i>TargetType</i>&gt;( <i>value</i> ) <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **`static_cast`** *(1)* — compile-time checked conversions between related types (numeric conversions, `enum class` ↔ integer, upcasting/downcasting without runtime checks). Covers 99% of everyday casts.
- **`const_cast`** *(2)* — adds or removes `const` / `volatile` qualifiers (rare, mostly for legacy C APIs).
- **`dynamic_cast`** *(3)* — runtime-checked downcasting or cross-casting across polymorphic class hierarchies (requires at least one `virtual` function).
- **`reinterpret_cast`** *(4)* — low-level bit/pointer reinterpretation between unrelated pointer or integer types (last resort).
- **`std::bit_cast`** *(5)* — defined in `<bit>`. Safely copies the raw bit representation between any two trivially copyable types of identical size, with zero runtime overhead.

---

## Explanation

1. **Watch out for implicit conversions:** Two rules surprise developers constantly: dividing two `int`s truncates *before* converting to `double`, and comparing a signed `int` with an `unsigned int` promotes the signed value to unsigned (turning `-1` into `4294967295u`, so `-1 < 1u` is `false`). Use `std::cmp_less` (C++20, `<utility>`) for mathematically safe mixed-sign comparisons.
2. **Prefer named casts over C-style `(Type)x`:** A C-style cast silently tries `const_cast`, `static_cast`, and even `reinterpret_cast` until one compiles — hiding dangerous casts and making them impossible to grep for. Named casts state your exact intent and let the compiler reject unintended conversions.
3. **Use `std::bit_cast` for raw bit inspection:** Reinterpreting a `float` as `uint32_t` via `*reinterpret_cast<uint32_t*>(&f)` violates strict aliasing (undefined behavior). `std::bit_cast<uint32_t>(f)` is standard, compile-time checked for equal size and trivial copyability, and compiles down to the same register move.

---

## Examples

### 1. Implicit conversion traps

Integer division discards the fractional part before assignment, and signed-vs-unsigned comparison promotes the signed operand unless you use C++20's `std::cmp_less`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <utility>

int main() {
    // 1. Integer division happens before converting to double
    double wrong = 5 / 2;
    double right = 5.0 / 2;
    fmt::print("5 / 2 = {}, 5.0 / 2 = {}\n", wrong, right);

    // 2. Signed vs unsigned comparison trap
    int a = -1;
    unsigned int b = 1;
    fmt::print("-1 < 1u (built-in):     {}\n", a < b);
    fmt::print("-1 < 1u (std::cmp_less): {}\n", std::cmp_less(a, b));
}
```

</CppRun>

Output:

```text
5 / 2 = 2, 5.0 / 2 = 2.5
-1 < 1u (built-in):     false
-1 < 1u (std::cmp_less): true
```

### 2. Everyday explicit conversions with `static_cast`

`static_cast` handles floating-point promotion, intentional truncation, and `enum class` conversions while refusing unrelated pointer casts at compile time.

<CppRun>

```cpp
#include <fmt/core.h>

enum class Level { Low = 1, Medium = 2, High = 3 };

int main() {
    int hits = 7;
    int total = 10;
    double ratio = static_cast<double>(hits) / total;

    double exact = 9.87;
    int whole = static_cast<int>(exact);   // intentional truncation

    Level lv = Level::High;
    int lv_num = static_cast<int>(lv);

    fmt::print("ratio = {}, whole = {}, level = {}\n", ratio, whole, lv_num);
}
```

</CppRun>

Output:

```text
ratio = 0.7, whole = 9, level = 3
```

### 3. Reinterpreting raw bits: `std::bit_cast` vs `reinterpret_cast`

`std::bit_cast` inspects the IEEE 754 bit pattern of a `float` and converts it back without violating strict aliasing.

<CppRun>

```cpp
#include <bit>
#include <cstdint>
#include <fmt/core.h>

int main() {
    float f = 1.0f;

    // Safe, standard C++20 way to inspect the raw IEEE 754 bits:
    auto bits = std::bit_cast<uint32_t>(f);

    // And back again:
    float roundtrip = std::bit_cast<float>(bits);

    fmt::print("1.0f as hex bits: 0x{:08x}\n", bits);
    fmt::print("roundtrip float:  {}\n", roundtrip);
}
```

</CppRun>

Output:

```text
1.0f as hex bits: 0x3f800000
roundtrip float:  1
```

---

## Notes & gotchas

- **Avoid C-style casts (`(int)x`):** They can accidentally strip `const` or reinterpret unrelated pointers without warning, and they blend into function calls when searching a codebase. Prefer `static_cast<int>(x)`.
- **Modifying a truly `const` object via `const_cast` is UB:** `const_cast` is only safe when the underlying object was originally declared non-`const` (for instance, passing a non-`const` buffer through a `const` wrapper to a legacy C API).
- **Strict aliasing and `reinterpret_cast`:** Reading an object through a `reinterpret_cast` pointer of an unrelated type is undefined behavior in C++. Use `std::bit_cast` (or `std::memcpy` pre-C++20) instead.

---

## See also

- [Integers and fixed-width types](/languages/cpp/basics/data-types/01-integers-and-fixed-width) — overflow rules and brace initialization against narrowing
- [Bit operations (`<bit>`)](/languages/cpp/modern-cpp/20-bit-operations) — modern bit manipulation utilities alongside `std::bit_cast`
- [Inheritance and `virtual`](/languages/cpp/basics/classes/07-inheritance-and-virtual) — polymorphic hierarchies where `dynamic_cast` applies

## Official reference

- [Implicit conversions](https://en.cppreference.com/w/cpp/language/implicit_conversion)
- [`std::cmp_less` and safe integer comparisons](https://en.cppreference.com/w/cpp/utility/intcmp)
- [`static_cast` conversion](https://en.cppreference.com/w/cpp/language/static_cast)
- [`reinterpret_cast` conversion](https://en.cppreference.com/w/cpp/language/reinterpret_cast)
- [`std::bit_cast`](https://en.cppreference.com/w/cpp/numeric/bit_cast)
