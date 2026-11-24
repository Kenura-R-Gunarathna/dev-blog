---
title: "Range-based for loops"
date: 2026-11-24
description: "Replace manual index and iterator boilerplate with range-based for loops, know when to use auto vs const auto& vs auto&, and use C++20 init-statements."
tags: [cpp, modern-cpp, loops, ranges]
lang: cpp
topic: modern-cpp
---

# Range-based `for` loops <span class="std-badge">since C++11</span>

Concise loop syntax for visiting every element of a container, array, or view — with zero index/iterator boilerplate, identical performance to a raw pointer walk, and C++20 scoped init-statements.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( <i>range-declaration</i> : <i>range-expression</i> ) <i>statement</i></code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>for ( <i>init-statement</i>; <i>range-declaration</i> : <i>range-expression</i> ) <i>statement</i></code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`range-declaration`** — declares the loop variable bound to each element (`auto x` to copy, `const auto& x` to read without copying, `auto& x` to mutate in place).
- **`range-expression`** — any array, standard container, or range providing `begin()` and `end()`.
- **`init-statement`** *(2)* — an optional C++20 declaration scoped strictly to the loop (e.g., an index counter `int idx = 0;` or a temporary container `auto evens = make_evens();`).

---

## Explanation

In C and pre-C++11 code, iterating a collection meant tracking lengths, dodging off-by-one `i <= length` bugs, or spelling out verbose types like `std::vector<std::string>::const_iterator`.

A range-based `for` loop lowers directly to a `begin()`-to-`end()` loop with zero runtime overhead. Pick the loop variable form based on what you need:

| Loop form | What it does | When to use it |
|---|---|---|
| `for (auto x : items)` | **Copies** each element into `x` | Cheap primitives (`int`, `char`, `double`) |
| `for (const auto& x : items)` | **Read-only reference** (zero copies) | Larger objects (`std::string`, structs, vectors) |
| `for (auto& x : items)` | **Mutable reference** (edits original) | Modifying elements in place |

---

## Examples

### 1. Index loops vs range-based `for`

Compare a C-style pointer + length loop against a modern range-based `for` loop — no length argument, no index variable, and no off-by-one risk.

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>
#include <vector>

// Old C-style way: raw pointer + manual length + index variable
int sum_old(const int* arr, std::size_t length) {
    int total = 0;
    for (std::size_t i = 0; i < length; ++i) {
        total += arr[i];
    }
    return total;
}

// Modern C++ way: zero index boilerplate
int sum_modern(const std::vector<int>& vec) {
    int total = 0;
    for (int x : vec) {
        total += x;
    }
    return total;
}

int main() {
    std::vector<int> numbers = {10, 20, 30, 40};

    fmt::print("sum_old    = {}\n", sum_old(numbers.data(), numbers.size()));
    fmt::print("sum_modern = {}\n", sum_modern(numbers));
}
```

</CppRun>

Output:

```text
sum_old    = 100
sum_modern = 100
```

### 2. The three forms: `auto`, `const auto&`, and `auto&`

Use `auto&` to double elements in place and `const auto&` to read strings without making a copy on every iteration.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <string>
#include <vector>

int main() {
    // 1. Modify elements in place with auto&
    std::vector<int> nums = {1, 2, 3, 4};
    for (auto& x : nums) {
        x *= 2;
    }
    fmt::print("doubled: {}\n", nums);

    // 2. Read strings without copying using const auto&
    // (Replaces `for (std::vector<std::string>::const_iterator it = ...)`!)
    std::vector<std::string> words = {"Learn", "C++20", "From", "C"};
    std::string joined;
    for (const auto& w : words) {
        if (!joined.empty()) joined += ' ';
        joined += w;
    }
    fmt::print("joined:  {}\n", joined);
}
```

</CppRun>

Output:

```text
doubled: [2, 4, 6, 8]
joined:  Learn C++20 From C
```

### 3. C++20 init-statements inside range-`for`

Declare a temporary container or an index counter right inside the `for` header so its lifetime ends cleanly when the loop finishes.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

std::vector<int> make_evens() {
    return {2, 4, 6, 8, 10};
}

int main() {
    // 1. Container `evens` lives only for this loop, then destroys automatically
    int total = 0;
    for (auto evens = make_evens(); int n : evens) {
        total += n;
    }
    fmt::print("sum of evens = {}\n", total);

    // 2. Scoped index counter alongside range-for
    std::vector<std::string> langs = {"C", "C++11", "C++20"};
    for (int idx = 0; const auto& lang : langs) {
        fmt::print("  [{}] {}\n", idx++, lang);
    }
}
```

</CppRun>

Output:

```text
sum of evens = 30
  [0] C
  [1] C++11
  [2] C++20
```

---

## Notes & gotchas

- **Don't resize the container while iterating:** Calling `push_back()` or `erase()` inside a range-based `for` loop can invalidate the hidden `begin()`/`end()` iterators and cause undefined behavior.
- **Chained temporaries before C++23** <span class="std-badge">fixed in C++23</span>: Writing `for (auto& x : make_obj().items())` was undefined behavior in C++11–C++20 because the temporary `make_obj()` died before the loop started. C++20 init-statements (`for (auto obj = make_obj(); auto& x : obj.items())`) avoid this, and C++23 extended temporary lifetimes in range-`for` headers.
- **Proxy containers like `std::vector<bool>`:** `auto&` fails to bind to proxy references returned by `std::vector<bool>`; use `auto&&` when writing generic loops that might encounter proxy iterators.

---

## See also

- [Range-based `for` basics](/languages/cpp/basics/loops/02-range-based-for) — fundamentals of iterating arrays and STL containers
- [Structured bindings in loops](/languages/cpp/basics/loops/03-structured-bindings-in-loops) — unpacking `for (const auto& [key, val] : map)`
- [Ranges and views](/languages/cpp/modern-cpp/03-ranges-and-views) — pairing range-`for` with lazy `std::views` pipelines

## Official reference

- [Range-based for loop](https://en.cppreference.com/w/cpp/language/range-for)
