---
title: "Loops over ranges and views (C++20)"
date: 2026-11-09
description: "Lazy C++20 views: std::views::iota, filter, transform, reverse, and take, chained cleanly with |."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# Loops over ranges and views (C++20)

C++20 **views** look just like containers to a range-based `for` loop, but they never copy data or allocate intermediate vectors. Instead, each view computes elements lazily on demand and composes cleanly left-to-right with the pipe operator `|`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( auto <i>x</i> : std::views::iota( <i>start</i>, <i>bound</i> ) ) <i>statement</i> <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for ( auto <i>x</i> : <i>range</i> | std::views::<i>adaptor1</i> | std::views::<i>adaptor2</i> ) <i>statement</i> <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`std::views::iota(start, bound)`** *(1)* — defined in `<ranges>`. Lazily generates the half-open sequence `[start, bound)` without allocating any storage.
- **Range adaptors with `|`** *(2)* — compose transformations left-to-right on any range:
  - `std::views::filter(pred)` — keeps only elements where `pred(x)` is `true`.
  - `std::views::transform(fn)` — maps each element `x` to `fn(x)`.
  - `std::views::reverse` — iterates a bidirectional range backwards.
  - `std::views::take(n)` — yields at most the first `n` elements.

---

## Explanation

1. **Zero intermediate allocations:** Building a pipeline like `v | rv::filter(evens) | rv::transform(square)` does almost no work upfront — it just constructs a tiny lightweight view object wrapping a reference to `v`.
2. **Pull-based lazy evaluation:** Each time the `for` loop asks for the next element, the pipeline pulls one item from `v`, tests `evens`, squares it, and hands it straight to the loop body.
3. **Composable left-to-right reading:** Because `|` chains stages in execution order (`v | rv::reverse | rv::take(3)`), complex traversals read naturally from input to output instead of inside-out nested function calls.

---

## Examples

### 1. Generating numbers with `views::iota`

`std::views::iota(1, 6)` produces `1` through `5` on the fly with zero memory allocation — a clean alternative to many classic counting loops.

<CppRun>

```cpp
#include <fmt/core.h>
#include <ranges>

namespace rv = std::views;

int main() {
    for (int i : rv::iota(1, 6)) {
        fmt::print("{} ", i);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
1 2 3 4 5 
```

### 2. Filtering and transforming

`rv::filter` selects matching elements and `rv::transform` computes mapped values lazily without creating temporary vectors.

<CppRun>

```cpp
#include <fmt/core.h>
#include <ranges>
#include <vector>

namespace rv = std::views;

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6, 7, 8};

    // Only even numbers
    for (int x : v | rv::filter([](int x) { return x % 2 == 0; })) {
        fmt::print("{} ", x);
    }
    fmt::print("\n");

    // Every number squared
    for (int x : v | rv::transform([](int x) { return x * x; })) {
        fmt::print("{} ", x);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
2 4 6 8 
1 4 9 16 25 36 49 64 
```

### 3. Reversing, taking, and chaining pipelines

Chain multiple adaptors with `|` to express multi-step traversals in one readable expression.

<CppRun>

```cpp
#include <fmt/core.h>
#include <ranges>
#include <vector>

namespace rv = std::views;

int main() {
    std::vector<int> v{1, 2, 3, 4, 5, 6, 7, 8};

    // The last three elements, backwards
    for (int x : v | rv::reverse | rv::take(3)) {
        fmt::print("{} ", x);
    }
    fmt::print("\n");

    // Squares of the even numbers
    auto evens  = [](int x) { return x % 2 == 0; };
    auto square = [](int x) { return x * x; };
    for (int x : v | rv::filter(evens) | rv::transform(square)) {
        fmt::print("{} ", x);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
8 7 6 
4 16 36 64 
```

---

## Notes & gotchas

- **Views are non-owning:** A view borrows the underlying container — never let a view outlive the container it refers to (dangling view).
- **`filter` caches `begin()`:** To guarantee amortized O(1) `begin()`, `std::views::filter` caches its first matching position, which means a `const` `filter_view` cannot be iterated directly. Keep view variables non-`const` (e.g. `auto view = v | rv::filter(...);`).
- **Stage order matters for work done:** `v | rv::reverse | rv::take(3)` only touches the last 3 elements, whereas `v | rv::transform(expensive) | rv::take(3)` only calls `expensive` 3 times because evaluation is lazy.

---

## See also

- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — the loop syntax that consumes any range or view
- [Loop pitfalls](/languages/cpp/basics/loops/07-loop-pitfalls) — replacing error-prone reverse index loops with `views::reverse`
- [Lambdas and callbacks](/languages/cpp/basics/functions/03-lambdas-and-callbacks) — writing predicates and transforms for view pipelines

## Official reference

- [Ranges library](https://en.cppreference.com/cpp/ranges)
- [`std::views::iota`](https://en.cppreference.com/cpp/ranges/iota_view)
- [`std::views::filter`](https://en.cppreference.com/cpp/ranges/filter_view)
- [`std::views::transform`](https://en.cppreference.com/cpp/ranges/transform_view)
- [`std::views::reverse`](https://en.cppreference.com/cpp/ranges/reverse_view)
- [`std::views::take`](https://en.cppreference.com/cpp/ranges/take_view)
