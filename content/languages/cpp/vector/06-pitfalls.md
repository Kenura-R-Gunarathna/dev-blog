---
title: "Vector pitfalls"
date: 2026-11-09
description: "Unchecked [] versus at(), pointers and references going stale when a vector grows, and how reserve prevents it."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Vector pitfalls

`std::vector` is hard to beat as a default container, but two traps catch almost everyone at least once: **unchecked out-of-bounds indexing** with `[]`, and **dangling pointers/references/iterators** after a reallocation.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>v</i>.at(<i>i</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.reserve(<i>expected_count</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`v.at(i)`** *(1)* — bounds-checked element access; throws `std::out_of_range` instead of causing undefined behavior when `i >= v.size()`.
- **`v.reserve(expected_count)`** *(2)* — pre-allocates buffer capacity so subsequent `push_back`s do not reallocate or invalidate pointers/references/iterators while `size() <= capacity()`.

---

## Explanation

1. **`[]` vs. `at()`:** `v[i]` skips bounds checks for maximum speed, so accessing past `v.size()` is undefined behavior. Reach for `v.at(i)` whenever `i` comes from external or untrusted input.
2. **Why references dangle on growth:** When `push_back` exceeds `capacity()`, the vector allocates a new buffer, moves every element into it, and frees the old buffer — immediately invalidating every pointer, reference, and iterator to the old elements.
3. **Three safe habits:**
   - Take references/iterators **after** the vector finishes growing.
   - Call **`reserve(n)`** up front when you know the upper bound.
   - Store integer **indices** (`std::size_t`) instead of pointers/references when the vector may still grow.

---

## Examples

### 1. Unchecked indexing: `[]` vs. `at()`

`v.at(10)` catches an invalid index cleanly by throwing `std::out_of_range`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};

    try {
        v.at(10) = 1;                 // checked: throws
    } catch (const std::out_of_range&) {
        fmt::print("at(10) threw out_of_range\n");
    }
}
```

</CppRun>

Output:

```text
at(10) threw out_of_range
```

### 2. Dangling pointers and references when a vector grows

Growing past capacity moves the buffer to a new address (here we only compare addresses without dereferencing):

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> grows{1, 2, 3};
    const int* before = grows.data();

    for (int i = 0; i < 100; ++i) {
        grows.push_back(i);
    }

    fmt::print("buffer moved while growing: {}\n", before != grows.data());
}
```

</CppRun>

Output:

```text
buffer moved while growing: true
```

Avoid holding onto a reference across `push_back`:

```cpp
std::vector<int> v{1, 2, 3};
int& first = v[0];
v.push_back(4);       // may reallocate and free the old buffer
first = 99;           // undefined behaviour: first is now dangling
```

### 3. Preventing reallocation with `reserve`

Pre-allocating with `reserve(200)` keeps the buffer at the same address across 100 pushes.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> steady;
    steady.reserve(200);
    steady.push_back(1);
    const int* first = steady.data();

    for (int i = 0; i < 100; ++i) {
        steady.push_back(i);
    }

    fmt::print("buffer moved after reserve(200): {}\n", first != steady.data());
}
```

</CppRun>

Output:

```text
buffer moved after reserve(200): false
```

---

## Notes & gotchas

- **Even `v.push_back(v[0])` can be tricky:** Standard `push_back` handles self-insertion safely, but `emplace_back` or holding a separate reference `const T& x = v[0]` across `push_back` can dangle on reallocation.
- **`insert` and `erase` invalidate iterators from the point of modification onward:** Even without reallocation, shifting elements invalidates references/iterators at and after the inserted or erased position.
- **Watch out for `std::vector<bool>`:** `std::vector<bool>` is a bit-packed specialization whose `operator[]` returns a proxy object rather than a real `bool&` — use `std::vector<uint8_t>` or `std::deque<bool>` if you need real references or `.data()`.

---

## See also

- [Size, capacity and reserve](/languages/cpp/vector/03-size-and-capacity) — how geometric growth and `reserve` work
- [Creating a vector and reading it](/languages/cpp/vector/01-creating-and-access) — constructors, `[]`, `at()`, and `data()`
- [Pointers and lifetimes](/languages/cpp/basics/memory/02-pointers-and-lifetimes) — understanding dangling pointers in general

## Official reference

- [cppreference: `at`](https://en.cppreference.com/cpp/container/vector/at)
- [cppreference: `reserve`](https://en.cppreference.com/cpp/container/vector/reserve)
- [cppreference: Iterator invalidation (`std::vector`)](https://en.cppreference.com/cpp/container/vector)
