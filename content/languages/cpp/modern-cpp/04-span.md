---
title: "std::span: a safe view over contiguous memory"
date: 2026-11-24
description: "Accepting std::vector, std::array, and raw C arrays with a single zero-copy function parameter using C++20 std::span."
tags: [cpp, modern-cpp, cpp20, span]
lang: cpp
topic: modern-cpp
---

# `std::span`: a safe view over contiguous memory <span class="std-badge">since C++20</span>

A lightweight, non-owning **pointer + length** view over any contiguous sequence of elements (`std::vector`, `std::array`, raw C arrays, or sub-slices). It lets one function accept all of them with zero copies and full `.size()` safety.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::span&lt;<i>T</i>&gt; <i>s</i> = <i>contiguous-range</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::span&lt;<i>T</i>, <i>Extent</i>&gt; <i>s</i> = <i>fixed-array</i>;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.subspan(<i>offset</i>, <i>count</i>) / <i>s</i>.first(<i>n</i>) / <i>s</i>.last(<i>n</i>)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Dynamic-extent span** — stores a `T*` pointer and a `std::size_t` length (16 bytes on 64-bit). Use `std::span<const T>` for read-only parameters.
- **(2) Static-extent span** — encodes a compile-time size `Extent` (storing only a pointer, 8 bytes) when a function requires an exact length.
- **(3) Zero-copy slicing** — returns a new `std::span` pointing to a sub-range using simple pointer arithmetic, with zero heap allocations.

---

## Explanation

Before C++20, writing a function that sums a sequence of integers forced an awkward choice:
- Take `const std::vector<int>&` — safe, but callers with a `std::array`, raw C array, or sub-slice had to copy into a temporary `std::vector`.
- Take `(const int* data, std::size_t size)` — flexible, but error-prone and loses range-for iteration.

`std::span` (standardized from `gsl::span` / `llvm::ArrayRef` in `<span>`) unifies both worlds. Pass it **by value** — it is just two machine words — and it automatically binds to `std::vector`, `std::array`, and raw C arrays while deducing the size for you.

---

## Examples

### 1. The old way: awkward overloads or unsafe raw pointers

Without `std::span`, supporting both `std::vector` and C arrays meant maintaining separate overloads and manually calculating `sizeof(raw_arr) / sizeof(raw_arr[0])`.

<CppRun>

```cpp
#include <cstddef>
#include <iostream>
#include <numeric>
#include <vector>

// Overload 1: only works for std::vector
int compute_sum(const std::vector<int>& vec) {
    return std::accumulate(vec.begin(), vec.end(), 0);
}

// Overload 2: C-style pointer + manual size
int compute_sum(const int* data, std::size_t size) {
    int sum = 0;
    for (std::size_t i = 0; i < size; ++i) {
        sum += data[i];
    }
    return sum;
}

int main() {
    std::vector<int> vec = {10, 20, 30, 40, 50};
    int raw_arr[] = {1, 2, 3, 4, 5};

    std::cout << "vector sum: " << compute_sum(vec) << "\n";
    std::cout << "raw array sum: "
              << compute_sum(raw_arr, sizeof(raw_arr) / sizeof(raw_arr[0])) << "\n";
}
```

</CppRun>

Output:

```text
vector sum: 150
raw array sum: 15
```

### 2. The C++20 way: one function for every contiguous container

A single `std::span<const int>` parameter accepts `std::vector`, `std::array`, and raw C arrays seamlessly.

<CppRun>

```cpp
#include <array>
#include <iostream>
#include <numeric>
#include <span>
#include <vector>

// One function accepts vector, std::array, C-arrays, and sub-slices!
int compute_sum(std::span<const int> data) {
    return std::accumulate(data.begin(), data.end(), 0);
}

int main() {
    std::vector<int> vec = {10, 20, 30, 40, 50};
    std::array<int, 4> std_arr = {100, 200, 300, 400};
    int raw_arr[] = {1, 2, 3, 4, 5};

    std::cout << "vector:    " << compute_sum(vec) << "\n";
    std::cout << "std::array:" << " " << compute_sum(std_arr) << "\n";
    std::cout << "raw array: " << compute_sum(raw_arr) << "\n";
}
```

</CppRun>

Output:

```text
vector:    150
std::array: 1000
raw array: 15
```

### 3. Zero-copy slicing with `.subspan()`, `.first()`, and `.last()`

Slice any window of a buffer in O(1) time without allocating a temporary container.

<CppRun>

```cpp
#include <iostream>
#include <numeric>
#include <span>
#include <vector>

int compute_sum(std::span<const int> data) {
    return std::accumulate(data.begin(), data.end(), 0);
}

int main() {
    std::vector<int> vec = {10, 20, 30, 40, 50};

    std::span<const int> view = vec;
    auto middle = view.subspan(1, 3); // {20, 30, 40} — zero allocations!
    auto head   = view.first(2);      // {10, 20}
    auto tail   = view.last(2);       // {40, 50}

    std::cout << "middle sum: " << compute_sum(middle) << "\n";
    std::cout << "head sum:   " << compute_sum(head) << "\n";
    std::cout << "tail sum:   " << compute_sum(tail) << "\n";
}
```

</CppRun>

Output:

```text
middle sum: 90
head sum:   30
tail sum:   90
```

---

## Notes & gotchas

- **Non-owning — watch lifetimes:** Just like `std::string_view`, `std::span` does not own its memory. Never return a `std::span` to a local `std::vector`, and remember that growing a `std::vector` (`push_back`) can reallocate and invalidate existing spans.
- **Pass by value:** Write `std::span<const int> data`, not `const std::span<const int>& data`. It is only 16 bytes and passes cleanly in CPU registers.
- **Shallow `const`:** `const std::span<int>` still lets you modify the pointed-to elements (like `int* const`). Put `const` *inside* the angle brackets — `std::span<const int>` — for read-only access.
- **Contiguous memory only:** Works with `std::vector`, `std::array`, C arrays, and `std::string`, but not non-contiguous containers like `std::list` or `std::deque`.

---

## See also

- [`std::string` and `std::string_view`](/languages/cpp/modern-cpp/14-string-and-string-view) — the string-specific non-owning view counterpart
- [`std::mdspan`](/languages/cpp/modern-cpp/25-mdspan) — C++23 multidimensional non-owning views
- [Creating and accessing vectors](/languages/cpp/vector/01-creating-and-access) — owning contiguous sequences

## Official reference

- [`std::span` (cppreference)](https://en.cppreference.com/w/cpp/container/span)
- [`std::span::subspan` (cppreference)](https://en.cppreference.com/w/cpp/container/span/subspan)
