---
title: "Adding and removing elements"
date: 2026-11-09
description: "Growing and shrinking a vector with push_back, emplace_back, pop_back, insert, erase and clear."
tags: [cpp, vector]
lang: cpp
topic: stdlib
---

# Adding and removing elements

`std::vector` is optimized for fast work at the **back**: `push_back`, `emplace_back`, and `pop_back` run in amortized `O(1)`. Inserting or erasing at the front or middle works too, at `O(n)` cost because trailing elements shift.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>v</i>.push_back(<i>val</i>);   /   <i>v</i>.emplace_back(<i>args...</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">emplace_back since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.insert(<i>pos</i>, <i>val</i>);   /   <i>v</i>.insert(<i>pos</i>, {<i>a</i>, <i>b</i>});</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.pop_back();   /   <i>v</i>.erase(<i>pos</i>);   /   <i>v</i>.erase(<i>first</i>, <i>last</i>);   /   <i>v</i>.clear();</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`push_back` / `emplace_back`** *(1)* — appends to the back; `emplace_back` forwards constructor arguments to construct the element directly in place.
- **`insert`** *(2)* — inserts one or more elements before iterator `pos`, shifting subsequent elements right.
- **`pop_back` / `erase` / `clear`** *(3)* — removes the last element, a single element at `pos`, the half-open range `[first, last)`, or all elements.

---

## Explanation

1. **Back operations are cheap:** Appending or popping at the end only adjusts the size (with occasional buffer reallocations on growth).
2. **Middle/front operations shift elements:** `insert` and `erase` keep elements contiguous by moving every element after `pos`. If you frequently push/pop at *both* ends, consider `std::deque`.
3. **`emplace_back` vs. `push_back`:** For structs/classes, `emplace_back(args...)` constructs the object directly inside the vector's buffer without building and moving a temporary first.

---

## Examples

### 1. Adding elements: `push_back` and `insert`

Append at the back with `push_back`, or insert at the front or middle with `insert`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{10, 20, 30};

    v.push_back(40);
    fmt::print("push_back(40)      {}\n", v);

    v.insert(v.begin(), 5);                 // at the front: shifts everything right
    fmt::print("insert at front    {}\n", v);

    v.insert(v.begin() + 2, {11, 12});      // several values in the middle
    fmt::print("insert two at [2]  {}\n", v);
}
```

</CppRun>

Output:

```text
push_back(40)      [10, 20, 30, 40]
insert at front    [5, 10, 20, 30, 40]
insert two at [2]  [5, 10, 11, 12, 20, 30, 40]
```

### 2. Removing elements: `pop_back`, `erase`, and `clear`

Remove the last element, a single iterator position, a half-open range `[first, last)`, or everything at once.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{5, 10, 11, 12, 20, 30, 40};

    v.pop_back();
    fmt::print("pop_back           {}\n", v);

    v.erase(v.begin());                     // one element
    fmt::print("erase first        {}\n", v);

    v.erase(v.begin() + 1, v.begin() + 3);  // half-open range: [1, 3)
    fmt::print("erase range [1,3)  {}\n", v);

    v.clear();
    fmt::print("clear: size = {}\n", v.size());
}
```

</CppRun>

Output:

```text
pop_back           [5, 10, 11, 12, 20, 30]
erase first        [10, 11, 12, 20, 30]
erase range [1,3)  [10, 20, 30]
clear: size = 0
```

### 3. Building objects in place with `emplace_back`

`emplace_back` forwards `"BTC", 2` directly to `Order`'s construction inside the vector's storage.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

struct Order {
    std::string symbol;
    int qty;
};

int main() {
    std::vector<Order> orders;

    orders.emplace_back("BTC", 2);    // built in place: no temporary Order
    orders.push_back({"ETH", 5});     // temporary Order built, then moved in

    for (const auto& o : orders) {
        fmt::print("{} x{}\n", o.symbol, o.qty);
    }
}
```

</CppRun>

Output:

```text
BTC x2
ETH x5
```

---

## Notes & gotchas

- **`pop_back()` on an empty vector is UB:** It returns `void` (not the popped value) and does not check `!v.empty()`. Read `v.back()` first if you need the value.
- **`clear()` keeps capacity:** `v.clear()` destroys all elements (`size() == 0`) but usually keeps the allocated buffer for reuse; call `shrink_to_fit()` if you want to release memory.
- **Aggregate `emplace_back` needs C++20:** Constructing a plain aggregate struct without a user-defined constructor via `emplace_back("BTC", 2)` became valid in C++20 (before C++20, use `push_back({"BTC", 2})` or add a constructor).

---

## See also

- [Size, capacity and reserve](/languages/cpp/vector/03-size-and-capacity) — pre-allocating before a loop of `push_back`s
- [Algorithms on vectors](/languages/cpp/vector/04-algorithms) — removing matching elements in one line with `std::erase_if`
- [Vector pitfalls](/languages/cpp/vector/06-pitfalls) — iterator and reference invalidation when growing

## Official reference

- [cppreference: `push_back`](https://en.cppreference.com/cpp/container/vector/push_back)
- [cppreference: `emplace_back`](https://en.cppreference.com/cpp/container/vector/emplace_back)
- [cppreference: `pop_back`](https://en.cppreference.com/cpp/container/vector/pop_back)
- [cppreference: `insert`](https://en.cppreference.com/cpp/container/vector/insert)
- [cppreference: `erase`](https://en.cppreference.com/cpp/container/vector/erase)
- [cppreference: `clear`](https://en.cppreference.com/cpp/container/vector/clear)
