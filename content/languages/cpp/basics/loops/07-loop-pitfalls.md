---
title: "Loop pitfalls"
date: 2026-11-09
description: "Why unsigned size_t underflows when counting down, and two safe ways to write reverse index loops (including C++20 std::ssize)."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# Loop pitfalls

A container's `.size()` returns `std::size_t`, which is **unsigned** and can never be negative. Counting down past `0` doesn't produce `-1` — it wraps around to the largest 64-bit integer (`18446744073709551615`), turning naive reverse loops into infinite out-of-bounds bugs.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( std::size_t <i>i</i> = <i>c</i>.size(); <i>i</i>-- &gt; 0; ) <i>statement</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for ( std::ptrdiff_t <i>i</i> = std::ssize(<i>c</i>) - 1; <i>i</i> &gt;= 0; --<i>i</i> ) <i>statement</i> <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **Safe unsigned countdown** *(1)* — starts `i` at `c.size()` and checks `i-- > 0`. Postfix `i--` tests the value *before* decrementing, so `0-- > 0` evaluates to `false` and exits cleanly without accessing `c[SIZE_MAX]`.
- **Signed countdown with `std::ssize`** *(2)* — defined in `<iterator>`. Returns the container's size as a signed `std::ptrdiff_t`, so `std::ssize(c) - 1` is `-1` for an empty container and `i >= 0` terminates naturally.

---

## Explanation

1. **Why naive reverse loops fail:** Writing `for (std::size_t i = v.size() - 1; i >= 0; --i)` breaks in two ways:
   - If `v` is empty, `v.size() - 1` immediately wraps to `18446744073709551615`.
   - Even when `v` is non-empty, `i >= 0` is **always true** for an unsigned type — once `i` reaches `0`, `--i` wraps to `SIZE_MAX` and indexes straight out of bounds (undefined behavior).
2. **Fix 1 — `i-- > 0` with `std::size_t`:** Keeps indices unsigned while testing before decrementing, handling empty containers automatically.
3. **Fix 2 — `std::ssize(v)` (C++20):** Switches the loop index to signed `std::ptrdiff_t`, letting `i` reach `-1` and exit naturally with standard `i >= 0; --i` syntax.

---

## Examples

### 1. The unsigned underflow trap

On an empty vector, `empty.size()` is `0`, so subtracting `1` wraps around to the maximum 64-bit unsigned value.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> empty;
    fmt::print("empty.size() - 1 = {}\n", empty.size() - 1);
}
```

</CppRun>

Output:

```text
empty.size() - 1 = 18446744073709551615
```

### 2. Counting down safely with an unsigned index

Starting at `v.size()` with `i-- > 0` visits `2, 1, 0` and stops cleanly — even when `v` is empty.

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> v{10, 20, 30};

    for (std::size_t i = v.size(); i-- > 0;) {
        fmt::print("{} ", v[i]);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
30 20 10 
```

### 3. Counting down cleanly with `std::ssize` (C++20)

`std::ssize(v)` returns a signed `std::ptrdiff_t`, making the classic `i >= 0; --i` loop completely safe even for empty containers.

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>
#include <iterator>
#include <vector>

int main() {
    std::vector<int> v{10, 20, 30};

    for (std::ptrdiff_t i = std::ssize(v) - 1; i >= 0; --i) {
        fmt::print("{} ", v[i]);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
30 20 10 
```

---

## Notes & gotchas

- **Avoid index math when you don't need the index:** If you just want elements in reverse order, use `for (const auto& x : v | std::views::reverse)` (C++20) or `rbegin()`/`rend()` — zero chance of off-by-one or underflow bugs.
- **Avoid `int i = v.size() - 1`:** Casting `std::size_t` to `int` can still overflow for huge containers and triggers signed/unsigned compiler warnings; prefer `std::ptrdiff_t` with `std::ssize(v)`.
- **Enable compiler warnings:** Compiling with `-Wall -Wextra` (GCC/Clang) flags tautological checks like `unsigned_var >= 0` immediately at compile time.

---

## See also

- [The classic `for` loop](/languages/cpp/basics/loops/01-for-loop) — general `for (init; cond; step)` rules
- [Loops over ranges and views](/languages/cpp/basics/loops/06-ranges-and-views) — reversing cleanly with `std::views::reverse`
- [Integers and fixed-width types](/languages/cpp/basics/data-types/01-integers-and-fixed-width) — unsigned wrap-around vs. signed overflow rules

## Official reference

- [`std::size_t`](https://en.cppreference.com/w/cpp/types/size_t)
- [`std::size` and `std::ssize`](https://en.cppreference.com/w/cpp/iterator/size)
