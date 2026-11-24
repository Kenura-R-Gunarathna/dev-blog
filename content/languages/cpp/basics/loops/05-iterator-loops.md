---
title: "Iterator loops and std::for_each"
date: 2026-11-09
description: "Walking containers with begin()/end() and reverse iterators, using std::for_each, and erasing elements safely while looping."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# Iterator loops and `std::for_each`

Under the hood, every range-based `for` loop walks a container using **iterators**: `begin()` points to the first element, and `end()` points one past the last. Writing an explicit iterator loop is essential when you need to traverse in reverse, inspect iterator positions, or erase elements safely during traversal.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( auto <i>it</i> = <i>c</i>.begin(); <i>it</i> != <i>c</i>.end(); ++<i>it</i> ) <i>statement</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for ( auto <i>it</i> = <i>c</i>.rbegin(); <i>it</i> != <i>c</i>.rend(); ++<i>it</i> ) <i>statement</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::for_each( <i>first</i>, <i>last</i>, <i>unary_fn</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Forward iterator loop** *(1)* — starts at `c.begin()`, stops when `it == c.end()`, advances with `++it`, and reads/writes the current element with `*it`.
- **Reverse iterator loop** *(2)* — uses `c.rbegin()` (last element) to `c.rend()` (one before the first). You still advance with `++it` to move backwards.
- **`std::for_each`** *(3)* — defined in `<algorithm>`. Invokes `unary_fn(*it)` for every element in the half-open range `[first, last)`.

---

## Explanation

1. **Half-open `[begin, end)` convention:** Every C++ container and algorithm treats `end()` as a sentinel *one past* the last element. Always compare with `!=` (not `<`), because node-based containers like `std::list` and `std::map` don't support `<` on iterators.
2. **Apply callables with `std::for_each`:** When you already have a function or lambda to run on a subrange `[first, last)`, `std::for_each` expresses the traversal cleanly.
3. **Erase safely by capturing the returned iterator:** Erasing an element from a `std::vector` invalidates `it`, so `v.erase(it)` returns the next valid iterator. Omit `++it` from the `for` header: assign `it = v.erase(it)` on the erase branch, and run `++it` only on the `else` branch.

---

## Examples

### 1. Forward and reverse iterators

Walk forward with `begin()`/`end()`, or backwards with `rbegin()`/`rend()` — using `++it` in both cases.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6};

    // Forward
    for (auto it = v.begin(); it != v.end(); ++it) {
        fmt::print("{} ", *it);
    }
    fmt::print("\n");

    // Backwards
    for (auto it = v.rbegin(); it != v.rend(); ++it) {
        fmt::print("{} ", *it);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
1 2 3 4 5 6 
6 5 4 3 2 1 
```

### 2. Applying a function with `std::for_each`

Pass any iterator range `[v.begin(), v.end())` and a lambda or function to `std::for_each`.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6};

    std::for_each(v.begin(), v.end(), [](int x) {
        fmt::print("[{}]", x);
    });
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
[1][2][3][4][5][6]
```

### 3. Erasing elements safely while looping

Leave the step clause empty in the `for` header so you advance either via `it = v.erase(it)` or `++it` — never both.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6};

    for (auto it = v.begin(); it != v.end();) {
        if (*it % 2 == 0) {
            it = v.erase(it);   // erase returns the next valid iterator
        } else {
            ++it;
        }
    }

    fmt::print("odd numbers left: {}\n", v);
}
```

</CppRun>

Output:

```text
odd numbers left: [1, 3, 5]
```

---

## Notes & gotchas

- **Never erase inside a range-based `for`:** Calling `v.erase(...)` inside `for (int x : v)` invalidates the loop's hidden iterators and causes undefined behavior. Use the iterator loop above — or even simpler in C++20, `std::erase_if(v, pred)`.
- **Prefer prefix `++it` over postfix `it++`:** Postfix `it++` has to save and return a copy of the old iterator, whereas prefix `++it` increments in place with no extra copy.
- **Never dereference `end()`:** `v.end()` points past the last element and is only valid for comparisons, never for `*it`.

---

## See also

- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — the higher-level syntax built on `begin()`/`end()`
- [Algorithms on vectors](/languages/cpp/vector/04-algorithms) — `std::erase_if`, sorting, and searching
- [Lambdas and callbacks](/languages/cpp/basics/functions/03-lambdas-and-callbacks) — writing inline callables for `std::for_each`

## Official reference

- [Iterator library](https://en.cppreference.com/cpp/iterator)
- [`std::for_each`](https://en.cppreference.com/cpp/algorithm/for_each)
- [`std::vector::erase`](https://en.cppreference.com/cpp/container/vector/erase)
