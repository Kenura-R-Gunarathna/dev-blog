---
title: "Structured bindings in loops"
date: 2026-11-09
description: "Unpacking map entries cleanly with for (const auto& [key, value] : map), plus scoped counters with C++20 init-statements."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# Structured bindings in loops

Combining range-based `for` with C++17 **structured bindings** lets you unpack `std::map` key/value pairs, `std::pair`, `std::tuple`, or struct fields directly into named variables in the loop header — no more cryptic `.first` and `.second`. Adding a C++20 init-statement also lets you attach a neatly scoped loop counter.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( const auto&amp; [<i>k</i>, <i>v</i>] : <i>map</i> ) <i>statement</i> <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for ( auto&amp; [<i>k</i>, <i>v</i>] : <i>map</i> ) <i>statement</i> <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for ( <i>init-statement</i> const auto&amp; [<i>k</i>, <i>v</i>] : <i>map</i> ) <i>statement</i> <span class="std-badge">since C++20</span></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`const auto& [k, v]`** *(1)* — binds `k` and `v` read-only to each entry without copying.
- **`auto& [k, v]`** *(2)* — binds by non-const reference so you can modify mutable fields (like map values) in place.
- **`init-statement`** *(3)* — an optional initialization (e.g. `int i = 0;`) executed once before the loop begins, keeping the counter scoped strictly to the loop.

---

## Explanation

1. On each iteration, the loop fetches the next element from the container (for `std::map<K, V>`, a `std::pair<const K, V>`).
2. Structured bindings decompose that element positionally into the names inside `[...]`, matching the number of members or tuple elements.
3. Because `auto` / `auto&` / `const auto&` applies to the whole underlying element, using `const auto&` avoids copying strings or large values while `auto&` lets you mutate the value field in place.

---

## Examples

### 1. Reading map entries by name

Put the desired names inside `[name, qty]` with `const auto&` to read each map entry cleanly without copying.

<CppRun>

```cpp
#include <fmt/core.h>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"Apples", 50}, {"Oranges", 20}, {"Pears", 7}};

    for (const auto& [name, qty] : stock) {
        fmt::print("{}: {}\n", name, qty);
    }
}
```

</CppRun>

Output:

```text
Apples: 50
Oranges: 20
Pears: 7
```

### 2. Modifying values in place

Drop `const` and use `auto&` to update the map's values directly as you iterate.

<CppRun>

```cpp
#include <fmt/core.h>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"Apples", 50}, {"Oranges", 20}, {"Pears", 7}};

    for (auto& [name, qty] : stock) {
        qty += 1;
    }

    for (const auto& [name, qty] : stock) {
        fmt::print("{}: {}\n", name, qty);
    }
}
```

</CppRun>

Output:

```text
Apples: 51
Oranges: 21
Pears: 8
```

### 3. Adding a scoped counter (C++20)

A C++20 init-statement declares `int i = 0;` right inside the `for` header so the counter stays scoped to the loop and never leaks into the enclosing function.

<CppRun>

```cpp
#include <fmt/core.h>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{{"Apples", 51}, {"Oranges", 21}, {"Pears", 8}};

    for (int i = 0; const auto& [name, qty] : stock) {
        fmt::print("#{} {} = {}\n", i, name, qty);
        ++i;
    }
}
```

</CppRun>

Output:

```text
#0 Apples = 51
#1 Oranges = 21
#2 Pears = 8
```

---

## Notes & gotchas

- **Map keys are always `const`:** Even with `for (auto& [name, qty] : stock)`, `name` has type `const std::string&` so the map's internal ordering can't be broken. Updating `qty` works; reassigning `name` is a compile error.
- **Count must match exactly:** The number of identifiers inside `[...]` must equal the number of members/elements in the unpacked type — you cannot omit trailing bindings (use a placeholder name, or `_` in C++26, for unused ones).
- **No explicit types inside `[...]`:** You must use `auto` (with optional `const`/`&`/`&&`); writing `for (auto [std::string k, int v] : stock)` is not valid C++.

---

## See also

- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — value vs. reference binding fundamentals
- [Parameters and return values](/languages/cpp/basics/functions/01-parameters-and-return-values) — unpacking multi-value return structs with structured bindings
- [Loops over ranges and views](/languages/cpp/basics/loops/06-ranges-and-views) — lazy C++20 views and pipelines

## Official reference

- [Structured binding declaration](https://en.cppreference.com/w/cpp/language/structured_binding)
- [Range-based `for` loop (with init-statement)](https://en.cppreference.com/w/cpp/language/range-for)
