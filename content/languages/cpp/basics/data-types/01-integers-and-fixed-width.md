---
title: "Integers and fixed-width types"
date: 2026-11-24
description: "Choosing the right integer type in C++: built-in sizes, signed vs unsigned, fixed-width types from <cstdint>, overflow rules, and brace initialization."
tags: [cpp, basics, data-types, integers]
lang: cpp
topic: fundamentals
---

# Integers and fixed-width types

Whole numbers come in two flavors in C++: classic built-in types (`int`, `long`) whose exact bit width can vary by platform, and exact-size types (`int32_t`, `uint64_t`) from `<cstdint>` when you need guaranteed sizes. Choosing the right one — and initializing it with braces — prevents silent truncation and overflow bugs.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>[signed | unsigned] <i>short | int | long | long long</i> <i>name</i> { <i>init</i> };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::int<i>N</i>_t <i>name</i> { <i>init</i> }; &nbsp;/&nbsp; std::uint<i>N</i>_t <i>name</i> { <i>init</i> }; <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::size_t <i>name</i> { <i>init</i> };</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Built-in integers** *(1)* — `short` (≥ 16 bits), `int` (≥ 16 bits, 32 bits on modern platforms), `long` (≥ 32 bits), and `long long` (≥ 64 bits). Signed by default; prefix with `unsigned` for non-negative values only.
- **Fixed-width integers** *(2)* — defined in `<cstdint>` for `N` ∈ `{8, 16, 32, 64}`. Guarantees exact width across platforms (no `std::` prefix needed if using the global aliases like `int32_t`).
- **`std::size_t`** *(3)* — defined in `<cstddef>`. An unsigned integer wide enough to represent the size of any object in memory (64 bits on 64-bit platforms), returned by `sizeof` and container `.size()`.
- **Brace initializer `{ init }`** — initializes the variable while rejecting narrowing conversions (such as `3.9` into `int` or `300` into `uint8_t`) at compile time.

---

## Explanation

1. **Pick the width by intent:** Use plain `int` for everyday counts when the exact bit width doesn't matter. Reach for fixed-width types (`int32_t`, `uint64_t`) when the size is part of a file format, network protocol, or binary interface, and `std::size_t` for memory sizes and container lengths.
2. **Signed vs. unsigned overflow:** Unsigned integers wrap around cleanly modulo 2ⁿ (`255 + 1` becomes `0` for `uint8_t`). Signed integer overflow, on the other hand, is **undefined behavior** — compilers assume it never happens and may optimize accordingly.
3. **Prevent silent narrowing:** Copy-initialization (`=`) quietly drops decimals or high bits when a value doesn't fit. List-initialization (`{}`) turns narrowing into a compile error.

---

## Examples

### 1. Built-in integers: signed vs unsigned

The C++ standard only guarantees *minimum* sizes, not exact ones (`long` is 8 bytes on 64-bit Linux/macOS, but 4 bytes on 64-bit Windows). Check exact sizes and ranges with `sizeof` and `std::numeric_limits`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <limits>

int main() {
    fmt::print("short:     {} bytes (max = {})\n",
               sizeof(short), std::numeric_limits<short>::max());
    fmt::print("int:       {} bytes (min = {}, max = {})\n",
               sizeof(int), std::numeric_limits<int>::min(),
               std::numeric_limits<int>::max());
    fmt::print("unsigned:  {} bytes (max = {})\n",
               sizeof(unsigned int), std::numeric_limits<unsigned int>::max());
    fmt::print("long long: {} bytes (max = {})\n",
               sizeof(long long), std::numeric_limits<long long>::max());
}
```

</CppRun>

Output:

```text
short:     2 bytes (max = 32767)
int:       4 bytes (min = -2147483648, max = 2147483647)
unsigned:  4 bytes (max = 4294967295)
long long: 8 bytes (max = 9223372036854775807)
```

### 2. Fixed-width types (`<cstdint>`) and `size_t`

Include `<cstdint>` for exact-width integers and `<cstddef>` for `std::size_t`. Single quotes (`1'732'400'000'000`, since C++14) act as visual digit separators ignored by the compiler.

<CppRun>

```cpp
#include <cstddef>
#include <cstdint>
#include <fmt/core.h>
#include <vector>

int main() {
    int32_t  temperature_c = -12;
    uint64_t timestamp_ms  = 1'732'400'000'000ULL;

    std::vector<int> scores = {10, 20, 30, 40};
    std::size_t count = scores.size();

    fmt::print("int32_t  = {} ({} bytes)\n", temperature_c, sizeof(temperature_c));
    fmt::print("uint64_t = {} ({} bytes)\n", timestamp_ms, sizeof(timestamp_ms));
    fmt::print("size_t   = {} ({} bytes)\n", count, sizeof(count));
}
```

</CppRun>

Output:

```text
int32_t  = -12 (4 bytes)
uint64_t = 1732400000000 (8 bytes)
size_t   = 4 (8 bytes)
```

### 3. Overflow: wrap-around vs undefined behavior

Unsigned arithmetic wraps around modulo 2ⁿ, so adding `1` to `255` produces `0` and subtracting `1` from `0` produces `255`.

<CppRun>

```cpp
#include <cstdint>
#include <fmt/core.h>

int main() {
    uint8_t max_u8 = 255;
    uint8_t wrapped_up = static_cast<uint8_t>(max_u8 + 1);

    uint8_t zero_u8 = 0;
    uint8_t wrapped_down = static_cast<uint8_t>(zero_u8 - 1);

    fmt::print("255 + 1 (uint8_t) = {}\n", wrapped_up);
    fmt::print("0   - 1 (uint8_t) = {}\n", wrapped_down);
}
```

</CppRun>

Output:

```text
255 + 1 (uint8_t) = 0
0   - 1 (uint8_t) = 255
```

### 4. Catching narrowing with brace initialization

With `=`, C++ silently truncates floats and clips out-of-range integers. With `{}`, the compiler rejects narrowing conversions immediately.

<CppRun>

```cpp
#include <cstdint>
#include <fmt/core.h>

int main() {
    // Classic '=' silently narrows:
    int truncated = 3.9;        // becomes 3
    uint8_t clipped = 300;      // 300 % 256 = 44

    // Brace initialization '{}' prevents narrowing at compile time:
    int exact{3};
    uint16_t safe_port{8080};
    // int bad{3.9};            // compile error: narrowing conversion
    // uint8_t also_bad{300};   // compile error: 300 doesn't fit in uint8_t

    fmt::print("truncated = {}, clipped = {}\n", truncated, clipped);
    fmt::print("exact = {}, safe_port = {}\n", exact, safe_port);
}
```

</CppRun>

Output:

```text
truncated = 3, clipped = 44
exact = 3, safe_port = 8080
```

---

## Notes & gotchas

- **Unsigned reverse-loop underflow:** Writing `for (size_t i = n; i >= 0; --i)` is an infinite loop because `i >= 0` is always `true` for an unsigned type — decrementing `0` wraps around to `SIZE_MAX`.
- **`int8_t` / `uint8_t` are character types in disguise:** On most platforms they are aliases for `signed char` / `unsigned char`, so `std::cout` prints them as ASCII characters rather than numbers unless you cast them (or use `fmt::print`).
- **Signed overflow is UB:** Never check for overflow *after* adding two signed integers (`if (a + b < a)`). Compilers are allowed to optimize that check away; check bounds *before* performing the operation instead.

---

## See also

- [Floats, bool, and char](/languages/cpp/basics/data-types/02-floats-bool-and-char) — floating-point precision, booleans, and `std::byte`
- [Casts and conversions](/languages/cpp/basics/data-types/05-casts-and-conversions) — implicit promotion traps and safe explicit casts
- [Loop pitfalls](/languages/cpp/basics/loops/07-loop-pitfalls) — unsigned underflow and common loop bugs

## Official reference

- [Fundamental types](https://en.cppreference.com/w/cpp/language/types)
- [Fixed width integer types (`<cstdint>`)](https://en.cppreference.com/w/cpp/types/integer)
- [`std::size_t`](https://en.cppreference.com/w/cpp/types/size_t)
- [`std::numeric_limits`](https://en.cppreference.com/w/cpp/types/numeric_limits)
- [List-initialization (narrowing conversions)](https://en.cppreference.com/w/cpp/language/list_initialization)
