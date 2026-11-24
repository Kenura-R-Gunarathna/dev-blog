---
title: "Printing sets and maps"
date: 2026-11-09
description: "How fmt/ranges.h formats std::set and std::map as {...} with sorted entries and quoted string keys."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing sets and maps

Formats associative containers like `std::set` and `std::map` inside curly braces `{...}` using `<fmt/ranges.h>`. Sets print as `{a, b, c}` and maps print as `{key: value, ...}`, matching mathematical and JSON-like notation.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include &lt;fmt/ranges.h&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>set</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>map</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`<fmt/ranges.h>`** *(1)* — header providing formatters for standard containers, including sets and maps.
- **`set`** *(2)* — an associative set (`std::set`, `std::unordered_set`, `std::multiset`); formatted as `{elem1, elem2, ...}`.
- **`map`** *(3)* — an associative map (`std::map`, `std::unordered_map`, `std::multimap`); formatted as `{key1: val1, key2: val2, ...}`.

---

## Explanation

`<fmt/ranges.h>` detects associative containers and switches from square brackets `[...]` to curly braces `{...}`:
- For **sets**, each element is formatted in container iteration order, separated by `", "`.
- For **maps**, each key-value pair is formatted as `key: value`, with string keys and string values automatically wrapped in double quotes.

Because `std::set` and `std::map` store entries in sorted order (and deduplicate keys), the printed output is always deterministic and sorted.

---

## Examples

### 1. Printing a `std::set`

A `std::set` automatically keeps its elements sorted and removes duplicates. When you pass it to `fmt::print`, it prints inside curly braces instead of square brackets:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <set>

int main() {
    std::set<int> unique_ids{5, 1, 2, 5, 2};

    fmt::print("Set: {}\n", unique_ids);
}
```

</CppRun>

Output:

```text
Set: {1, 2, 5}
```

### 2. Printing a `std::map`

A `std::map` prints as `{key: value, ...}`, sorted by key. Any string keys (or string values) are wrapped in quotes automatically:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{
        {"Oranges", 20},
        {"Apples", 50},
    };

    fmt::print("Stock: {}\n", stock);
}
```

</CppRun>

Output:

```text
Stock: {"Apples": 50, "Oranges": 20}
```

---

## Notes & gotchas

- **Output order reflects container order:** `std::set` and `std::map` always print in ascending key order (so `"Apples"` prints before `"Oranges"` regardless of insertion order). `std::unordered_set` and `std::unordered_map` print in arbitrary hash-bucket order.
- **Nested containers work automatically:** A `std::map<std::string, std::vector<int>>` formats cleanly without any extra code as long as `<fmt/ranges.h>` is included.
- **Suppressing braces:** Use `{:n}` on a range placeholder if you want to omit the surrounding `{...}` delimiters.

---

## See also

- [Printing vectors](/languages/cpp/fmt/01-vectors) — sequence containers formatted as `[...]` and `fmt::join`
- [Printing pairs and tuples](/languages/cpp/fmt/06-pairs-and-tuples) — formatting `std::pair` and `std::tuple` as `(...)`
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — formatting custom structs stored inside containers

## Official reference

- [fmt: Range and tuple formatting](https://fmt.dev/12.0/api/#range-and-tuple-formatting)
- [fmt: Range format specifications](https://fmt.dev/12.0/syntax/#range-format-specifications)
- [cppreference: std::set](https://en.cppreference.com/cpp/container/set)
- [cppreference: std::map](https://en.cppreference.com/cpp/container/map)
