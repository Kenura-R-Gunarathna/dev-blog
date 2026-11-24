---
title: "Creating a vector and reading it"
date: 2026-11-09
description: "The common vector constructors, [] versus at(), front/back, and getting a raw pointer with data()."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Creating a vector and reading it

`std::vector<T>` (from `<vector>`) is C++'s default dynamic array: it stores elements contiguously in memory, resizes automatically, and cleans up its heap buffer when it leaves scope.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::vector&lt;<i>T</i>&gt; <i>v</i>{<i>a</i>, <i>b</i>, <i>c</i>};   /   std::vector&lt;<i>T</i>&gt; <i>v</i>(<i>n</i>, <i>val</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::vector&lt;<i>T</i>&gt; <i>v</i>(<i>first</i>, <i>last</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>[<i>i</i>]   /   <i>v</i>.at(<i>i</i>)   /   <i>v</i>.front()   /   <i>v</i>.back()   /   <i>v</i>.data()</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **List vs. fill construction** *(1)* — `{a, b, c}` initializes from explicit elements; `(n, val)` creates `n` copies of `val`.
- **Range construction** *(2)* — copies elements from any iterator pair `[first, last)`.
- **Element & buffer access** *(3)* — `v[i]` is unchecked `O(1)` access; `v.at(i)` bounds-checks and throws `std::out_of_range`; `front()`/`back()` access the ends; `data()` returns a raw `T*` to the contiguous buffer.

---

## Explanation

1. **Contiguous storage:** Every element sits directly next to the next in memory, making iteration cache-friendly and letting you pass `(v.data(), v.size())` straight to C APIs.
2. **Braces `{}` vs. parentheses `()`:** For numeric vectors like `std::vector<int>`, `{5, 0}` picks the `std::initializer_list` constructor (2 elements: `5` and `0`), while `(5, 0)` picks the count-and-value constructor (5 zeros).
3. **Reading and updating:** `v[i]`, `v.at(i)`, `front()`, and `back()` return references, so you can both read and overwrite elements in place.

---

## Examples

### 1. Ways to create a vector

Compare initializer lists `{...}`, fill constructors `(n, val)`, copies, and iterator ranges.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> a{1, 2, 3};                  // three values
    std::vector<int> b(5, 0);                     // five zeros
    std::vector<int> c{5, 0};                     // two values: 5 and 0
    std::vector<int> d(a);                        // a copy of a
    std::vector<int> e(a.begin() + 1, a.end());   // from a range of iterators

    fmt::print("a = {}\n", a);
    fmt::print("b = {}\n", b);
    fmt::print("c = {}\n", c);
    fmt::print("d = {}\n", d);
    fmt::print("e = {}\n", e);
}
```

</CppRun>

Output:

```text
a = [1, 2, 3]
b = [0, 0, 0, 0, 0]
c = [5, 0]
d = [1, 2, 3]
e = [2, 3]
```

### 2. Reading and updating elements

Read with `[]`, `front()`, `back()`, `size()`, and `empty()`, and mutate an element in place.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> a{1, 2, 3};

    fmt::print("a[0] = {}, front = {}, back = {}, size = {}, empty = {}\n",
               a[0], a.front(), a.back(), a.size(), a.empty());

    a[1] = 20;
    fmt::print("after update: {}\n", a);
}
```

</CppRun>

Output:

```text
a[0] = 1, front = 1, back = 3, size = 3, empty = false
after update: [1, 20, 3]
```

### 3. Getting a raw pointer with `data()`

`data()` exposes the underlying contiguous `T*` array for low-level or C-style APIs.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> a{1, 20, 3};

    int* raw = a.data();
    fmt::print("through data(): {}\n", raw[2]);
}
```

</CppRun>

Output:

```text
through data(): 3
```

---

## Notes & gotchas

- **Watch `{5, 0}` vs. `(5, 0)`:** Whenever `std::vector` has an `initializer_list` constructor, braces prefer it — `{5, 0}` has 2 elements, while `(5, 0)` has 5 zeros.
- **Never call `front()` or `back()` on an empty vector:** Both are undefined behavior when `v.empty()` is `true`.
- **`data()` on an empty vector:** `v.data()` is safe to call on an empty vector (it may return `nullptr` or a non-null pointer), but never dereference it.

---

## See also

- [Adding and removing elements](/languages/cpp/vector/02-adding-and-removing) — `push_back`, `emplace_back`, `insert`, and `erase`
- [Size, capacity and reserve](/languages/cpp/vector/03-size-and-capacity) — how growth and pre-allocation work
- [Vector pitfalls](/languages/cpp/vector/06-pitfalls) — `[]` vs. `at()` and reallocation invalidation

## Official reference

- [cppreference: `std::vector`](https://en.cppreference.com/cpp/container/vector)
- [cppreference: `vector` constructors](https://en.cppreference.com/cpp/container/vector/vector)
- [cppreference: `at`](https://en.cppreference.com/cpp/container/vector/at)
- [cppreference: `data`](https://en.cppreference.com/cpp/container/vector/data)
