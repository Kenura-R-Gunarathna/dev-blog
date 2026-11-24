---
title: "Numeric algorithms (<numeric>)"
date: 2026-11-24
description: "Fill sequences, fold ranges, compute prefix sums and dot products, and find overflow-safe midpoints with <numeric>: std::iota, accumulate, reduce, inclusive_scan, inner_product, and midpoint."
tags: [cpp, stdlib, numerics, numeric, algorithms]
lang: cpp
topic: stdlib
---

# Numeric algorithms (`<numeric>`)

`<numeric>` complements `<algorithm>` with mathematical range operations: filling ascending sequences (`std::iota`), folding ranges (`std::accumulate`, `std::reduce`), computing prefix sums (`std::inclusive_scan`), dot products (`std::inner_product`), and overflow-safe midpoints (`std::midpoint`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::iota(<i>first</i>, <i>last</i>, <i>value</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::accumulate(<i>first</i>, <i>last</i>, <i>init</i> [, <i>binary_op</i>]);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::reduce([<i>policy</i>,] <i>first</i>, <i>last</i> [, <i>init</i> [, <i>binary_op</i>]]);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::inclusive_scan([<i>policy</i>,] <i>first</i>, <i>last</i>, <i>d_first</i> [, <i>binary_op</i> [, <i>init</i>]]);</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::inner_product(<i>first1</i>, <i>last1</i>, <i>first2</i>, <i>init</i> [, <i>op1</i>, <i>op2</i>]);</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>std::midpoint(<i>a</i>, <i>b</i>)</code>
    <span class="syntax-num">(6) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::iota`** *(1)* — fills `[first, last)` with sequentially incrementing values starting from `value` (`++value` at each step).
- **`std::accumulate`** *(2)* — strict **left-to-right** fold starting from `init`. Defaults to `+`; accepts any binary operation (such as `std::multiplies<>{}` or a lambda).
- **`std::reduce`** *(3)* — like `accumulate`, but allowed to **reassociate and reorder** operations so it can be vectorized or run in parallel with an execution policy (e.g. `std::execution::par`).
- **`std::inclusive_scan`** *(4)* — writes the running prefix sum (or prefix fold) into `d_first`, **including** the current element at each position (unlike `std::exclusive_scan`, which excludes it).
- **`std::inner_product`** *(5)* — computes `init + (a[0]*b[0]) + (a[1]*b[1]) + ...` (the Euclidean dot product by default, or custom map-reduce with `op1` and `op2`).
- **`std::midpoint`** *(6)* — computes the midpoint of two integers, floats, or pointers **without overflow** (for integers, rounds toward `a`).

---

## Explanation

### `std::accumulate` vs. `std::reduce`
Both sum (or fold) a range, so why do both exist?
- **`std::accumulate`** is strictly sequential: `(((init + x0) + x1) + x2)`. That makes it safe for **non-commutative** or **non-associative** operations (like string concatenation or order-sensitive floating-point accumulation).
- **`std::reduce`** <span class="std-badge">since C++17</span> permits arbitrary grouping, e.g. `(x0 + x1) + (x2 + x3)`. That lets the compiler auto-vectorize or split the work across CPU threads — provided your operation is associative and commutative.

### Prefix sums & dot products
- **`std::inclusive_scan`** <span class="std-badge">since C++17</span> replaces legacy `std::partial_sum` with a parallel-friendly prefix scan. For `{1, 2, 3, 4}`, `inclusive_scan` produces `{1, 3, 6, 10}`.
- **`std::inner_product`** fuses element-wise multiplication and summation into a single pass with zero temporary vectors (and its C++17 parallel counterpart is `std::transform_reduce`).

### Overflow-safe `std::midpoint`
Computing `(a + b) / 2` overflows when `a` and `b` are large integers (the infamous binary-search midpoint bug). `std::midpoint(a, b)` <span class="std-badge">since C++20</span> handles signed integers, unsigned integers, floating-point numbers, and pointers safely with no overflow.

---

## Examples

### 1. `std::iota`, `std::accumulate`, and `std::reduce`

<CppRun>

```cpp
#include <functional>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> nums(5);
    std::iota(nums.begin(), nums.end(), 1); // {1, 2, 3, 4, 5}

    int sum = std::accumulate(nums.begin(), nums.end(), 0);
    int product = std::accumulate(nums.begin(), nums.end(), 1, std::multiplies<>{});
    int fast_sum = std::reduce(nums.begin(), nums.end(), 0);

    std::cout << "sum (accumulate) = " << sum << '\n';
    std::cout << "5!  (accumulate) = " << product << '\n';
    std::cout << "sum (reduce)     = " << fast_sum << '\n';
}
```

</CppRun>

Output:

```text
sum (accumulate) = 15
5!  (accumulate) = 120
sum (reduce)     = 15
```

### 2. Prefix sums with `std::inclusive_scan` and dot products with `std::inner_product`

<CppRun>

```cpp
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> daily = {3, 1, 4, 1, 5};
    std::vector<int> running(daily.size());

    std::inclusive_scan(daily.begin(), daily.end(), running.begin());

    std::cout << "running totals: ";
    for (int x : running) {
        std::cout << x << ' ';
    }
    std::cout << '\n';

    std::vector<double> weights = {0.2, 0.3, 0.5};
    std::vector<double> scores  = {80.0, 90.0, 100.0};

    // Pass 0.0 (double), not 0 (int), so the sum keeps fractional precision!
    double weighted = std::inner_product(
        weights.begin(), weights.end(), scores.begin(), 0.0
    );
    std::cout << "weighted score: " << weighted << '\n';
}
```

</CppRun>

Output:

```text
running totals: 3 4 8 9 14 
weighted score: 93
```

### 3. Overflow-safe averages with `std::midpoint` <span class="std-badge">since C++20</span>

<CppRun>

```cpp
#include <iostream>
#include <limits>
#include <numeric>

int main() {
    int a = std::numeric_limits<int>::max() - 2; // 2147483645
    int b = std::numeric_limits<int>::max();     // 2147483647

    // (a + b) / 2 would be signed integer overflow (UB)!
    std::cout << "midpoint(a, b) = " << std::midpoint(a, b) << '\n';

    // Odd distance rounds toward the first argument:
    std::cout << "midpoint(1, 4) = " << std::midpoint(1, 4) << '\n';
    std::cout << "midpoint(4, 1) = " << std::midpoint(4, 1) << '\n';
}
```

</CppRun>

Output:

```text
midpoint(a, b) = 2147483646
midpoint(1, 4) = 2
midpoint(4, 1) = 3
```

---

## Notes & gotchas

- **The `0` vs `0.0` accumulator trap:** `std::accumulate` and `std::inner_product` deduce the accumulator type from `init`. Passing `0` (an `int`) when summing a `std::vector<double>` silently truncates every step to `int`! Always pass `0.0` for `double` or `0LL` for `long long` when summing large `int`s.
- **Floating-point non-associativity in `std::reduce`:** Because floating-point addition is not strictly associative (`(a + b) + c != a + (b + c)`), `std::reduce` can differ in the last ULP from `std::accumulate`.
- **In-place scans are allowed:** `std::inclusive_scan(v.begin(), v.end(), v.begin())` works safely in-place without an extra buffer.

---

## See also

- [Vector algorithms](/languages/cpp/vector/04-algorithms) — sorting, searching, and transforming `std::vector`
- [Iterator loops](/languages/cpp/basics/loops/05-iterator-loops) — how `[first, last)` iterator pairs work
- [Lambdas and callbacks](/languages/cpp/basics/functions/03-lambdas-and-callbacks) — passing custom binary operations to `std::accumulate`
- [Math functions and constants (`<cmath>`, `<numbers>`)](/languages/cpp/stdlib/numerics/01-math-and-constants) — `std::gcd`, `std::lcm`, and `std::lerp`

## Official reference

- [cppreference: Numeric algorithms (`<numeric>`)](https://cppreference.com/cpp/header/numeric)
- [cppreference: `std::iota`](https://cppreference.com/cpp/algorithm/iota)
- [cppreference: `std::accumulate`](https://cppreference.com/cpp/algorithm/accumulate)
- [cppreference: `std::reduce`](https://cppreference.com/cpp/algorithm/reduce)
- [cppreference: `std::inclusive_scan`](https://cppreference.com/cpp/algorithm/inclusive_scan)
- [cppreference: `std::inner_product`](https://cppreference.com/cpp/algorithm/inner_product)
- [cppreference: `std::midpoint`](https://cppreference.com/cpp/numeric/midpoint)
