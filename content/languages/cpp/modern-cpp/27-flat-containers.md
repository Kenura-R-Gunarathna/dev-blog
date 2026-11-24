---
title: "Cache-friendly lookups with std::flat_map and std::flat_set"
date: 2026-11-24
description: "Replace pointer-chasing red-black trees with contiguous sorted vectors using C++23 std::flat_map and std::flat_set."
tags: [cpp, modern-cpp, cpp23, flat-map, containers, performance]
lang: cpp
topic: modern-cpp
---

# Cache-friendly lookups with `std::flat_map` and `std::flat_set` <span class="std-badge">since C++23</span>

`std::flat_map` (`<flat_map>`) and `std::flat_set` (`<flat_set>`) are sorted associative container adaptors backed by contiguous `std::vector`s instead of pointer-chasing red-black trees. For read-heavy workloads and lookup tables, they offer the familiar `std::map`/`std::set` API with dramatically better CPU cache locality and zero per-node heap overhead.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::flat_map&lt;<i>Key</i>, <i>Value</i>&gt; <i>m</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::flat_map&lt;<i>Key</i>, <i>Value</i>&gt; <i>m</i>( std::sorted_unique, std::move(<i>keys</i>), std::move(<i>values</i>) );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::flat_set&lt;<i>Key</i>&gt; <i>s</i>( <i>first</i>, <i>last</i> );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **`std::flat_map<Key, Value>`** *(1)* — stores keys and values in **two separate contiguous vectors** (Structure-of-Arrays) so binary search scans only the compact keys array.
- **`std::sorted_unique` tag** *(2)* — adopts already-sorted, unique key and value vectors in `O(1)` via pointer moves with zero sorting and zero reallocations.
- **`std::flat_set<Key>`** *(3)* — sorts and deduplicates elements into a single contiguous vector for fast `O(log N)` binary-search lookups.

---

## Explanation

Classic `std::map` and `std::set` are red-black trees: every entry lives in its own heap-allocated node alongside three pointers (`left`, `right`, `parent`) and a color flag (~32 bytes of overhead per element). Looking up a key forces the CPU to chase scattered heap pointers, causing cache misses at every tree level.

`std::flat_map` flips the layout to two parallel sorted `std::vector`s (`keys()` and `values()`):
- **Fast lookups and iteration:** Binary search packs many keys into each 64-byte cache line, and iterating the map is a straight linear scan.
- **Fast bulk construction:** Building from a range sorts once in `O(N log N)`, or adopts pre-sorted vectors in `O(1)` with `std::sorted_unique`.
- **Trade-off:** Inserting or erasing a single element in the middle shifts subsequent elements in `O(N)` time and invalidates iterators and references.

---

## Examples

### 1. Same API, contiguous memory

At the call site, `std::flat_map` looks almost identical to `std::map`, including C++20 `.contains()` and structured bindings:

<CppRun std="c++23">

```cpp
#include <flat_map>
#include <iostream>
#include <map>
#include <string>

int main() {
    // Old way: red-black tree (one heap allocation per entry)
    std::map<int, std::string> tree_users;
    tree_users[103] = "Charlie";
    tree_users[101] = "Alice";
    tree_users[102] = "Bob";

    // Modern C++23: two contiguous sorted vectors
    std::flat_map<int, std::string> flat_users;
    flat_users[103] = "Charlie";
    flat_users[101] = "Alice";
    flat_users[102] = "Bob";

    std::cout << "has 102: " << std::boolalpha << flat_users.contains(102) << "\n";
    std::cout << "has 999: " << flat_users.contains(999) << "\n";

    for (const auto& [id, name] : flat_users) {
        std::cout << "  " << id << " -> " << name << "\n";
    }
}
```

</CppRun>

Output:

```text
has 102: true
has 999: false
  101 -> Alice
  102 -> Bob
  103 -> Charlie
```

### 2. Bulk construction with `std::sorted_unique`

When you already have sorted, unique keys and values, pass `std::sorted_unique` and move both vectors straight in for `O(1)` construction with zero sorting or reallocations:

<CppRun std="c++23">

```cpp
#include <flat_map>
#include <iostream>
#include <string>
#include <utility>
#include <vector>

int main() {
    std::vector<int> keys = {101, 102, 103, 104, 105};
    std::vector<std::string> values = {"Alice", "Bob", "Charlie", "Dave", "Eve"};

    // Adopts both vectors directly — no sorting, no reallocations
    std::flat_map<int, std::string> users(
        std::sorted_unique, std::move(keys), std::move(values)
    );

    std::cout << "size: " << users.size() << "\n";
    std::cout << "101 -> " << users.at(101) << "\n";
    std::cout << "105 -> " << users.at(105) << "\n";
}
```

</CppRun>

Output:

```text
size: 5
101 -> Alice
105 -> Eve
```

### 3. Deduplicating and sorting with `std::flat_set`

For a sorted collection of unique keys — such as deduplicating IDs or maintaining a compact allow-list — `std::flat_set` replaces `std::set` with a single contiguous vector:

<CppRun std="c++23">

```cpp
#include <flat_set>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> raw = {40, 10, 30, 20, 10, 40, 50, 20, 30};

    // Sorts and deduplicates into one contiguous buffer
    std::flat_set<int> unique_ids(raw.begin(), raw.end());

    std::cout << "unique (" << unique_ids.size() << "):";
    for (int id : unique_ids) {
        std::cout << " " << id;
    }
    std::cout << "\n";
}
```

</CppRun>

Output:

```text
unique (5): 10 20 30 40 50
```

---

## Notes & gotchas

- **Iterators yield proxy pairs, not `std::pair<const K, V>&`:** Because keys and values live in separate vectors, dereferencing a `std::flat_map` iterator returns a `std::pair<const K&, V&>` proxy — bind with `const auto& [k, v]` or `auto [k, v]` in range-based `for` loops.
- **No pointer or iterator stability:** Inserting or erasing elements can shift or reallocate the backing vectors, invalidating existing iterators and references (unlike `std::map`).
- **When to stick with `std::map` / `std::set`:** If your workload performs frequent random insertions/deletions into a large container or relies on reference stability across insertions, a node-based `std::map` is still better. Use `std::flat_map` when you build once (or rarely) and look up often.

---

## See also

- [Container `.contains()`](/languages/cpp/modern-cpp/06-container-contains) — clean key lookup across `std::map`, `std::set`, and flat containers
- [Multidimensional views with `std::mdspan`](/languages/cpp/modern-cpp/25-mdspan) — contiguous, cache-friendly memory for 2D/3D data
- [Move semantics and `std::move`](/languages/cpp/modern-cpp/17-move-semantics) — how `std::sorted_unique` adopts vectors in `O(1)`

## Official reference

- [cppreference: `std::flat_map`](https://en.cppreference.com/w/cpp/container/flat_map)
- [cppreference: `std::flat_set`](https://en.cppreference.com/w/cpp/container/flat_set)
- [cppreference: `std::sorted_unique`](https://en.cppreference.com/w/cpp/container/sorted_unique)
