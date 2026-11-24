---
title: "Reading values: [], at, value and contains"
date: 2026-11-09
description: "How to read JSON fields safely with [], at(), value(), contains(), and find() — and what happens when a key is missing."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Reading values: [], at, value and contains

Extracts fields from a `nlohmann::json` object or array using `[]`, `at()`, `value()`, `contains()`, or `find()`. All five read values, but they differ in how they handle missing keys — from silently inserting `null` to throwing an exception or returning a default.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>j</i>[<i>key_or_index</i>].get&lt;<i>T</i>&gt;()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>j</i>.at(<i>key_or_index</i>).get&lt;<i>T</i>&gt;()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>j</i>.value("<i>key</i>", <i>fallback</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>j</i>.contains("<i>key</i>")  /  <i>j</i>.find("<i>key</i>")</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`j[key_or_index]`** *(1)* — unchecked access; on a non-const object, inserts `"key": null` if the key is missing.
- **`j.at(key_or_index)`** *(2)* — checked access; throws `json::out_of_range` if the key or index does not exist.
- **`j.value("key", fallback)`** *(3)* — returns the value converted to `fallback`'s type if `"key"` exists, or `fallback` if it is missing.
- **`contains()` / `find()`** *(4)* — checks whether `"key"` exists without modifying the object or throwing; `find()` returns an iterator so you avoid a second lookup.

---

## Explanation

Choose your accessor based on whether a missing field is expected:
- Use **`at()`** when a missing key is an error you want to catch immediately.
- Use **`value(key, fallback)`** for optional fields with a sensible default.
- Use **`contains()`** or **`find()`** when you need custom branching on presence.
- Reserve **`[]`** for keys you already know exist (or when you intentionally want to create them while building an object).

---

## Examples

### 1. Reading fields with `[]` and `get<T>()`

Index an object by key name and an array by integer position, then call `.get<T>()` to convert the JSON value into the C++ type you want:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {
        {"symbol", "BTCUSDT"},
        {"price", 68500.25},
        {"qty", {1, 2, 3}},
        {"meta", {{"venue", "binance"}}},
    };

    fmt::print("symbol = {}\n", j["symbol"].get<std::string>());
    fmt::print("price  = {}\n", j["price"].get<double>());
    fmt::print("qty[1] = {}\n", j["qty"][1].get<int>());
    fmt::print("venue  = {}\n", j["meta"]["venue"].get<std::string>());
}
```

</CppRun>

Output:

```text
symbol = BTCUSDT
price  = 68500.25
qty[1] = 2
venue  = binance
```

### 2. Checked access with `at()` and fallbacks with `value()`

When a field might be missing from the JSON, you have two clean options:

- **`at("key")`** is checked: if the key isn't there, it throws `json::out_of_range`. Use it when a missing field is an error.
- **`value("key", fallback)`** returns your fallback value when the key is missing, and the real value when it's present. It also converts to the fallback's type automatically.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"symbol", "BTCUSDT"}, {"price", 68500.25}};

    // at(): throws if the key is missing
    try {
        j.at("nope");
    } catch (const json::out_of_range& e) {
        fmt::print("at() threw: {}\n", e.what());
    }

    // value(): returns your fallback when missing
    fmt::print("fee   = {}\n", j.value("fee", 0.1));
    fmt::print("price = {}\n", j.value("price", 0.0));
}
```

</CppRun>

Output:

```text
at() threw: [json.exception.out_of_range.403] key 'nope' not found
fee   = 0.1
price = 68500.25
```

### 3. Asking first with `contains()` and `find()`

If you want to branch on whether a key exists without throwing exceptions or supplying a default, use `contains()` for a quick boolean check, or `find()` when you want to avoid looking up the key twice:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"symbol", "BTCUSDT"}, {"price", 68500.25}};

    fmt::print("contains price: {}, contains nope: {}\n",
               j.contains("price"), j.contains("nope"));

    if (auto it = j.find("symbol"); it != j.end()) {
        fmt::print("found symbol: {}\n", it->dump());
    }
}
```

</CppRun>

Output:

```text
contains price: true, contains nope: false
found symbol: "BTCUSDT"
```

### 4. Watch out: `[]` creates missing keys

Just like `std::map`, calling `j["missing"]` on a **non-const** `json` object silently inserts `"missing": null` into the object. That's great when you're building JSON, and surprising when you thought you were only reading it.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"symbol", "BTCUSDT"}};

    fmt::print("before: contains created = {}\n", j.contains("created"));
    j["created"];  // inserts "created": null
    fmt::print("after:  contains created = {}, value = {}\n",
               j.contains("created"), j["created"].dump());
}
```

</CppRun>

Output:

```text
before: contains created = false
after:  contains created = true, value = null
```

---

## Notes & gotchas

- **`operator[]` on `const json`:** Calling `j["missing"]` on a `const json` is undefined behavior (it triggers an assertion in debug builds). Always use `at()`, `value()`, or `contains()` on `const` references.
- **`value()` does not catch `null`:** If the key exists with value `null` (e.g. `{"fee": null}`), `j.value("fee", 0.1)` throws `json::type_error` instead of returning `0.1`. Check `!j["fee"].is_null()` if nullable fields are possible.
- **String literal fallbacks:** `j.value("name", "anon")` deduces `std::string` automatically — no need to wrap `"anon"` in `std::string("anon")`.

---

## See also

- [Types and conversions](/languages/cpp/json/04-types-and-conversions) — inspecting runtime types and converting with `get<T>()` and `get_to()`
- [JSON Pointer and JSON Patch](/languages/cpp/json/09-pointer-and-patch) — reading deeply nested paths with `/a/b/0`
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — `value()` with `null` and other common traps

## Official reference

- [Element access](https://json.nlohmann.me/features/element_access/)
- [Unchecked access: operator[]](https://json.nlohmann.me/features/element_access/unchecked_access/)
- [Checked access: at](https://json.nlohmann.me/features/element_access/checked_access/)
- [Access with default value: value](https://json.nlohmann.me/features/element_access/default_value/)
- [contains](https://json.nlohmann.me/api/basic_json/contains/)
- [find](https://json.nlohmann.me/api/basic_json/find/)
- [get](https://json.nlohmann.me/api/basic_json/get/)
