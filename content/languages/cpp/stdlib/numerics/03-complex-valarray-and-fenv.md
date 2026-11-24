---
title: "Complex numbers, valarray, and floating-point environment (<complex>, <valarray>, <cfenv>)"
date: 2026-11-24
description: "Work with std::complex<double> and 1.0 + 2.0i literals, std::valarray element-wise vector math, and C++11 <cfenv> rounding modes and status flags."
tags: [cpp, stdlib, numerics, complex, valarray, cfenv]
lang: cpp
topic: stdlib
---

# Complex numbers, `valarray`, and floating-point environment (`<complex>`, `<valarray>`, `<cfenv>`)

Beyond scalar math, the C++ numerics library provides **`std::complex<T>`** for complex arithmetic, **`std::valarray<T>`** for element-wise numeric array operations, and **`<cfenv>`** <span class="std-badge">since C++11</span> for inspecting and controlling IEEE 754 floating-point rounding modes and exception flags.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::complex&lt;double&gt; <i>z</i>(<i>real</i>, <i>imag</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>using namespace std::complex_literals; auto <i>z</i> = 1.0 + 2.0i;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++14</span></span>
  </div>
  <div class="syntax-row">
    <code>std::valarray&lt;double&gt; <i>v</i> = {1.0, 2.0, 3.0}; auto <i>w</i> = 2.0 * <i>v</i> + std::sin(<i>v</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::fesetround(<i>mode</i>); &nbsp;// FE_TONEAREST, FE_DOWNWARD, FE_UPWARD, FE_TOWARDZERO</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::feclearexcept(FE_ALL_EXCEPT); std::fetestexcept(<i>flags</i>);</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::complex<T>`** *(1)* — stores a real and imaginary part of type `T` (`float`, `double`, or `long double`), supporting `+`, `-`, `*`, `/`, `std::abs`, `std::arg`, `std::conj`, `std::polar`, and transcendental functions (`std::exp`, `std::sin`, `std::sqrt`).
- **Complex literals** *(2)* — `i` (`double`), `if` (`float`), and `il` (`long double`) in `std::complex_literals` let you write natural math notation like `1.0 + 2.0i`.
- **`std::valarray<T>`** *(3)* — numeric array where arithmetic operators and `<cmath>` functions apply element-by-element across the whole array, plus `.sum()`, `.min()`, `.max()`, and `.apply(fn)`.
- **Rounding modes** *(4)* — `std::fesetround` switches the hardware IEEE 754 rounding direction used by functions like `std::nearbyint` and `std::rint`.
- **FP status flags** *(5)* — `std::feclearexcept` and `std::fetestexcept` clear and query hardware flags: `FE_DIVBYZERO`, `FE_INVALID`, `FE_OVERFLOW`, `FE_UNDERFLOW`, and `FE_INEXACT`.

---

## Explanation

### `std::complex<T>`
`std::complex<double>` models $a + bi$ as two contiguous `double` values (layout-compatible with C's `double _Complex` and `double[2]`). You can construct numbers in Cartesian form `(real, imag)`, polar form `std::polar(r, theta)`, or with C++14 imaginary literals (`using namespace std::complex_literals;`).

### `std::valarray<T>`
`std::valarray<T>` is a specialized numeric container designed for element-wise vector math without writing manual loops. Adding two `valarray`s, multiplying by a scalar, or passing a `valarray` to `std::sqrt` or `std::sin` produces a new `valarray` with the operation applied to every element.

> [!NOTE]
> For general-purpose storage, prefer `std::vector<T>`. Use `std::valarray<T>` when you want quick, dependency-free element-wise array math, or look ahead to C++26 [`<linalg>` and `<simd>`](/languages/cpp/stdlib/numerics/05-linalg-and-simd-cpp26) for high-performance numeric computing.

### `<cfenv>` floating-point environment
IEEE 754 CPUs maintain a per-thread floating-point environment containing the active rounding direction and sticky exception flags. `<cfenv>` exposes this environment to C++ so you can implement interval arithmetic (rounding down for lower bounds, up for upper bounds) or detect invalid operations (`0.0 / 0.0`, `std::sqrt(-1.0)`) and division by zero without branching on every operation.

---

## Examples

### 1. Complex arithmetic with `std::complex_literals`

<CppRun>

```cpp
#include <cmath>
#include <complex>
#include <iomanip>
#include <iostream>
#include <numbers>

int main() {
    using namespace std::complex_literals;

    std::complex<double> z1 = 1.0 + 2.0i;
    std::complex<double> z2 = 3.0 - 4.0i;

    std::cout << std::fixed << std::setprecision(4);
    std::cout << "z1 + z2   = " << (z1 + z2) << '\n';
    std::cout << "z1 * z2   = " << (z1 * z2) << '\n';
    std::cout << "|z2|      = " << std::abs(z2) << '\n';
    std::cout << "conj(z1)  = " << std::conj(z1) << '\n';

    // Euler's identity: e^(i * pi) + 1 == 0
    auto euler = std::exp(1.0i * std::numbers::pi);
    std::cout << "e^(i*pi)  = " << euler << '\n';
}
```

</CppRun>

Output:

```text
z1 + z2   = (4.0000,-2.0000)
z1 * z2   = (11.0000,2.0000)
|z2|      = 5.0000
conj(z1)  = (1.0000,-2.0000)
e^(i*pi)  = (-1.0000,0.0000)
```

### 2. Element-wise vector math with `std::valarray`

<CppRun>

```cpp
#include <cmath>
#include <iomanip>
#include <iostream>
#include <valarray>

int main() {
    std::valarray<double> a = {1.0, 2.0, 3.0, 4.0};
    std::valarray<double> b = {10.0, 20.0, 30.0, 40.0};

    // Element-wise linear combination and square root
    std::valarray<double> c = 2.0 * a + b;
    std::valarray<double> roots = std::sqrt(a * a + 3.0);

    std::cout << std::fixed << std::setprecision(2);
    std::cout << "2*a + b : ";
    for (double x : c) std::cout << x << ' ';
    std::cout << "\nsum     : " << c.sum() << '\n';

    std::cout << "sqrt    : ";
    for (double x : roots) std::cout << x << ' ';
    std::cout << '\n';
}
```

</CppRun>

Output:

```text
2*a + b : 12.00 24.00 36.00 48.00 
sum     : 120.00
sqrt    : 2.00 2.65 3.46 4.36 
```

### 3. Rounding modes and FP status flags with `<cfenv>`

<CppRun>

```cpp
#include <cfenv>
#include <cmath>
#include <iostream>

int main() {
    const int saved_mode = std::fegetround();

    std::fesetround(FE_DOWNWARD);
    std::cout << "FE_DOWNWARD   nearbyint(2.7) = " << std::nearbyint(2.7) << '\n';

    std::fesetround(FE_UPWARD);
    std::cout << "FE_UPWARD     nearbyint(2.1) = " << std::nearbyint(2.1) << '\n';

    std::fesetround(FE_TOWARDZERO);
    std::cout << "FE_TOWARDZERO nearbyint(-2.9)= " << std::nearbyint(-2.9) << '\n';

    // Always restore the original rounding mode
    std::fesetround(saved_mode);

    // Inspect IEEE 754 floating-point exception flags
    std::feclearexcept(FE_ALL_EXCEPT);
    volatile double zero = 0.0;
    volatile double inf = 1.0 / zero;
    (void)inf;

    if (std::fetestexcept(FE_DIVBYZERO)) {
        std::cout << "FE_DIVBYZERO flag raised\n";
    }
}
```

</CppRun>

Output:

```text
FE_DOWNWARD   nearbyint(2.7) = 2
FE_UPWARD     nearbyint(2.1) = 3
FE_TOWARDZERO nearbyint(-2.9)= -2
FE_DIVBYZERO flag raised
```

---

## Notes & gotchas

- **`std::norm(z)` is the *squared* magnitude:** For $z = 3 - 4i$, `std::abs(z)` is `5.0`, whereas `std::norm(z)` is `25.0` ($a^2 + b^2$). This avoids a `sqrt` when comparing magnitudes, but surprises anyone expecting the Euclidean norm.
- **Mismatched `valarray` sizes are undefined behavior:** Binary operations like `a + b` require `a.size() == b.size()`.
- **`<cfenv>` and compiler optimizations:** Modifying rounding modes or reading FP flags technically requires `#pragma STDC FENV_ACCESS ON` and must never be combined with `-ffast-math`. Restoring the previous rounding mode with `std::fegetround()` / `std::fesetround()` prevents subtle bugs in downstream code.
- **FP flags are sticky:** Once `FE_DIVBYZERO` or `FE_INVALID` is raised, it stays set until you explicitly call `std::feclearexcept(FE_ALL_EXCEPT)`.

---

## See also

- [Floats, bool, and char](/languages/cpp/basics/data-types/02-floats-bool-and-char) — IEEE 754 floating-point internals
- [Math functions and constants (`<cmath>`, `<numbers>`)](/languages/cpp/stdlib/numerics/01-math-and-constants) — scalar math functions and `std::numbers::pi`
- [Linear algebra and SIMD (C++26)](/languages/cpp/stdlib/numerics/05-linalg-and-simd-cpp26) — modern successor for vectorized numeric workloads

## Official reference

- [cppreference: `std::complex`](https://cppreference.com/cpp/numeric/complex)
- [cppreference: `std::valarray`](https://cppreference.com/cpp/numeric/valarray)
- [cppreference: Floating-point environment (`<cfenv>`)](https://cppreference.com/cpp/numeric/fenv)
