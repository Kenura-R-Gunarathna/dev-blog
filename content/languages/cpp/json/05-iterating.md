---
title: "Iterating over JSON"
date: 2026-11-09
description: "Looping over JSON arrays and objects with range-for, items() structured bindings, and in-place updates."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Iterating over JSON

Loops over JSON arrays and objects using standard C++ range-based `for` loops and iterators. Arrays yield each element directly, while objects use `.items()` with C++17 structured bindings (`[key, value]`) to expose both keys and values.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for (const auto&amp; <i>elem</i> : <i>arr</i>) { ... }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for (const auto&amp; [<i>key</i>, <i>value</i>] : <i>obj</i>.items()) { ... }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for (auto&amp; [<i>key</i>, <i>value</i>] : <i>obj</i>.items()) { <i>value</i> = ...; }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`elem`** *(1)* — each element of a JSON array (or each **value** alone if `arr` is an object).
- **`obj.items()`** *(2)* — proxy view yielding `(key, value)` pairs; keys are `std::string` and appear in alphabetical order.
- **`auto& [key, value]`** *(3)* — non-const structured binding that lets you mutate `value` in place inside the loop.

---

## Explanation

In **(1)**, a plain range-based `for` loop behaves like `std::vector` on arrays — visiting every element in index order. On a JSON object, however, a plain range-for yields **only the values**, not the keys.

In **(2)** and **(3)**, calling `.items()` exposes both the key and the value via structured bindings. Drop `const` to update values in place without looking keys up again.

---

## Examples

### 1. Looping over an array

A JSON array works like a `std::vector` — you can loop with range-based `for`, check `.size()` and `.empty()`, or use standard `begin()` / `end()` iterators:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json arr = {10, 20, 30};

    for (const auto& x : arr) {
        fmt::print("{} ", x.dump());
    }
    fmt::print("\n");

    fmt::print("size = {}, empty = {}\n", arr.size(), arr.empty());

    for (auto it = arr.begin(); it != arr.end(); ++it) {
        fmt::print("[{}]", it->dump());
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
10 20 30 
size = 3, empty = false
[10][20][30]
```

### 2. Looping over an object with `items()`

If you write `for (const auto& v : obj)` on a JSON object, you only see the values. Call `obj.items()` instead and use C++17 structured bindings (`[key, value]`) to get both the key and the value together:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json obj = {{"b", 2}, {"a", 1}, {"c", 3}};

    // Plain range-for yields values only
    for (const auto& v : obj) {
        fmt::print("{} ", v.dump());
    }
    fmt::print("\n");

    // items() yields key and value together (sorted by key)
    for (const auto& [key, value] : obj.items()) {
        fmt::print("{} = {}\n", key, value.dump());
    }
}
```

</CppRun>

Output:

```text
1 2 3 
a = 1
b = 2
c = 3
```

### 3. Modifying values in place

Drop the `const` from `auto& [key, value]` and you can update object values directly inside the loop:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json obj = {{"b", 2}, {"a", 1}, {"c", 3}};

    for (auto& [key, value] : obj.items()) {
        value = value.get<int>() * 10;
    }

    fmt::print("{}\n", obj.dump());
}
```

</CppRun>

Output:

```text
{"a":10,"b":20,"c":30}
```

### 4. Common pattern: an array of objects

Most API responses look like an array of objects — rows of records. Loop over the outer array with a range-based `for`, then pull fields out of each element:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json rows = json::parse(R"([
        {"s": "BTC", "p": 68500.25},
        {"s": "ETH", "p": 3300.5}
    ])");

    for (const auto& row : rows) {
        fmt::print("{} @ {}\n", row["s"].get<std::string>(), row["p"].get<double>());
    }
}
```

</CppRun>

Output:

```text
BTC @ 68500.25
ETH @ 3300.5
```

---

## Notes & gotchas

- **Sorted key order:** `obj.items()` visits keys alphabetically (`a`, `b`, `c`) because `nlohmann::json` uses `std::map`. Use `nlohmann::ordered_json` if you need insertion order.
- **`items()` works on arrays too:** Calling `arr.items()` on an array yields stringified indices (`"0"`, `"1"`, `"2"`) paired with each element.
- **Don't erase while range-looping:** Inserting or erasing keys during a range-based `for` invalidates iterators. Use an explicit iterator loop `it = obj.erase(it)` when removing entries during traversal.

---

## See also

- [Reading values: [], at, value and contains](/languages/cpp/json/03-reading-values) — looking up fields inside each iterated object
- [Modifying JSON values](/languages/cpp/json/06-modifying-values) — adding, erasing, and merging entries
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — `ordered_json` and common iteration traps

## Official reference

- [Iterators](https://json.nlohmann.me/features/iterators/)
- [items](https://json.nlohmann.me/api/basic_json/items/)
- [begin](https://json.nlohmann.me/api/basic_json/begin/)
- [size](https://json.nlohmann.me/api/basic_json/size/)
- [empty](https://json.nlohmann.me/api/basic_json/empty/)
