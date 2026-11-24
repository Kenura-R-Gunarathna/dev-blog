---
title: "Size, capacity and reserve"
date: 2026-11-09
description: "How a vector's buffer grows, why push_back is cheap, and when to use reserve, shrink_to_fit and resize."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Size, capacity and reserve

A `std::vector` tracks two distinct counts: **`size()`** (how many live elements it holds) and **`capacity()`** (how many elements fit in its current buffer before reallocating). Knowing how they interact lets you eliminate needless allocations with `reserve`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>v</i>.size()   /   <i>v</i>.capacity()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.reserve(<i>n</i>);   /   <i>v</i>.shrink_to_fit();</code>
    <span class="syntax-num">(2) <span class="std-badge">shrink_to_fit since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.resize(<i>n</i>);   /   <i>v</i>.resize(<i>n</i>, <i>val</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`size()` / `capacity()`** *(1)* — live element count vs. allocated buffer slots (`size() <= capacity()` always holds).
- **`reserve(n)` / `shrink_to_fit()`** *(2)* — adjusts **capacity only** without changing `size()`. `reserve(n)` guarantees room for at least `n` elements; `shrink_to_fit()` requests releasing excess buffer space.
- **`resize(n)`** *(3)* — changes **`size()`** to `n` by appending default-initialized (or `val`) elements, or destroying trailing elements.

---

## Explanation

1. **Geometric growth:** When `push_back` fills `capacity()`, the vector allocates a larger buffer (typically 1.5x or 2x), moves all elements over, and frees the old buffer. Because reallocations happen exponentially less often, `push_back` stays amortized `O(1)`.
2. **`reserve` avoids repeated reallocations:** When you know roughly how many items you'll push, `v.reserve(n)` does one upfront allocation and keeps pointers/iterators valid while `size() <= n`.
3. **`reserve` vs. `resize`:** `reserve(100)` leaves `size() == 0` (you must still `push_back`, not index `v[0]`). `resize(100)` actually constructs 100 elements so `v[0]`..`v[99]` are immediately valid.

---

## Examples

### 1. Watching capacity grow

Log each reallocation as 40 elements are pushed into an empty vector.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> v;
    std::size_t last = v.capacity();
    fmt::print("start: size = {}, capacity = {}\n", v.size(), v.capacity());

    // print each time the vector allocates a larger buffer
    for (int i = 0; i < 40; ++i) {
        v.push_back(i);
        if (v.capacity() != last) {
            last = v.capacity();
            fmt::print("size {:>2} -> capacity grew to {}\n", v.size(), last);
        }
    }
}
```

</CppRun>

Output:

```text
start: size = 0, capacity = 0
size  1 -> capacity grew to 1
size  2 -> capacity grew to 2
size  3 -> capacity grew to 4
size  5 -> capacity grew to 8
size  9 -> capacity grew to 16
size 17 -> capacity grew to 32
size 33 -> capacity grew to 64
```

### 2. Pre-allocating with `reserve` and freeing spare room

Call `reserve(100)` once up front, then `shrink_to_fit()` to release unused capacity.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> w;
    w.reserve(100);                   // one allocation up front
    for (int i = 0; i < 40; ++i) {
        w.push_back(i);
    }
    fmt::print("reserved:      size = {}, capacity = {}\n", w.size(), w.capacity());

    w.shrink_to_fit();                // request releasing the spare room
    fmt::print("shrink_to_fit: size = {}, capacity = {}\n", w.size(), w.capacity());
}
```

</CppRun>

Output:

```text
reserved:      size = 40, capacity = 100
shrink_to_fit: size = 40, capacity = 40
```

### 3. Changing element count with `resize`

`resize` pads with zeros when growing and drops trailing elements when shrinking.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};

    v.resize(6);                      // pads with zeros
    fmt::print("grow:   {}\n", v);

    v.resize(2);                      // drops the tail
    fmt::print("shrink: {}\n", v);
}
```

</CppRun>

Output:

```text
grow:   [1, 2, 3, 0, 0, 0]
shrink: [1, 2]
```

---

## Notes & gotchas

- **Growth factor is implementation-defined:** libstdc++ and libc++ double capacity (`1, 2, 4, 8, ...`), while MSVC grows by 1.5x. Never rely on an exact capacity number unless you called `reserve`.
- **Don't call `reserve(size + 1)` inside a loop:** Doing so defeats geometric growth and turns `n` pushes into `O(n²)` copying!
- **`shrink_to_fit()` is non-binding:** It is a *request* that implementations almost always honor, though the standard does not strictly require `capacity() == size()` afterward.

---

## See also

- [Adding and removing elements](/languages/cpp/vector/02-adding-and-removing) — `push_back`, `emplace_back`, and `clear`
- [Vector pitfalls](/languages/cpp/vector/06-pitfalls) — using `reserve` to prevent dangling references
- [Stack vs. heap](/languages/cpp/basics/memory/01-stack-vs-heap) — why `std::vector` keeps its buffer on the heap

## Official reference

- [cppreference: `capacity`](https://en.cppreference.com/cpp/container/vector/capacity)
- [cppreference: `reserve`](https://en.cppreference.com/cpp/container/vector/reserve)
- [cppreference: `shrink_to_fit`](https://en.cppreference.com/cpp/container/vector/shrink_to_fit)
- [cppreference: `resize`](https://en.cppreference.com/cpp/container/vector/resize)
