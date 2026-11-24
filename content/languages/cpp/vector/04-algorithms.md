---
title: "Algorithms on vectors"
date: 2026-11-09
description: "Sorting, deduplicating, searching, summarizing, reversing and filtering vectors with standard algorithms."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Algorithms on vectors

Instead of hand-writing loops for sorting, searching, deduplicating, or summarizing a `std::vector`, use the standard algorithms in `<algorithm>` and `<numeric>`. Most take an iterator pair `(v.begin(), v.end())` plus an optional comparator or lambda predicate.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::sort(<i>v</i>.begin(), <i>v</i>.end(), <i>comp</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::find(<i>v</i>.begin(), <i>v</i>.end(), <i>val</i>)   /   std::lower_bound(<i>v</i>.begin(), <i>v</i>.end(), <i>val</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::accumulate(<i>v</i>.begin(), <i>v</i>.end(), <i>init</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::erase_if(<i>v</i>, <i>predicate</i>);</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::sort`** *(1)* — sorts in place (`O(n log n)`); ascending by default, or pass a comparator like `std::greater<>{}`.
- **`std::find` / `std::lower_bound`** *(2)* — `find` scans linearly (`O(n)`); `lower_bound` binary-searches a **sorted** vector (`O(log n)`) for the first element `>= val`.
- **`std::accumulate`** *(3)* — in `<numeric>`; folds elements starting from `init` (determines the accumulator type!).
- **`std::erase_if`** *(4)* — removes every element matching `predicate` in one call and returns the count removed.

---

## Explanation

1. **Deduplicating requires sort + unique + erase:** `std::unique` only collapses *adjacent* duplicates and returns the new logical end — call `std::sort` first, then `v.erase(std::unique(...), v.end())`.
2. **Algorithms return iterators:** `find`, `lower_bound`, `min_element`, and `max_element` return iterators. Check `!= v.end()` before dereferencing, or subtract `v.begin()` to get an index.
3. **One-line filtering in C++20:** `std::erase_if(v, pred)` replaces the older `v.erase(std::remove_if(...), v.end())` boilerplate.

---

## Examples

### 1. Sorting and removing duplicates

Sort ascending, sort descending with `std::greater<>{}`, and deduplicate with `sort` + `unique` + `erase`.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <functional>
#include <vector>

int main() {
    std::vector<int> v{5, 3, 8, 1, 9, 3, 7, 5};

    std::sort(v.begin(), v.end());
    fmt::print("sorted:     {}\n", v);

    std::sort(v.begin(), v.end(), std::greater<>{});
    fmt::print("descending: {}\n", v);

    std::sort(v.begin(), v.end());
    v.erase(std::unique(v.begin(), v.end()), v.end());
    fmt::print("unique:     {}\n", v);
}
```

</CppRun>

Output:

```text
sorted:     [1, 3, 3, 5, 5, 7, 8, 9]
descending: [9, 8, 7, 5, 5, 3, 3, 1]
unique:     [1, 3, 5, 7, 8, 9]
```

### 2. Searching: `find` vs. `lower_bound`

Use `std::find` on unsorted data and `std::lower_bound` for `O(log n)` lookup on sorted vectors.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> v{1, 3, 5, 7, 8, 9};

    auto f = std::find(v.begin(), v.end(), 8);
    fmt::print("find(8): {}\n", f != v.end() ? "found" : "not found");

    // binary search requires a sorted vector
    auto it = std::lower_bound(v.begin(), v.end(), 7);
    fmt::print("lower_bound(7) is at index {}\n", it - v.begin());
}
```

</CppRun>

Output:

```text
find(8): found
lower_bound(7) is at index 3
```

### 3. Summarizing: `count_if`, `accumulate`, `min_element`, and `max_element`

Count matches, compute a sum, and find the minimum and maximum elements.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> v{1, 3, 5, 7, 8, 9};

    auto gt4 = std::count_if(v.begin(), v.end(), [](int x) { return x > 4; });
    int sum  = std::accumulate(v.begin(), v.end(), 0);
    int lo   = *std::min_element(v.begin(), v.end());
    int hi   = *std::max_element(v.begin(), v.end());

    fmt::print("count_if > 4: {}\n", gt4);
    fmt::print("sum: {}\n", sum);
    fmt::print("min: {}, max: {}\n", lo, hi);
}
```

</CppRun>

Output:

```text
count_if > 4: 4
sum: 33
min: 1, max: 9
```

### 4. Reversing and filtering with `std::erase_if`

Reverse in place with `std::reverse` and filter out odd values with `std::erase_if`.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 3, 5, 7, 8, 9};

    std::reverse(v.begin(), v.end());
    fmt::print("reversed: {}\n", v);

    auto removed = std::erase_if(v, [](int x) { return x % 2 == 1; });
    fmt::print("erase_if odd removed {}: {}\n", removed, v);
}
```

</CppRun>

Output:

```text
reversed: [9, 8, 7, 5, 3, 1]
erase_if odd removed 5: [8]
```

---

## Notes & gotchas

- **Check `!v.empty()` before dereferencing `min_element`/`max_element`:** On an empty vector, both return `v.end()`, and dereferencing `v.end()` is undefined behavior.
- **Watch the `init` type in `std::accumulate`:** Passing `0` (an `int`) when summing `double`s truncates every step to `int`! Use `0.0` for `double` or `0LL` for `long long`.
- **`lower_bound` requires sorted input:** Calling `std::lower_bound` on an unsorted vector produces silently wrong results. Also check `it != v.end() && *it == target` if you need an exact match.

---

## See also

- [Vectors of structs and 2D vectors](/languages/cpp/vector/05-vectors-of-structs-and-2d) — passing custom lambdas to `sort` and `accumulate`
- [Lambdas and callbacks](/languages/cpp/basics/functions/03-lambdas-and-callbacks) — writing predicates and comparators
- [Ranges and views](/languages/cpp/basics/loops/06-ranges-and-views) — C++20 `std::ranges` algorithms and pipelines

## Official reference

- [cppreference: `std::sort`](https://en.cppreference.com/cpp/algorithm/sort)
- [cppreference: `std::find`](https://en.cppreference.com/cpp/algorithm/find)
- [cppreference: `std::count_if`](https://en.cppreference.com/cpp/algorithm/count)
- [cppreference: `std::accumulate`](https://en.cppreference.com/cpp/algorithm/accumulate)
- [cppreference: `std::min_element`](https://en.cppreference.com/cpp/algorithm/min_element)
- [cppreference: `std::max_element`](https://en.cppreference.com/cpp/algorithm/max_element)
- [cppreference: `std::unique`](https://en.cppreference.com/cpp/algorithm/unique)
- [cppreference: `std::lower_bound`](https://en.cppreference.com/cpp/algorithm/lower_bound)
- [cppreference: `std::erase_if` (vector)](https://en.cppreference.com/cpp/container/vector/erase2)
- [cppreference: `std::reverse`](https://en.cppreference.com/cpp/algorithm/reverse)
