---
title: "Vectors of structs and 2D vectors"
date: 2026-11-09
description: "Sorting and summing a vector of structs with lambdas, and building 2D grids with vector<vector<T>>."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Vectors of structs and 2D vectors

Two patterns show up in almost every real C++ program: storing **structs** in a `std::vector<Record>` (and sorting/summing them by field with lambdas), and nesting `std::vector<std::vector<T>>` to represent a **2D grid**.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::sort(<i>v</i>.begin(), <i>v</i>.end(), [](const <i>S</i>&amp; a, const <i>S</i>&amp; b) { return a.<i>field</i> &gt; b.<i>field</i>; });</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::accumulate(<i>v</i>.begin(), <i>v</i>.end(), 0.0, [](double acc, const <i>S</i>&amp; x) { return acc + x.<i>field</i>; })</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::vector&lt;std::vector&lt;<i>T</i>&gt;&gt; <i>grid</i>(<i>rows</i>, std::vector&lt;<i>T</i>&gt;(<i>cols</i>, <i>init</i>));</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Sorting structs by field** *(1)* — passes a strict-weak-ordering lambda so you don't have to overload `operator<` on the struct.
- **Summing a struct field** *(2)* — folds each element's field into an accumulator of the same type as `0.0`.
- **2D vector construction** *(3)* — creates `rows` independent inner vectors, each initialized with `cols` copies of `init`.

---

## Explanation

1. **Vectors of structs are contiguous:** `std::vector<Candle>` packs every `Candle` tightly in one flat heap allocation, making scans and sorts cache-friendly.
2. **Custom lambdas avoid rigid operators:** Different views of the same data can sort by `volume`, `close`, or `open` just by changing the comparator lambda.
3. **2D `vector<vector<T>>` layout:** Each row is its own separate heap allocation, which makes jagged rows easy. For huge, cache-hot rectangular matrices, a single flat `std::vector<T>(rows * cols)` indexed as `grid[r * cols + c]` avoids per-row allocations.

---

## Examples

### 1. Sorting and summing a vector of structs

Sort candles descending by `volume`, print them, and sum total volume with `std::accumulate`.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <numeric>
#include <vector>

struct Candle {
    double open, close, volume;
};

int main() {
    std::vector<Candle> candles{
        {78.2, 75.1, 1500.5},
        {75.1, 76.0,  900.0},
        {76.0, 79.5, 2100.25},
    };

    // sort by volume, largest first
    std::sort(candles.begin(), candles.end(),
              [](const Candle& a, const Candle& b) { return a.volume > b.volume; });

    for (const auto& c : candles) {
        fmt::print("O {:>5} C {:>5} Vol {:>8}\n", c.open, c.close, c.volume);
    }

    double total = std::accumulate(candles.begin(), candles.end(), 0.0,
                                   [](double sum, const Candle& c) { return sum + c.volume; });
    fmt::print("total volume = {}\n", total);
}
```

</CppRun>

Output:

```text
O    76 C  79.5 Vol  2100.25
O  78.2 C  75.1 Vol   1500.5
O  75.1 C    76 Vol      900
total volume = 4500.75
```

### 2. 2D grids with `vector<vector<T>>`

Construct a 3×4 grid of zeros, populate each cell with `r * 10 + c`, and print each row.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    // 3 rows x 4 columns of zeros
    std::vector<std::vector<int>> grid(3, std::vector<int>(4, 0));

    for (std::size_t r = 0; r < grid.size(); ++r) {
        for (std::size_t c = 0; c < grid[r].size(); ++c) {
            grid[r][c] = static_cast<int>(r * 10 + c);
        }
    }

    for (const auto& row : grid) {
        fmt::print("{}\n", row);
    }
}
```

</CppRun>

Output:

```text
[0, 1, 2, 3]
[10, 11, 12, 13]
[20, 21, 22, 23]
```

---

## Notes & gotchas

- **Comparators must be strict (`<` or `>`, never `<=` or `>=`):** Returning `true` when `a.volume == b.volume` violates strict weak ordering and can crash `std::sort`.
- **Pass structs by `const T&` in lambdas and loops:** Writing `for (auto c : candles)` or `[](Candle a, Candle b)` copies every struct on each iteration or comparison.
- **Flat 1D vector for hot matrices:** If you're doing heavy numerical work on a large rectangular grid, prefer a single `std::vector<T>(rows * cols)` (or C++23 `std::mdspan`) over `vector<vector<T>>` to eliminate pointer chasing.

---

## See also

- [Algorithms on vectors](/languages/cpp/vector/04-algorithms) — `std::sort`, `std::accumulate`, `std::find`, and `std::erase_if`
- [Structs](/languages/cpp/basics/classes/01-structs) — defining plain record structs
- [mdspan](/languages/cpp/modern-cpp/25-mdspan) — C++23 multidimensional views over flat storage

## Official reference

- [cppreference: `std::sort`](https://en.cppreference.com/cpp/algorithm/sort)
- [cppreference: `std::accumulate`](https://en.cppreference.com/cpp/algorithm/accumulate)
- [cppreference: `std::vector`](https://en.cppreference.com/cpp/container/vector)
