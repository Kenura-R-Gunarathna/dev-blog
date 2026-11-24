---
title: "Multidimensional views with std::mdspan"
date: 2026-11-24
description: "Index flat, cache-friendly memory like a true 2D or 3D array using C++23 std::mdspan and multidimensional operator[]."
tags: [cpp, modern-cpp, cpp23, mdspan, performance]
lang: cpp
topic: modern-cpp
---

# Multidimensional views with `std::mdspan` <span class="std-badge">since C++23</span>

`std::mdspan` (in `<mdspan>`) is a lightweight, non-owning multidimensional view over a flat, contiguous buffer. Paired with C++23's multidimensional `operator[]` (`view[r, c]`), it lets you index 2D matrices and 3D tensors cleanly while keeping all elements cache-friendly in a single allocation.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::mdspan <i>view</i>( <i>ptr</i>, <i>rows</i>, <i>cols</i> );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::mdspan&lt;<i>T</i>, std::dextents&lt;std::size_t, <i>Rank</i>&gt;, <i>Layout</i>&gt; <i>view</i>( <i>ptr</i>, <i>extents</i>... );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code><i>elem</i> = <i>view</i>[ <i>i</i>, <i>j</i> ]; &nbsp;// or view[z, y, x]</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **CTAD construction** *(1)* — deduces element type and dynamic extents automatically from a pointer and integer dimensions (2D, 3D, or higher).
- **Explicit layout policy** *(2)* — customize memory mapping with `std::layout_right` (row-major, default), `std::layout_left` (column-major for Fortran/BLAS), or `std::layout_stride` (arbitrary strides).
- **Multidimensional subscript** *(3)* — indexes directly with `view[r, c]` (C++23 allows multiple arguments inside `operator[]`); inspect dimensions via `view.extent(dim)`.

---

## Explanation

Representing a 2D matrix or 3D tensor in C++ used to mean choosing between two bad options:
- **`std::vector<std::vector<int>>`** allocates each row separately on the heap, scattering memory and causing CPU cache misses on every row hop.
- **A flat `std::vector<int>`** keeps memory contiguous, but forces manual `data[r * cols + c]` arithmetic everywhere — and before C++23, `operator[]` could only take a single argument.

`std::mdspan` owns nothing: it holds only a pointer and the dimension extents on the stack (zero heap allocations). Because the layout mapping is a template policy, you can even reinterpret the same buffer as row-major or column-major with zero copies.

---

## Examples

### 1. Flat memory with `m[r, c]` and `std::mdspan`

Store elements in a single contiguous `std::vector<int>`, define a C++23 multidimensional `operator[](r, c)` on your matrix class, and expose a non-owning `std::mdspan` view for generic algorithms:

<CppRun std="c++23">

```cpp
#include <cstddef>
#include <iostream>
#include <mdspan>
#include <type_traits>
#include <vector>

class Matrix2D {
    std::size_t rows_, cols_;
    std::vector<int> data_;
public:
    Matrix2D(std::size_t rows, std::size_t cols)
        : rows_(rows), cols_(cols), data_(rows * cols, 0) {}

    // C++23 multidimensional subscript operator
    int& operator[](std::size_t r, std::size_t c) {
        return data_[r * cols_ + c];
    }

    auto as_mdspan() const {
        return std::mdspan(data_.data(), rows_, cols_);
    }
};

template <typename T, typename Extents, typename Layout>
std::remove_const_t<T> sum_mdspan(std::mdspan<T, Extents, Layout> view) {
    std::remove_const_t<T> total = 0;
    for (std::size_t r = 0; r < view.extent(0); ++r) {
        for (std::size_t c = 0; c < view.extent(1); ++c) {
            total += view[r, c];
        }
    }
    return total;
}

int main() {
    Matrix2D mat(3, 4);
    for (std::size_t r = 0; r < 3; ++r) {
        for (std::size_t c = 0; c < 4; ++c) {
            mat[r, c] = static_cast<int>(r * 10 + c);
        }
    }

    auto view = mat.as_mdspan();
    std::cout << "shape: (" << view.extent(0) << " x " << view.extent(1) << ")\n";
    std::cout << "mat[1, 2] = " << mat[1, 2] << "\n";
    std::cout << "total sum = " << sum_mdspan(view) << "\n";
}
```

</CppRun>

Output:

```text
shape: (3 x 4)
mat[1, 2] = 12
total sum = 138
```

### 2. Row-major vs column-major layouts with zero copies

C and C++ lay out arrays in **row-major** order (`std::layout_right`, default), while Fortran, MATLAB, and BLAS expect **column-major** order (`std::layout_left`). `std::mdspan` lets you view the exact same buffer under either layout with zero copies:

<CppRun std="c++23">

```cpp
#include <cstddef>
#include <iostream>
#include <mdspan>
#include <type_traits>
#include <vector>

int main() {
    std::vector<int> buffer = {10, 20, 30, 40, 50, 60};

    // Row-major (C/C++ default): rows are contiguous -> [10, 20, 30] / [40, 50, 60]
    std::mdspan<int, std::dextents<std::size_t, 2>, std::layout_right> row_major(buffer.data(), 2, 3);

    // Column-major (Fortran/BLAS): columns are contiguous -> [10, 30, 50] / [20, 40, 60]
    std::mdspan<int, std::dextents<std::size_t, 2>, std::layout_left> col_major(buffer.data(), 2, 3);

    std::cout << "row_major[0, 1] = " << row_major[0, 1] << "\n";
    std::cout << "col_major[0, 1] = " << col_major[0, 1] << "\n";
}
```

</CppRun>

Output:

```text
row_major[0, 1] = 20
col_major[0, 1] = 30
```

### 3. Scaling up to 3D tensors

`std::mdspan` generalizes to any rank. Pass three extents and index with `[z, y, x]` instead of hand-writing `z * (H * W) + y * W + x`:

<CppRun std="c++23">

```cpp
#include <iostream>
#include <mdspan>
#include <numeric>
#include <vector>

int main() {
    // 2 x 3 x 4 = 24 contiguous elements: 1..24
    std::vector<int> data(24);
    std::iota(data.begin(), data.end(), 1);

    std::mdspan tensor(data.data(), 2, 3, 4);

    std::cout << "3D shape: (" << tensor.extent(0) << " x "
              << tensor.extent(1) << " x " << tensor.extent(2) << ")\n";
    std::cout << "tensor[0, 0, 0] = " << tensor[0, 0, 0] << "\n";
    std::cout << "tensor[1, 2, 3] = " << tensor[1, 2, 3] << "\n";
}
```

</CppRun>

Output:

```text
3D shape: (2 x 3 x 4)
tensor[0, 0, 0] = 1
tensor[1, 2, 3] = 24
```

---

## Notes & gotchas

- **`std::mdspan` is non-owning:** Just like `std::span` and `std::string_view`, the underlying `std::vector` or array must outlive the `std::mdspan` — if the vector reallocates or goes out of scope, the view dangles.
- **No bounds checking on `operator[]`:** Indexing past `extent(d)` is undefined behavior, so validate indices at boundaries when reading untrusted coordinates.
- **Use `std::layout_stride` for non-contiguous slices:** When stepping through RGB channels, sub-matrices, or interleaved audio, `std::layout_stride` lets you specify custom strides per dimension.
- **Mix compile-time and runtime extents:** If one dimension is known at compile time (e.g. 3D coordinates `(N x 3)`), `std::extents<std::size_t, std::dynamic_extent, 3>` lets the compiler optimize away multiplication by `3`.

---

## See also

- [`std::span`](/languages/cpp/modern-cpp/04-span) — 1D non-owning view over contiguous memory
- [Vectors of structs and 2D vectors](/languages/cpp/vector/05-vectors-of-structs-and-2d) — contrasting flat buffers with `vector<vector<T>>`
- [Cache-friendly lookups with `std::flat_map` and `std::flat_set`](/languages/cpp/modern-cpp/27-flat-containers) — another C++23 win for contiguous memory locality

## Official reference

- [cppreference: `std::mdspan`](https://en.cppreference.com/w/cpp/container/mdspan)
- [cppreference: `std::layout_right`](https://en.cppreference.com/w/cpp/container/mdspan/layout_right)
- [cppreference: `std::layout_left`](https://en.cppreference.com/w/cpp/container/mdspan/layout_left)
- [cppreference: Multidimensional subscript operator](https://en.cppreference.com/w/cpp/language/operators#Array_subscript_operator)
