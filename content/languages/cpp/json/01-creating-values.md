---
title: "Creating JSON values"
date: 2026-11-09
description: "Building JSON objects, arrays, nested structures, and inline literals with nlohmann::json."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Creating JSON values

Constructs JSON objects, arrays, primitives, and `null` values in C++ using a single unified `nlohmann::json` type. You can build structures with braced initializer lists, populate keys incrementally with `[]`, or parse inline snippets with the `_json` literal.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>json obj = &#123;&#123;"<i>key</i>", <i>value</i>&#125;, ...&#125;;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>json arr = {<i>v1</i>, <i>v2</i>, ...};</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>json empty_obj = json::object();  json empty_arr = json::array();</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>auto j = R"(<i>json_text</i>)"_json;</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Braced pairs** *(1)* — an initializer list where every element is a `{"key", value}` pair becomes a JSON **object**.
- **Braced values** *(2)* — a flat initializer list of values becomes a JSON **array**.
- **`json::object()` / `json::array()`** *(3)* — explicitly constructs an empty `{}` or `[]` (whereas `json j = {};` creates `null`).
- **`"..."_json`** *(4)* — user-defined literal from `using namespace nlohmann::literals;` that parses a JSON string literal directly into a `json` value.

---

## Explanation

`nlohmann::json` inspects braced initializer lists at runtime: if every element is a two-element list starting with a string key, it builds a JSON object; otherwise it builds a JSON array. Nested objects and arrays compose naturally in a single expression.

You can also start with a default-constructed `json j;` (which is `null`) and assign keys via `j["a"] = 1` — assigning to a key automatically converts `null` into an object, even through chained keys like `j["inner"]["deep"] = "yes"`.

---

## Examples

### 1. Objects, arrays, null, and empty values

You can build objects and arrays using braced initializer lists that look a lot like JSON itself. A list of `{"key", value}` pairs becomes an object, while a plain list of values becomes an array.

When you want an **empty** object or array, be explicit with `json::object()` or `json::array()` — an empty `{}` creates `null`, not `{}`. (We use `.dump()` below to turn each value into text so we can print it.)

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json obj = {{"symbol", "BTCUSDT"}, {"price", 68500.25}, {"live", true}};
    json arr = {1, 2, 3};
    json nothing = nullptr;
    json empty_obj = json::object();  // {}
    json empty_arr = json::array();   // []

    fmt::print("obj:   {}\n", obj.dump());
    fmt::print("arr:   {}\n", arr.dump());
    fmt::print("null:  {}\n", nothing.dump());
    fmt::print("empty: {} {}\n", empty_obj.dump(), empty_arr.dump());
}
```

</CppRun>

Output:

```text
obj:   {"live":true,"price":68500.25,"symbol":"BTCUSDT"}
arr:   [1,2,3]
null:  null
empty: {} []
```

### 2. Nesting objects and arrays

Braced lists compose naturally, so you can write nested objects and arrays in a single expression:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json nested = {
        {"name", "Kenura"},
        {"tags", {"cpp", "rust"}},
        {"pos", {{"x", 1}, {"y", 2}}},
    };

    fmt::print("{}\n", nested.dump());
}
```

</CppRun>

Output:

```text
{"name":"Kenura","pos":{"x":1,"y":2},"tags":["cpp","rust"]}
```

### 3. Building an object piece by piece

Sometimes you don't have all the fields up front. Start with an empty `json j;` and assign keys with `[]`. Assigning to a key on a `null` value turns it into an object automatically — and chaining `j["inner"]["deep"]` creates the intermediate object for you too.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j;
    j["a"] = 1;
    j["list"] = {1, 2, 3};
    j["inner"]["deep"] = "yes";  // creates "inner", then "deep"

    fmt::print("{}\n", j.dump());
}
```

</CppRun>

Output:

```text
{"a":1,"inner":{"deep":"yes"},"list":[1,2,3]}
```

### 4. Inline JSON with the `_json` literal

When you already have a small JSON snippet — for example in a test or quick prototype — the `_json` user-defined literal lets you parse a raw string directly into a `json` value:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using namespace nlohmann::literals;

int main() {
    auto lit = R"({"x": [1, 2, 3]})"_json;
    fmt::print("{}\n", lit.dump());
}
```

</CppRun>

Output:

```text
{"x":[1,2,3]}
```

---

## Notes & gotchas

- **Keys are sorted alphabetically:** `nlohmann::json` stores object keys in a `std::map`, so `"live"`, `"price"`, `"symbol"` print in sorted order rather than insertion order. Use `nlohmann::ordered_json` when insertion order matters.
- **Empty `{}` is `null`, not `{}`:** Always use `json::object()` or `json::array()` for empty containers.
- **Ambiguous 2-element string arrays:** `json j = {{"a", "b"}};` becomes an object `{"a": "b"}`, not a nested array. Use `json::array({{"a", "b"}})` when you explicitly want an array.

---

## See also

- [Parsing and dumping](/languages/cpp/json/02-parsing-and-dumping) — converting between JSON text and `nlohmann::json`
- [Modifying JSON values](/languages/cpp/json/06-modifying-values) — pushing, erasing, merging, and updating existing values
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — `ordered_json`, initializer-list surprises, and common traps

## Official reference

- [Creating JSON values](https://json.nlohmann.me/features/creating_values/)
- [json::array](https://json.nlohmann.me/api/basic_json/array/)
- [json::object](https://json.nlohmann.me/api/basic_json/object/)
- [_json literal](https://json.nlohmann.me/api/operator_literal_json/)
