---
title: "The range-based for loop"
date: 2026-11-09
description: "Looping cleanly over containers, arrays, and braced lists — by value, by reference, and by const reference."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# The range-based `for` loop

Visits every element of a container, plain array, or braced list without manual index arithmetic or off-by-one bugs. Your main choice in the loop header is whether to bind each element by value (`auto`), by reference (`auto&`), or by `const` reference (`const auto&`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( <i>range-declaration</i> : <i>range-expression</i> ) <i>statement</i> <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for ( <i>init-statement</i> <i>range-declaration</i> : <i>range-expression</i> ) <i>statement</i> <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`range-declaration`** — declares the loop variable bound to each element:
  - `T x` / `auto x` — **copies** each element (best for cheap primitives like `int`, `double`).
  - `T& x` / `auto& x` — binds **by reference** so you can modify elements in place.
  - `const T& x` / `const auto& x` — binds **read-only without copying** (default for `std::string`, structs, containers).
- **`range-expression`** — any container providing `begin()`/`end()`, a C-style array of known size, a braced initializer list `{1.5, 2.5, 3.5}`, or a C++20 range/view.
- **`init-statement`** *(2)* — optional statement (such as a loop counter `int i = 0;`) scoped to the loop.
- **`statement`** — the loop body executed once per element.

---

## Explanation

Under the hood, the compiler lowers `for (auto& x : range)` into an iterator loop:
1. Evaluate `range-expression` **once** and store a hidden reference to it.
2. Obtain `begin` and `end` iterators (or array bounds for plain arrays).
3. On each pass, while `begin != end`, bind `range-declaration` to `*begin`, execute `statement`, and advance `++begin`.

Because `begin` and `end` are cached up front, you never accidentally recompute `.size()` or miswrite `<` vs. `<=`.

---

## Examples

### 1. Copy vs. reference

`int x` copies each element (leaving `v` unchanged), whereas `int& x` binds directly to each element inside `v` so mutations persist.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};

    for (int x : v) { x *= 10; }    // x is a copy
    fmt::print("after the copy loop:      {}\n", v);

    for (int& x : v) { x *= 10; }   // x is the element itself
    fmt::print("after the reference loop: {}\n", v);
}
```

</CppRun>

Output:

```text
after the copy loop:      [1, 2, 3]
after the reference loop: [10, 20, 30]
```

### 2. Reading larger elements without copying

Use `const auto&` for types like `std::string` or structs to avoid copying every element while preventing accidental mutation.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> names{"BTC", "ETH", "SOL"};

    for (const auto& n : names) {
        fmt::print("{} ", n);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
BTC ETH SOL 
```

### 3. Plain arrays and braced lists

Range-based `for` works seamlessly on fixed-size C-style arrays and inline braced lists as well as standard containers.

<CppRun>

```cpp
#include <fmt/core.h>
#include <initializer_list>

int main() {
    int arr[] = {4, 5, 6};
    for (int x : arr) {
        fmt::print("{} ", x);
    }
    fmt::print("\n");

    for (double d : {1.5, 2.5, 3.5}) {
        fmt::print("{} ", d);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
4 5 6 
1.5 2.5 3.5 
```

---

## Notes & gotchas

- **Do not insert or erase elements while iterating:** Resizing or erasing from a container inside a range-based `for` invalidates the hidden `begin`/`end` iterators (undefined behavior). Use an explicit iterator loop or `std::erase_if` instead.
- **Temporary lifetime hazard** <span class="std-badge">fixed in C++23</span>: Before C++23, chained temporaries in `range-expression` (like `for (auto x : get_obj().items())`) could destroy the temporary `get_obj()` before the loop started, leaving dangling references. C++23 extended temporary lifetimes across the whole loop.
- **Arrays decayed to pointers don't work:** A plain array passed to a function as `int*` loses its length and cannot be used in a range-based `for`; pass `std::span<int>` (C++20) instead.

---

## See also

- [Structured bindings in loops](/languages/cpp/basics/loops/03-structured-bindings-in-loops) — unpacking `std::map` pairs and adding C++20 counters
- [Iterator loops and `std::for_each`](/languages/cpp/basics/loops/05-iterator-loops) — what runs under the hood, plus safe element erasure
- [Loops over ranges and views](/languages/cpp/basics/loops/06-ranges-and-views) — lazy filtering, transforming, and reversing with `|`

## Official reference

- [Range-based `for` loop](https://en.cppreference.com/cpp/language/range-for)
