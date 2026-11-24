---
title: "Pitfalls"
date: 2026-11-09
description: "Common nlohmann::json gotchas: brace initialization rules, sorted keys vs. ordered_json, copies vs. references, and silent numeric conversions."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Pitfalls

Highlights the four most common sharp edges in `nlohmann::json`: ambiguous brace initialization, alphabetical key sorting vs. `ordered_json`, accidental copies with `auto`, and silent numeric conversions (`double` to `int`, `NaN` to `null`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>json obj = json::object();  json arr = json::array({1, 2});</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>nlohmann::ordered_json <i>j</i> = &#123;&#123;"z", 1&#125;, &#123;"a", 2&#125;&#125;;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>auto&amp; <i>ref</i> = <i>doc</i>["price"];  const auto&amp; <i>cref</i> = <i>doc</i>.at("price");</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`json::object()` / `json::array(...)`** *(1)* — disambiguates empty or nested brace lists so `nlohmann::json` never guesses the wrong container type.
- **`nlohmann::ordered_json`** *(2)* — drop-in alias that preserves key insertion order instead of sorting keys alphabetically.
- **`auto&` / `const auto&`** *(3)* — binds a reference to the element inside `doc` instead of copying a subtree; prefer `.at()` on `const json`.

---

## Explanation

Most `nlohmann::json` bugs come from assumptions carried over from JavaScript or Python:
- **Brace guessing:** `{}` is `null`, not `{}`, and a braced list becomes an object only when *every* element is a 2-item `{string, value}` pair.
- **Sorted maps by default:** `nlohmann::json` uses `std::map`, so keys serialize alphabetically unless you switch to `nlohmann::ordered_json`.
- **Value semantics:** `auto x = doc["k"];` copies the JSON value; use `auto&` to edit in place or `const auto&` to read without copying.
- **Numeric rules:** floats truncate silently to `int`, `NaN`/`Infinity` dump as `null`, and `1e3` parses as a float (`1000.0`).

---

## Examples

### 1. Brace initialization surprises

Because `json` guesses whether a braced list is an object or an array from its shape, a small change in the elements can produce a completely different JSON type. In particular, `{}` is `null` (not `{}`), and a list only becomes an object if **every** element is a 2-item `{string, value}` pair.

When there is any ambiguity — especially for empty containers — use `json::object()` or `json::array()` explicitly.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json a = {};                          // null, not an empty object
    json b = {1};                         // array with one element
    json c = {{"k", 1}};                  // object
    json d = {{1, 2}, {3, 4}};            // array of arrays (keys are not strings)
    json e = {{"k", 1}, {"k2", "x", 3}};  // not all 2-item pairs -> array

    fmt::print("{{}}                 -> {}\n", a.dump());
    fmt::print("{{1}}                -> {}\n", b.dump());
    fmt::print("{{{{\"k\",1}}}}          -> {}\n", c.dump());
    fmt::print("{{{{1,2}},{{3,4}}}}      -> {}\n", d.dump());
    fmt::print("mixed pairs        -> {}\n", e.dump());

    // Be explicit when it matters
    fmt::print("json::object()     -> {}\n", json::object().dump());
    fmt::print("json::array({{1,2}}) -> {}\n", json::array({1, 2}).dump());
}
```

</CppRun>

Output:

```text
{}                 -> null
{1}                -> [1]
{{"k",1}}          -> {"k":1}
{{1,2},{3,4}}      -> [[1,2],[3,4]]
mixed pairs        -> [["k",1],["k2","x",3]]
json::object()     -> {}
json::array({1,2}) -> [1,2]
```

### 2. Sorted keys vs. insertion order

By default, `nlohmann::json` stores object keys in a `std::map`, so they always serialize in **alphabetical order**. If you need to preserve the order in which keys were inserted, use `nlohmann::ordered_json` instead:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json sorted = {{"zebra", 1}, {"apple", 2}, {"mango", 3}};
    nlohmann::ordered_json kept = {{"zebra", 1}, {"apple", 2}, {"mango", 3}};

    fmt::print("json:         {}\n", sorted.dump());
    fmt::print("ordered_json: {}\n", kept.dump());
}
```

</CppRun>

Output:

```text
json:         {"apple":2,"mango":3,"zebra":1}
ordered_json: {"zebra":1,"apple":2,"mango":3}
```

### 3. `auto` copies; `auto&` refers

Just like with any C++ container, `auto x = doc["price"];` makes a **copy** of the JSON value. Modifying `x` leaves `doc` untouched. Use `auto&` when you want to edit the element in place (or `const auto&` when you want to avoid copying a large nested object or array).

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json doc = {{"price", 1}};

    auto copy = doc["price"];   // a copy
    auto& ref = doc["price"];   // reference to the element in doc
    copy = 99;
    ref = 7;

    fmt::print("doc after copy = 99 and ref = 7: {}\n", doc.dump());
}
```

</CppRun>

Output:

```text
doc after copy = 99 and ref = 7: {"price":7}
```

### 4. Silent conversions and special numbers

A few numeric behaviors are worth keeping in mind:

- Converting a float to `int` silently truncates (`3.99` becomes `3`).
- `NaN` and `Infinity` are not valid JSON numbers, so `dump()` serializes `NaN` as `null`.
- Scientific notation like `1e3` parses as a float (`1000.0`), not an integer.
- Large 64-bit unsigned integers are preserved cleanly without losing precision to `double`.

<CppRun json>

```cpp
#include <cmath>
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    fmt::print("json(3.99).get<int>()         = {}\n", json(3.99).get<int>());
    fmt::print("NaN dumps as                  = {}\n", json(std::nan("")).dump());
    fmt::print("1e3 is a float, dumps as      = {}\n", json::parse("1e3").dump());
    fmt::print("big unsigned parses and dumps = {}\n", json::parse("18446744073709551615").dump());
}
```

</CppRun>

Output:

```text
json(3.99).get<int>()         = 3
NaN dumps as                  = null
1e3 is a float, dumps as      = 1000.0
big unsigned parses and dumps = 18446744073709551615
```

---

## Notes & gotchas

- **Missing key with `operator[]` on `const json` is UB:** Reading a missing key via `const json j = {{"a", 1}}; auto x = j["missing"];` is undefined behavior (asserts in debug builds). Always use `j.at("missing")` or `j.value("missing", 0)` on `const` objects.
- **`ordered_json` lookup is `O(n)`:** `nlohmann::ordered_json` stores entries in a `std::vector` to preserve insertion order, so key lookups are linear rather than logarithmic.
- **`json` and `ordered_json` are distinct C++ types:** Functions taking `const nlohmann::json&` will not implicitly accept `nlohmann::ordered_json` without converting or templating on `BasicJsonType`.

---

## See also

- [Creating JSON values](/languages/cpp/json/01-creating-values) — building objects, arrays, and inline literals safely
- [Reading values: [], at, value and contains](/languages/cpp/json/03-reading-values) — avoiding silent key insertion and `const` `[]` UB
- [Types and conversions](/languages/cpp/json/04-types-and-conversions) — inspecting integer vs. float and catching `type_error`

## Official reference

- [Object order](https://json.nlohmann.me/features/object_order/)
- [ordered_json](https://json.nlohmann.me/api/ordered_json/)
- [Number handling](https://json.nlohmann.me/features/types/number_handling/)
- [Unchecked access (operator[])](https://json.nlohmann.me/features/element_access/unchecked_access/)
- [Creating JSON values (the brace rules)](https://json.nlohmann.me/features/creating_values/)
