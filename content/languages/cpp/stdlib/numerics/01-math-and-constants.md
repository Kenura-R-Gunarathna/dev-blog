---
title: "Math functions and constants (<cmath>, <numbers>)"
date: 2026-11-24
description: "Common <cmath> functions, std::lerp, C++17 special math functions, gcd/lcm/clamp, and C++20 <numbers> constants in C++."
tags: [cpp, stdlib, numerics, cmath, numbers]
lang: cpp
topic: stdlib
---

# Math functions and constants (`<cmath>`, `<numbers>`)

`<cmath>` provides overloaded floating-point math functions (`sqrt`, `pow`, `hypot`, `abs`, `round`, `floor`, `ceil`, `lerp`, and C++17 special functions), while C++20 `<numbers>` replaces non-standard macros like `M_PI` with type-safe mathematical constants (`std::numbers::pi`, `e`, `sqrt2`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::sqrt(<i>x</i>), std::pow(<i>base</i>, <i>exp</i>), std::hypot(<i>x</i>, <i>y</i>), std::abs(<i>x</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::round(<i>x</i>), std::floor(<i>x</i>), std::ceil(<i>x</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::lerp(<i>a</i>, <i>b</i>, <i>t</i>)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::gcd(<i>a</i>, <i>b</i>), std::lcm(<i>a</i>, <i>b</i>), std::clamp(<i>v</i>, <i>lo</i>, <i>hi</i>)</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::assoc_legendre(<i>n</i>, <i>m</i>, <i>x</i>), std::cyl_bessel_j(<i>nu</i>, <i>x</i>)</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::numbers::pi, std::numbers::e, std::numbers::sqrt2, std::numbers::pi_v&lt;<i>T</i>&gt;</code>
    <span class="syntax-num">(6) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **Common math** *(1)* — overloaded for `float`, `double`, and `long double` (integer arguments promote to `double`).
- **Rounding** *(2)* — `std::round` rounds halfway cases away from zero; `std::floor` rounds toward $-\infty$; `std::ceil` rounds toward $+\infty$.
- **Linear interpolation** *(3)* — computes $a + t(b - a)$ with exact endpoints (`lerp(a, b, 0) == a`, `lerp(a, b, 1) == b`), monotonicity, and overflow avoidance.
- **Integer & range utilities** *(4)* — `std::gcd` and `std::lcm` live in `<numeric>`; `std::clamp` lives in `<algorithm>`.
- **Mathematical special functions** *(5)* — Bessel, Legendre, Hermite, Laguerre, Riemann zeta, and elliptic integrals in `<cmath>`.
- **Mathematical constants** *(6)* — in `<numbers>`; bare names (`pi`, `e`, `sqrt2`) are `inline constexpr double`, while `*_v<T>` variable templates work for any floating-point type `T`.

---

## Explanation

### Common `<cmath>` functions
Every function in `<cmath>` has overloads for `float`, `double`, and `long double`. Unlike C's `sqrtf`/`sqrt`/`sqrtl`, you simply call `std::sqrt(x)` and overload resolution picks the right precision.

- **`std::hypot(x, y)`** (and 3D `std::hypot(x, y, z)` <span class="std-badge">since C++17</span>) computes $\sqrt{x^2 + y^2}$ without undue intermediate overflow or underflow when `x` or `y` is very large or very small.
- **`std::lerp(a, b, t)`** <span class="std-badge">since C++20</span> avoids the classic floating-point pitfalls of naive `a + t * (b - a)` (such as missing exact `b` when `t == 1.0`, or losing monotonicity near large values).

### C++17 special math and everyday helpers
C++17 added two practical clusters of math utilities:
1. **Everyday helpers:** `std::gcd(a, b)` and `std::lcm(a, b)` in `<numeric>` (both `constexpr`), plus `std::clamp(v, lo, hi)` in `<algorithm>` to bound a value to `[lo, hi]`.
2. **Special functions in `<cmath>`:** scientific and engineering functions such as associated Legendre polynomials (`std::assoc_legendre`) and cylindrical Bessel functions of the first kind (`std::cyl_bessel_j`).

### C++20 `<numbers>` constants
Historically, C++ code relied on non-standard POSIX macros like `M_PI` (which required `#define _USE_MATH_DEFINES` on Windows and were always `double`). `<numbers>` provides standard, `constexpr`, type-safe constants: `pi`, `e`, `sqrt2`, `sqrt3`, `ln2`, `ln10`, `phi`, `inv_pi`, and more — each with a `*_v<T>` template for `float` or `long double`.

---

## Examples

### 1. Common `<cmath>` functions and `std::lerp`

<CppRun>

```cpp
#include <cmath>
#include <iomanip>
#include <iostream>

int main() {
    std::cout << std::fixed << std::setprecision(4);

    std::cout << "sqrt(2.0)        = " << std::sqrt(2.0) << '\n';
    std::cout << "pow(2.0, 10.0)   = " << std::pow(2.0, 10.0) << '\n';
    std::cout << "hypot(3.0, 4.0)  = " << std::hypot(3.0, 4.0) << '\n';
    std::cout << "abs(-7.25)       = " << std::abs(-7.25) << '\n';

    double v = -2.5;
    std::cout << "round(-2.5)      = " << std::round(v) << '\n';
    std::cout << "floor(-2.5)      = " << std::floor(v) << '\n';
    std::cout << "ceil(-2.5)       = " << std::ceil(v) << '\n';

    // C++20 linear interpolation
    std::cout << "lerp(10, 20, .25)= " << std::lerp(10.0, 20.0, 0.25) << '\n';
}
```

</CppRun>

Output:

```text
sqrt(2.0)        = 1.4142
pow(2.0, 10.0)   = 1024.0000
hypot(3.0, 4.0)  = 5.0000
abs(-7.25)       = 7.2500
round(-2.5)      = -3.0000
floor(-2.5)      = -3.0000
ceil(-2.5)       = -2.0000
lerp(10, 20, .25)= 12.5000
```

### 2. C++20 `<numbers>` mathematical constants

<CppRun>

```cpp
#include <iomanip>
#include <iostream>
#include <numbers>

int main() {
    using namespace std::numbers;

    std::cout << std::fixed << std::setprecision(6);
    std::cout << "pi    = " << pi << '\n';
    std::cout << "e     = " << e << '\n';
    std::cout << "sqrt2 = " << sqrt2 << '\n';

    // Use *_v<T> when you need float or long double precision
    float radius = 3.0f;
    float area = pi_v<float> * radius * radius;
    std::cout << "circle area (r=3) = " << area << '\n';
}
```

</CppRun>

Output:

```text
pi    = 3.141593
e     = 2.718282
sqrt2 = 1.414214
circle area (r=3) = 28.274334
```

### 3. C++17 `std::gcd`, `std::lcm`, and `std::clamp`

<CppRun>

```cpp
#include <algorithm>
#include <iostream>
#include <numeric>

int main() {
    constexpr int g = std::gcd(48, 18);
    constexpr int l = std::lcm(12, 18);

    std::cout << "gcd(48, 18) = " << g << '\n';
    std::cout << "lcm(12, 18) = " << l << '\n';

    for (int raw : {-5, 42, 150}) {
        std::cout << "clamp(" << raw << ", 0, 100) = "
                  << std::clamp(raw, 0, 100) << '\n';
    }
}
```

</CppRun>

Output:

```text
gcd(48, 18) = 6
lcm(12, 18) = 36
clamp(-5, 0, 100) = 0
clamp(42, 0, 100) = 42
clamp(150, 0, 100) = 100
```

### 4. C++17 special math functions <span class="std-badge">since C++17</span>

Special functions like `std::assoc_legendre` and `std::cyl_bessel_j` are part of `<cmath>` in C++17 and are supported by GCC (`libstdc++`) and MSVC STL (Apple Clang / `libc++` does not yet ship them):

```cpp
#include <cmath>
#include <iomanip>
#include <iostream>

int main() {
    std::cout << std::fixed << std::setprecision(6);

    // Associated Legendre polynomial P_2^1(0.5)
    std::cout << "assoc_legendre(2, 1, 0.5) = "
              << std::assoc_legendre(2, 1, 0.5) << '\n';

    // Cylindrical Bessel function J_0(1.0)
    std::cout << "cyl_bessel_j(0.0, 1.0)    = "
              << std::cyl_bessel_j(0.0, 1.0) << '\n';
}
```

Output (GCC `libstdc++` / MSVC STL):

```text
assoc_legendre(2, 1, 0.5) = 1.299038
cyl_bessel_j(0.0, 1.0)    = 0.765198
```

---

## Notes & gotchas

- **`std::abs` header trap:** `std::abs` for floating-point types lives in `<cmath>`, while `std::abs` for `int`/`long` lives in `<cstdlib>`. Including only `<cstdlib>` and calling `std::abs(-2.5)` silently truncates `-2.5` to `-2`! Always include `<cmath>` when working with floats.
- **Avoid `std::pow(x, 2)` for small integer powers:** `x * x` is faster and avoids general-purpose `pow` rounding overhead.
- **`std::lerp` extrapolates when `t` is outside `[0, 1]`:** `std::lerp(0.0, 10.0, 1.5)` returns `15.0`. If you want clamped interpolation, pass `std::clamp(t, 0.0, 1.0)`.
- **Domain errors return `NaN`:** `std::sqrt(-1.0)` does not throw an exception — it returns `NaN` and sets `FE_INVALID` (see [Complex, valarray, and fenv](/languages/cpp/stdlib/numerics/03-complex-valarray-and-fenv)).

---

## See also

- [Floats, bool, and char](/languages/cpp/basics/data-types/02-floats-bool-and-char) — IEEE 754 representation, `NaN`, and precision limits
- [Numbers and precision (`fmt`)](/languages/cpp/fmt/04-numbers-and-precision) — formatting floating-point output cleanly
- [Numeric algorithms (`<numeric>`)](/languages/cpp/stdlib/numerics/04-numeric-algorithms) — `std::midpoint`, `std::accumulate`, and `std::reduce`
- [Complex, valarray, and fenv](/languages/cpp/stdlib/numerics/03-complex-valarray-and-fenv) — complex math and IEEE 754 rounding flags

## Official reference

- [cppreference: Common mathematical functions (`<cmath>`)](https://cppreference.com/cpp/numeric/math)
- [cppreference: Mathematical special functions](https://cppreference.com/cpp/numeric/special_functions)
- [cppreference: Mathematical constants (`<numbers>`)](https://cppreference.com/cpp/numeric/constants)
- [cppreference: `std::lerp`](https://cppreference.com/cpp/numeric/lerp)
- [cppreference: `std::gcd`](https://cppreference.com/cpp/numeric/gcd)
- [cppreference: `std::clamp`](https://cppreference.com/cpp/algorithm/clamp)
