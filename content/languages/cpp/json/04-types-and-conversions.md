---
title: "Types and conversions"
date: 2026-11-09
description: "Checking JSON value types at runtime, converting to C++ types with get<T>() and get_to(), and handling integer vs. float."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Types and conversions

Inspects what kind of value a `nlohmann::json` currently holds (`type_name()`, `is_*()`) and converts it to C++ types with `get<T>()`, `get_to()`, or implicit conversion. Under the hood, the library also distinguishes integers from floating-point numbers even though JSON itself has only one `number` type.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>j</i>.type_name()  /  <i>j</i>.is_number_integer()  /  <i>j</i>.is_number_float()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i> x = <i>j</i>.get&lt;<i>T</i>&gt;();</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>j</i>.get_to(<i>existing_var</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`type_name()` / `is_*()`** *(1)* — runtime type inspection (`is_null()`, `is_boolean()`, `is_number()`, `is_number_integer()`, `is_number_float()`, `is_string()`, `is_array()`, `is_object()`).
- **`get<T>()`** *(2)* — explicitly converts the JSON value to C++ type `T`; throws `json::type_error` on incompatible types.
- **`get_to(var)`** *(3)* — writes the converted value directly into `existing_var`, deducing `T` from the variable's type.

---

## Explanation

Every `nlohmann::json` object carries a runtime type tag. Predicates like `is_string()` or `is_number_integer()` let you validate incoming data before extracting it.

When converting to C++ types, **`get<T>()`** is explicit (and required inside templates like `fmt::print`), **implicit conversion** (`std::string s = j["s"];`) works for direct assignments, and **`get_to(var)`** is ideal when populating struct fields or existing variables without repeating the type name.

---

## Examples

### 1. Inspecting types at runtime

Every `json` value knows what it holds. Call `type_name()` to get a readable label, or use predicates like `is_string()`, `is_number_integer()`, and `is_number_float()` to test it in code.

Notice how `1` and `1.0` are kept apart: `1` parses as an integer, while `1.0` parses as a float, and `dump()` preserves that distinction.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {
        {"i", 42}, {"f", 3.5}, {"s", "hi"}, {"b", true},
        {"n", nullptr}, {"a", {1, 2}}, {"o", {{"k", 1}}},
    };

    for (auto& [key, v] : j.items()) {
        fmt::print("{:<2} {:<8} integer={} float={}\n",
                   key, v.type_name(), v.is_number_integer(), v.is_number_float());
    }

    // Integer vs. float depends on how the number was written
    fmt::print("parse(1) -> {}, parse(1.0) -> {}\n",
               json::parse("1").dump(), json::parse("1.0").dump());
}
```

</CppRun>

Output:

```text
a  array    integer=false float=false
b  boolean  integer=false float=false
f  number   integer=false float=true
i  number   integer=true float=false
n  null     integer=false float=false
o  object   integer=false float=false
s  string   integer=false float=false
parse(1) -> 1, parse(1.0) -> 1.0
```

### 2. Converting to C++ types

You have three ways to extract a C++ value from a `json` object:

- **`get<T>()`** — explicit and clear; works anywhere, including inside `fmt::print()`.
- **Implicit conversion** — assigning `std::string s = j["s"];` or `double d = j["i"];` converts automatically (integers widen to `double` cleanly).
- **`get_to(var)`** — writes directly into an existing variable, deducing `T` from the variable's type.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"i", 42}, {"s", "hi"}};

    // Explicit get<T>() and implicit conversion
    int i = j["i"].get<int>();
    double widened = j["i"];   // integer widens to double
    std::string s = j["s"];    // implicit conversion
    fmt::print("{} {} {}\n", i, widened, s);

    // get_to(): populate an existing variable
    double price = 0;
    json::parse(R"({"price": 68500.25})")["price"].get_to(price);
    fmt::print("price = {}\n", price);
}
```

</CppRun>

Output:

```text
42 42 hi
price = 68500.25
```

### 3. Type mismatches and silent truncation

If you ask for an incompatible type — like reading a string as an `int` — the library throws `json::type_error`.

Between number types, however, conversions follow C++ rules: converting a floating-point JSON number to `int` does **not** throw; it silently truncates the fractional part.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"s", "hi"}};

    // Incompatible type throws json::type_error
    try {
        j["s"].get<int>();
    } catch (const json::type_error& e) {
        fmt::print("type_error: {}\n", e.what());
    }

    // Float to int truncates silently
    fmt::print("3.7 as int = {}\n", json(3.7).get<int>());
}
```

</CppRun>

Output:

```text
type_error: [json.exception.type_error.302] type must be number, but is string
3.7 as int = 3
```

---

## Notes & gotchas

- **Float-to-int truncates silently:** `json(3.7).get<int>()` returns `3` without throwing. Check `is_number_integer()` first if fractional values must be rejected.
- **`is_number_unsigned()` for non-negative integers:** Positive literals like `42` parse as unsigned integers (`is_number_unsigned() == true` and `is_number_integer() == true`), while `-42` is signed (`is_number_unsigned() == false`).
- **Avoid `auto x = j["k"];` when you want a C++ type:** `auto` deduces `nlohmann::json`, not `int` or `std::string`. Use `auto x = j["k"].get<int>();` or give `x` an explicit type.

---

## See also

- [Reading values: [], at, value and contains](/languages/cpp/json/03-reading-values) — safe key lookup before extracting values
- [Your own types in JSON](/languages/cpp/json/07-your-own-types) — extending `get<T>()` and `get_to()` to custom structs
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — subtle conversion and number-handling traps

## Official reference

- [Types](https://json.nlohmann.me/features/types/)
- [Number handling](https://json.nlohmann.me/features/types/number_handling/)
- [Conversions](https://json.nlohmann.me/features/conversions/)
- [type_name](https://json.nlohmann.me/api/basic_json/type_name/)
- [get](https://json.nlohmann.me/api/basic_json/get/)
- [get_to](https://json.nlohmann.me/api/basic_json/get_to/)
