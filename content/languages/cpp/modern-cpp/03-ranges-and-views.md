---
title: "Ranges and views"
date: 2026-11-24
description: "Passing containers directly to algorithms and composing lazy, zero-allocation data pipelines with std::ranges and std::views."
tags: [cpp, modern-cpp, cpp20, ranges, views]
lang: cpp
topic: modern-cpp
---

# Ranges and views <span class="std-badge">since C++20</span>

Modern STL algorithms that accept containers directly (no `.begin()`/`.end()` pairs) and composable, lazy **views** (`std::views`) that chain transformations with `|` without allocating intermediate containers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::ranges::<i>algorithm</i>(<i>range</i>, <i>args...</i>)</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>range</i> | std::views::<i>adaptor1</i>(...) | std::views::<i>adaptor2</i>(...)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>view</i> | std::ranges::to&lt;<i>Container</i>&gt;()</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **(1) Range algorithms** — constrained counterparts in `<algorithm>` (e.g., `std::ranges::sort`, `std::ranges::find`) that take a whole range and optionally a projection function.
- **(2) View pipeline** — chains lazy range adaptors from `<ranges>` (such as `filter`, `transform`, `take`, `drop`, `reverse`) left-to-right with the pipe operator `|`.
- **(3) Materializing a view** — copies the elements produced by a lazy view into an owning container like `std::vector` in C++23 (in C++20, use `std::ranges::copy` with `std::back_inserter`).

---

## Explanation

Classic STL algorithms had two everyday annoyances: repeating `.begin()` and `.end()` on every call (making it possible to mix iterators from different containers), and allocating temporary `std::vector`s whenever you chained steps like *filter → transform → take*.

C++20 **Ranges and Views** (evolved from Eric Niebler's `range-v3` library) solve both:
1. `std::ranges` algorithms accept containers directly and check constraints with C++20 concepts.
2. `std::views` build **lazy** pipelines — constructing a view does zero work and allocates zero heap memory. Elements are computed on demand as you iterate, and iteration stops the moment an adaptor like `take(3)` is satisfied.

---

## Examples

### 1. Algorithms without `.begin()` and `.end()`

Pass the container directly to `std::ranges::sort` instead of spelling out an iterator pair.

<CppRun>

```cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> old_nums = {5, 2, 8, 1, 9};
    std::vector<int> new_nums = {5, 2, 8, 1, 9};

    // Old way: iterator pair
    std::sort(old_nums.begin(), old_nums.end());

    // C++20 way: pass the container directly
    std::ranges::sort(new_nums);

    for (int n : new_nums) {
        std::cout << n << " ";
    }
    std::cout << "\n";
}
```

</CppRun>

Output:

```text
1 2 5 8 9 
```

### 2. The old way: temporary vectors and manual loops

Filtering evens, squaring them, and taking the first 3 with classic STL algorithms requires an intermediate `evens` vector (an extra heap allocation) just to connect two steps.

<CppRun>

```cpp
#include <algorithm>
#include <iostream>
#include <iterator>
#include <vector>

std::vector<int> process_old(const std::vector<int>& input) {
    // Step 1: Filter evens into a temporary vector (extra heap allocation)
    std::vector<int> evens;
    std::copy_if(input.begin(), input.end(), std::back_inserter(evens),
                 [](int n) { return n % 2 == 0; });

    // Step 2: Square and take the first 3
    std::vector<int> result;
    for (int n : evens) {
        if (result.size() >= 3) break;
        result.push_back(n * n);
    }
    return result;
}

int main() {
    std::vector<int> input = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10};
    for (int n : process_old(input)) {
        std::cout << n << " ";
    }
    std::cout << "\n";
}
```

</CppRun>

Output:

```text
4 16 36 
```

### 3. The C++20 way: lazy view pipelines

Compose `filter`, `transform`, and `take` with `|`. Because the pipeline is lazy, elements `7, 8, 9, 10` are never even inspected once `take(3)` produces `36`.

<CppRun>

```cpp
#include <iostream>
#include <ranges>
#include <vector>

int main() {
    std::vector<int> input = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10};

    // Lazy pipeline: zero temporary vectors allocated!
    auto pipeline = input
        | std::views::filter([](int n) { return n % 2 == 0; })
        | std::views::transform([](int n) { return n * n; })
        | std::views::take(3);

    for (int n : pipeline) {
        std::cout << n << " ";
    }
    std::cout << "\n";
}
```

</CppRun>

Output:

```text
4 16 36 
```

---

## Notes & gotchas

- **Views do not own data:** A view only borrows the underlying container. Never return a view that refers to a local container that is about to be destroyed.
- **Not all views are `const`-iterable:** Adaptors like `std::views::filter` cache their first matching element inside `begin()`, so iterating a `const` filter view won't compile. Keep view variables non-`const` (`auto pipeline = ...`).
- **Don't mutate the underlying container mid-pipeline:** Modifying elements in ways that change a `filter` predicate (or reallocating a `vector`) can invalidate cached view state.
- **Collecting into a container:** Views don't convert to `std::vector` implicitly. Copy into one with `std::ranges::copy(pipeline, std::back_inserter(out))` in C++20, or `pipeline | std::ranges::to<std::vector>()` in C++23.

---

## See also

- [Ranges and views in loops](/languages/cpp/basics/loops/06-ranges-and-views) — iterating pipelines with range-based `for`
- [Range-based `for`](/languages/cpp/modern-cpp/11-range-based-for) — modern loop syntax including C++20 init-statements
- [Vector algorithms](/languages/cpp/vector/04-algorithms) — common sorting, searching, and transforming patterns

## Official reference

- [Ranges library `<ranges>` (cppreference)](https://en.cppreference.com/w/cpp/ranges)
- [Range adaptors / `std::views` (cppreference)](https://en.cppreference.com/w/cpp/ranges#Range_adaptors)
