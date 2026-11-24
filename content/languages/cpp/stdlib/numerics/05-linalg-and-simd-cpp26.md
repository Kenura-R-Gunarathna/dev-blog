---
title: "Linear algebra and SIMD (<linalg>, <simd>)"
date: 2026-11-24
description: "C++26 preview of <linalg> (BLAS-style linear algebra over std::mdspan) and <simd> (std::datapar::simd portable data-parallel vector types)."
tags: [cpp, stdlib, numerics, cpp26, linalg, simd]
lang: cpp
topic: stdlib
---

# Linear algebra and SIMD (`<linalg>`, `<simd>`) <span class="std-badge">since C++26</span>

C++26 brings two long-awaited high-performance numeric libraries into the standard: **`<linalg>`** (BLAS-style linear algebra algorithms operating directly on C++23 `std::mdspan` views) and **`<simd>`** (`std::datapar::simd`, portable data-parallel vector types that map cleanly to hardware SIMD registers).

> [!NOTE]
> Both `<linalg>` and `<simd>` are **C++26** additions still rolling out across standard libraries (not yet shipped in Apple Clang). The examples below use standard C++26 syntax so you can see how they fit together today.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::linalg::matrix_vector_product(<i>A</i>, <i>x</i>, <i>y</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++26</span></span>
  </div>
  <div class="syntax-row">
    <code>std::linalg::matrix_product(<i>A</i>, <i>B</i>, <i>C</i>);</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++26</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>At</i> = std::linalg::transposed(<i>A</i>); auto <i>sA</i> = std::linalg::scaled(<i>alpha</i>, <i>A</i>);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++26</span></span>
  </div>
  <div class="syntax-row">
    <code>std::datapar::simd&lt;<i>T</i>&gt; <i>v</i>(<i>ptr</i>, std::datapar::element_aligned);</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++26</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>mask</i> = (<i>v</i> &gt; 0.0f); auto <i>total</i> = std::datapar::reduce(<i>v</i>);</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++26</span></span>
  </div>
</div>

- **`matrix_vector_product`** *(1)* — computes $y = A x$ where `A` is a rank-2 `std::mdspan` and `x`, `y` are rank-1 `std::mdspan` views (BLAS `GEMV`).
- **`matrix_product`** *(2)* — computes $C = A B$ over rank-2 `std::mdspan` views (BLAS `GEMM`), with optional execution policies (`std::execution::par`).
- **Zero-copy view adapters** *(3)* — `transposed(A)`, `scaled(alpha, A)`, and `conjugated(A)` wrap an `mdspan` in a lightweight view without copying or allocating memory.
- **`std::datapar::simd<T>`** *(4)* — a fixed-width data-parallel vector holding `v.size()` lanes of `T` (chosen for the target CPU's native vector width: SSE, AVX2, AVX-512, or ARM NEON).
- **Masked & horizontal ops** *(5)* — comparisons return a `simd_mask` for branchless lane selection; `reduce` folds all lanes into a single scalar.

---

## Explanation

### `<linalg>`: BLAS over `std::mdspan`
For decades, C++ developers had to call C/Fortran BLAS (`dgemm_`, raw pointers, leading dimensions, transpose flags `'T'`/`'N'`) or pull in third-party libraries for basic linear algebra.

`<linalg>` (standardized from P1673) builds directly on C++23 [`std::mdspan`](/languages/cpp/modern-cpp/25-mdspan):
- **No owning matrix type:** `<linalg>` works on any contiguous or strided buffer you wrap in `std::mdspan` (`std::vector`, `std::array`, custom arena buffers).
- **Composable, zero-copy adapters:** Instead of passing magic char flags like `'T'`, you pass `std::linalg::transposed(A)` or `std::linalg::scaled(2.0, A)`.
- **Full BLAS 1/2/3 coverage:** `dot`, `vector_two_norm`, `add`, `scale`, `matrix_vector_product`, `matrix_product`, `triangular_matrix_vector_solve`, and symmetric/Hermitian variants.

### `<simd>`: Portable data-parallel types
Writing raw intrinsics (`_mm256_fmadd_ps` for x86 AVX2, `vfmaq_f32` for ARM NEON) locks code to one CPU architecture, while relying purely on compiler auto-vectorization can be fragile.

`<simd>` (standardized from P1928) gives you a portable, value-semantic vector type **`std::datapar::simd<T>`**:
- Arithmetic (`a + b`, `a * b`) and `<cmath>` calls (`std::sqrt(v)`) operate across all lanes in parallel using a single hardware instruction.
- The lane count `std::datapar::simd<float>::size()` automatically adapts to the compilation target (e.g. 4 on NEON/SSE, 8 on AVX2, 16 on AVX-512).
- `std::datapar::simd_mask` enables branchless lane masking without scalar fallbacks.

---

## Examples

### 1. Matrix-vector and matrix-matrix multiplication with `<linalg>` <span class="std-badge">since C++26</span>

```cpp
#include <array>
#include <iostream>
#include <linalg>
#include <mdspan>

int main() {
    // 2x3 matrix A (row-major)
    std::array<double, 6> a_data = {
        1.0, 2.0, 3.0,
        4.0, 5.0, 6.0
    };
    std::array<double, 3> x_data = {1.0, 0.5, -1.0};
    std::array<double, 2> y_data = {0.0, 0.0};

    std::mdspan A(a_data.data(), 2, 3);
    std::mdspan x(x_data.data(), 3);
    std::mdspan y(y_data.data(), 2);

    // y = A * x
    std::linalg::matrix_vector_product(A, x, y);

    std::cout << "y = [" << y[0] << ", " << y[1] << "]\n";
}
```

Output:

```text
y = [-1, 0.5]
```

### 2. Zero-copy `transposed` and `scaled` views with `<linalg>` <span class="std-badge">since C++26</span>

Compute $C = 2.0 \cdot A^T A$ without allocating a temporary transposed matrix:

```cpp
#include <array>
#include <iostream>
#include <linalg>
#include <mdspan>

int main() {
    std::array<double, 4> a_data = {1.0, 2.0, 3.0, 4.0};
    std::array<double, 4> c_data = {};

    std::mdspan A(a_data.data(), 2, 2);
    std::mdspan C(c_data.data(), 2, 2);

    // Zero-copy adapters compose directly in the call
    auto At = std::linalg::transposed(A);
    std::linalg::matrix_product(std::linalg::scaled(2.0, At), A, C);

    for (std::size_t r = 0; r < C.extent(0); ++r) {
        std::cout << C[r, 0] << ' ' << C[r, 1] << '\n';
    }
}
```

Output:

```text
20 28
28 40
```

### 3. Portable vectorized loop with `<simd>` (`std::datapar::simd`) <span class="std-badge">since C++26</span>

Scale and accumulate a float array using native hardware SIMD lanes, with a clean scalar tail loop for remaining elements:

```cpp
#include <cstddef>
#include <iostream>
#include <simd>
#include <vector>

float dot_simd(const std::vector<float>& a, const std::vector<float>& b) {
    using V = std::datapar::simd<float>;
    constexpr std::size_t width = V::size();

    V acc(0.0f);
    std::size_t i = 0;

    // Process `width` floats per iteration in hardware vector registers
    for (; i + width <= a.size(); i += width) {
        V va(a.data() + i, std::datapar::element_aligned);
        V vb(b.data() + i, std::datapar::element_aligned);
        acc += va * vb;
    }

    float total = std::datapar::reduce(acc);

    // Handle remaining tail elements
    for (; i < a.size(); ++i) {
        total += a[i] * b[i];
    }
    return total;
}

int main() {
    std::vector<float> a = {1, 2, 3, 4, 5, 6, 7, 8, 9};
    std::vector<float> b = {9, 8, 7, 6, 5, 4, 3, 2, 1};

    std::cout << "dot = " << dot_simd(a, b) << '\n';
}
```

Output:

```text
dot = 165
```

---

## Notes & gotchas

- **Compiler availability:** Because `<linalg>` and `<simd>` are C++26 features, check your standard library version before enabling them in production. Meanwhile, Kokkos maintains the reference implementation of `<linalg>` (`stdlinalg`), and GCC ships a pre-standard `<experimental/simd>` implementation.
- **Namespace evolution in `<simd>`:** During C++26 standardization, the data-parallel types were specified in `std::datapar` (`std::datapar::simd<T>`) and refined in late C++26 papers (`std::simd::vec<T>`). Always check your compiler's C++26 release notes for the exact alias it ships.
- **SIMD width is target-dependent:** Never hardcode `4` or `8` for `simd<float>::size()`. Always query `V::size()` at compile time and include a tail loop (or pad your buffer) for arrays whose length isn't a multiple of `V::size()`.
- **Layout matters in `<linalg>`:** `std::mdspan` defaults to row-major (`std::layout_right`), whereas Fortran/BLAS libraries expect column-major (`std::layout_left`). `<linalg>` handles both layouts cleanly, and matching your memory layout to access order keeps cache performance high.

---

## See also

- [Multidimensional views with `std::mdspan`](/languages/cpp/modern-cpp/25-mdspan) — the C++23 view type that powers `<linalg>`
- [Numeric algorithms (`<numeric>`)](/languages/cpp/stdlib/numerics/04-numeric-algorithms) — `std::inner_product`, `std::reduce`, and `std::inclusive_scan`
- [Complex, valarray, and fenv](/languages/cpp/stdlib/numerics/03-complex-valarray-and-fenv) — earlier element-wise math with `std::valarray`

## Official reference

- [cppreference: Numerics library](https://cppreference.com/cpp/numeric)
- [cppreference: Linear algebra (`<linalg>`)](https://cppreference.com/cpp/header/linalg)
- [cppreference: Data-parallel types (`<simd>`)](https://cppreference.com/cpp/numeric/simd)
- [cppreference: `std::mdspan`](https://cppreference.com/cpp/container/mdspan)
