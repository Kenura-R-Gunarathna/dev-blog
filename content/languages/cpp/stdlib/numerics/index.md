---
title: "Numerics library"
date: 2026-11-24
description: "Overview of the C++ Numerics library: <cmath>, <numbers> (C++20), <random>, <numeric>, <complex>, <valarray>, <cfenv> (C++11), and C++26 <linalg> and <simd>."
tags: [cpp, stdlib, numerics]
lang: cpp
topic: stdlib
---

# Numerics library

The C++ numerics library provides everything from everyday floating-point math and high-quality random number generation to complex arithmetic, numeric range algorithms, IEEE 754 floating-point control, and C++26 linear algebra and portable SIMD.

---

## Library map

### 1. Math functions & constants

| Header | Since | What it provides | Read more |
|---|---|---|---|
| `<cmath>` | C++98 / C++17 / C++20 | Common math (`sqrt`, `pow`, `hypot`, `abs`, `round`, `lerp`), C++17 special math functions | [Math and constants](./01-math-and-constants) |
| `<numbers>` | <span class="std-badge">since C++20</span> | Type-safe mathematical constants (`std::numbers::pi`, `e`, `sqrt2`, `phi`, `*_v<T>`) | [Math and constants](./01-math-and-constants) |

### 2. Pseudo-random number generation

| Header | Since | What it provides | Read more |
|---|---|---|---|
| `<random>` | <span class="std-badge">since C++11</span> | Seed sources (`std::random_device`), engines (`std::mt19937`), and statistical distributions (`uniform_int`, `uniform_real`, `normal`) | [Random numbers](./02-random-numbers) |

### 3. Complex numbers, numeric arrays & FP environment

| Header | Since | What it provides | Read more |
|---|---|---|---|
| `<complex>` | C++98 / C++14 | `std::complex<T>`, polar helpers, and `1.0 + 2.0i` literals (`std::complex_literals`) | [Complex, valarray, and fenv](./03-complex-valarray-and-fenv) |
| `<valarray>` | C++98 | Element-wise numeric array math (`+`, `*`, `std::sin(v)`, slices) | [Complex, valarray, and fenv](./03-complex-valarray-and-fenv) |
| `<cfenv>` | <span class="std-badge">since C++11</span> | IEEE 754 floating-point rounding modes (`std::fesetround`) and status flags (`std::fetestexcept`) | [Complex, valarray, and fenv](./03-complex-valarray-and-fenv) |

### 4. Numeric algorithms

| Header | Since | What it provides | Read more |
|---|---|---|---|
| `<numeric>` | C++98 / C++17 / C++20 | `std::iota`, `std::accumulate`, `std::reduce`, `std::inclusive_scan`, `std::inner_product`, `std::gcd`, `std::lcm`, `std::midpoint` | [Numeric algorithms](./04-numeric-algorithms) |

### 5. Linear algebra & portable SIMD

| Header | Since | What it provides | Read more |
|---|---|---|---|
| `<linalg>` | <span class="std-badge">since C++26</span> | BLAS-style linear algebra algorithms operating directly over `std::mdspan` views | [Linear algebra and SIMD](./05-linalg-and-simd-cpp26) |
| `<simd>` | <span class="std-badge">since C++26</span> | Portable data-parallel SIMD types (`std::datapar::simd<T>`) and masked vector operations | [Linear algebra and SIMD](./05-linalg-and-simd-cpp26) |

---

## Posts in this section

1. [Math functions and constants](./01-math-and-constants) — `<cmath>` common functions, `std::lerp`, C++17 special math & `gcd`/`lcm`/`clamp`, and C++20 `<numbers>`
2. [Random number generation](./02-random-numbers) — why `rand()` is flawed, `std::random_device`, `std::mt19937`, distributions, and deterministic seeding for tests
3. [Complex numbers, valarray, and floating-point environment](./03-complex-valarray-and-fenv) — `std::complex<double>` with `1.0 + 2.0i` literals, `std::valarray` element-wise math, and `<cfenv>`
4. [Numeric algorithms](./04-numeric-algorithms) — `std::iota`, `std::accumulate`, `std::reduce`, `std::inclusive_scan`, `std::inner_product`, and `std::midpoint`
5. [Linear algebra and SIMD (C++26)](./05-linalg-and-simd-cpp26) — C++26 preview of `<linalg>` over `std::mdspan` and `<simd>` (`std::datapar::simd`)

---

## See also

- [Floats, bool, and char](/languages/cpp/basics/data-types/02-floats-bool-and-char) — IEEE 754 precision, rounding, and NaN/infinity basics
- [Bit operations (`<bit>`)](/languages/cpp/modern-cpp/20-bit-operations) — C++20 bit-manipulation utilities in the numerics library
- [Multidimensional views with `std::mdspan`](/languages/cpp/modern-cpp/25-mdspan) — contiguous 2D/3D views used by C++26 `<linalg>`

## Official reference

- [cppreference: Numerics library](https://cppreference.com/cpp/numeric)
- [cppreference: Common mathematical functions (`<cmath>`)](https://cppreference.com/cpp/numeric/math)
- [cppreference: Mathematical constants (`<numbers>`)](https://cppreference.com/cpp/numeric/constants)
- [cppreference: Pseudo-random number generation (`<random>`)](https://cppreference.com/cpp/numeric/random)
- [cppreference: Numeric algorithms (`<numeric>`)](https://cppreference.com/cpp/header/numeric)
