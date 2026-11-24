---
title: "Bit operations and std::bit_cast"
date: 2026-11-24
description: "Safe type punning with std::bit_cast, hardware-accelerated bit counting and rotations, and portable endianness checks in C++20 <bit>."
tags: [cpp, modern-cpp, bit, cpp20]
lang: cpp
topic: modern-cpp
---

# Bit operations and `std::bit_cast` <span class="std-badge">since C++20</span>

C++20's `<bit>` header replaces undefined-behavior pointer casts and non-portable compiler intrinsics with standard, `constexpr`-enabled bit operations that map straight to single CPU instructions on x86, ARM, and RISC-V.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::bit_cast&lt;<i>To</i>&gt;( <i>from</i> )</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::popcount( <i>u</i> ) / std::has_single_bit( <i>u</i> ) / std::countl_zero( <i>u</i> ) / std::countr_zero( <i>u</i> )</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::rotl( <i>u</i>, <i>s</i> ) / std::rotr( <i>u</i>, <i>s</i> )</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::endian::native == std::endian::little</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::bit_cast<To>(from)`** *(1)* — safely reinterprets the raw object representation of `from` as type `To`. Requires `sizeof(To) == sizeof(From)` and both types trivially copyable.
- **Bit queries** *(2)* — count `1` bits, check for a power of two, or count leading/trailing `0` bits on an **unsigned** integer `u`.
- **Circular bit rotations** *(3)* — rotate unsigned integer `u` left or right by `s` bits without shift-overflow UB.
- **`std::endian`** *(4)* — compile-time enum for checking host byte order without `#ifdef __BYTE_ORDER__` macros.

---

## Explanation

Low-level bit manipulation in C and older C++ was full of sharp edges. Inspecting the raw bits of a `float` via `*(uint32_t*)&f` violated the strict aliasing rule (undefined behavior). Counting set bits or rotating integers meant either writing slow manual loops, triggering UB when shifting by `0` or `>= width`, or wrapping compiler intrinsics like `__builtin_popcount` and `__popcnt` in `#ifdef`s.

`<bit>` standardizes all of these as `constexpr` functions that compile directly to hardware instructions:

| Function | What it does | Typical CPU instruction |
| --- | --- | --- |
| `std::bit_cast<To>(x)` | Safe, `constexpr` bit reinterpretation | Register move |
| `std::popcount(x)` | Count `1` bits | `POPCNT` / `CNT` |
| `std::has_single_bit(x)` | Check if `x` is a power of 2 | Bitwise check |
| `std::rotl(x, s)` / `std::rotr(x, s)` | Circular rotate left / right | `ROL` / `ROR` |
| `std::countl_zero(x)` | Count leading `0` bits | `LZCNT` / `CLZ` |
| `std::countr_zero(x)` | Count trailing `0` bits | `TZCNT` / `CTZ` |

---

## Examples

### 1. Safe type punning: `memcpy` vs `std::bit_cast`

Before C++20, the only standard-conforming way to reinterpret a `float` as a `uint32_t` was `std::memcpy` — safe, but verbose and not usable in `constexpr` contexts. `std::bit_cast<To>(from)` copies the raw bit pattern safely, verifies size and trivial copyability at compile time, and works inside `constexpr`:

<CppRun>

```cpp
#include <bit>
#include <cstdint>
#include <cstring>
#include <format>
#include <iostream>

// Old way: safe, but not constexpr in pre-C++20
uint32_t float_to_bits_old(float f) {
    uint32_t bits = 0;
    std::memcpy(&bits, &f, sizeof(float));
    return bits;
}

// C++20 way: zero-cost, type-safe, and constexpr
constexpr uint32_t float_to_bits(float f) {
    return std::bit_cast<uint32_t>(f);
}

int main() {
    float value = 1.0f;
    uint32_t old_bits = float_to_bits_old(value);
    constexpr uint32_t new_bits = float_to_bits(1.0f); // evaluated at compile time

    std::cout << std::format("memcpy:   {:#010x}\n", old_bits);
    std::cout << std::format("bit_cast: {:#010x}\n", new_bits);
}
```

</CppRun>

Output:

```text
memcpy:   0x3f800000
bit_cast: 0x3f800000
```

### 2. Counting bits and power-of-two checks

`<bit>` replaces manual shift loops and the `(n > 0) && ((n & (n - 1)) == 0)` idiom with self-documenting, `constexpr` functions:

<CppRun>

```cpp
#include <bit>
#include <cstdint>
#include <iostream>

// Old way: manual loop and bit-hack idiom
int count_ones_old(uint32_t n) {
    int count = 0;
    while (n > 0) {
        count += (n & 1u);
        n >>= 1;
    }
    return count;
}

bool is_power_of_two_old(uint32_t n) {
    return (n > 0) && ((n & (n - 1)) == 0);
}

int main() {
    uint32_t num = 29; // 0b0001'1101 -> 4 set bits

    std::cout << "popcount (old):   " << count_ones_old(num) << "\n";
    std::cout << "popcount (C++20): " << std::popcount(num) << "\n";

    std::cout << std::boolalpha;
    std::cout << "64 power of 2 (old):   " << is_power_of_two_old(64u) << "\n";
    std::cout << "64 power of 2 (C++20): " << std::has_single_bit(64u) << "\n";
    std::cout << "65 power of 2 (C++20): " << std::has_single_bit(65u) << "\n";
    std::cout << "leading zeros of 29:   " << std::countl_zero(num) << "\n";
    std::cout << "trailing zeros of 64:  " << std::countr_zero(64u) << "\n";
}
```

</CppRun>

Output:

```text
popcount (old):   4
popcount (C++20): 4
64 power of 2 (old):   true
64 power of 2 (C++20): true
65 power of 2 (C++20): false
leading zeros of 29:   27
trailing zeros of 64:  6
```

### 3. Circular bit rotation and portable endianness

`std::rotl` and `std::rotr` handle every shift amount safely (including `0`, values larger than the bit width, and even negative shifts), and `std::endian` replaces platform-specific byte-order macros:

<CppRun>

```cpp
#include <bit>
#include <cstdint>
#include <format>
#include <iostream>

int main() {
    uint8_t mask = 0b1000'0001;

    uint8_t left  = std::rotl(mask, 1); // wraps high bit around to bit 0
    uint8_t right = std::rotr(mask, 1); // wraps low bit around to bit 7

    std::cout << std::format("orig:  {:08b}\n", mask);
    std::cout << std::format("rotl1: {:08b}\n", left);
    std::cout << std::format("rotr1: {:08b}\n", right);

    if constexpr (std::endian::native == std::endian::little) {
        std::cout << "endian: little-endian\n";
    } else if constexpr (std::endian::native == std::endian::big) {
        std::cout << "endian: big-endian\n";
    }
}
```

</CppRun>

Output:

```text
orig:  10000001
rotl1: 00000011
rotr1: 11000000
endian: little-endian
```

---

## Notes & gotchas

- **Unsigned integers only:** Functions like `std::popcount`, `std::has_single_bit`, and `std::rotl` reject signed types (`int`, `int32_t`) at compile time to prevent sign-extension bugs. Use `unsigned`, `uint32_t`, or `uint64_t` (and suffix literals with `u`).
- **Never use pointer-cast type punning:** `*(uint32_t*)&value` violates strict aliasing and can silently miscompile under `-O2`/`-O3`. `std::bit_cast` emits the same single register move with zero undefined behavior.
- **`std::bit_cast` rejects mismatched sizes or non-trivially-copyable types:** If `sizeof(To) != sizeof(From)` or either type has a non-trivial copy/move constructor, compilation fails immediately.
- **Byte swapping arrived in C++23:** Need to flip endianness of an integer (like `htonl`/`bswap`)? C++23 added `std::byteswap(x)` to `<bit>`.

---

## See also

- [Integers and fixed-width types](/languages/cpp/basics/data-types/01-integers-and-fixed-width) — `uint8_t`, `uint32_t`, and `uint64_t`
- [Casts and conversions](/languages/cpp/basics/data-types/05-casts-and-conversions) — safe casting vs `reinterpret_cast`
- [`consteval` and `constinit`](/languages/cpp/modern-cpp/07-consteval-and-constinit) — evaluating `std::bit_cast` and `<bit>` helpers at compile time

## Official reference

- [cppreference: Standard library header `<bit>`](https://en.cppreference.com/w/cpp/header/bit)
- [cppreference: `std::bit_cast`](https://en.cppreference.com/w/cpp/numeric/bit_cast)
- [cppreference: `std::popcount`](https://en.cppreference.com/w/cpp/numeric/popcount)
- [cppreference: `std::has_single_bit`](https://en.cppreference.com/w/cpp/numeric/has_single_bit)
- [cppreference: `std::rotl`](https://en.cppreference.com/w/cpp/numeric/rotl)
- [cppreference: `std::endian`](https://en.cppreference.com/w/cpp/types/endian)
