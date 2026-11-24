---
title: "Converting your own structs"
date: 2026-11-09
description: "Serialize and deserialize your own C++ structs, vectors of structs, and optional fields with defaults."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Converting your own structs

Maps your own C++ `struct` to and from `nlohmann::json` with a single macro line. Once registered, `json j = my_struct;`, `j.get<MyStruct>()`, nested structs, and containers like `std::vector<MyStruct>` all serialize and deserialize automatically.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(<i>Type</i>, <i>field1</i>, <i>field2</i>, ...)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE_WITH_DEFAULT(<i>Type</i>, <i>field1</i>, <i>field2</i>, ...)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>json j = <i>my_value</i>;  auto back = j.get&lt;<i>Type</i>&gt;();</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE`** *(1)* — generates `to_json` and `from_json` for `Type` in the same namespace; missing keys during deserialization throw `json::out_of_range`.
- **`..._WITH_DEFAULT`** *(2)* — same as *(1)*, except missing keys fall back to the member values of a default-constructed `Type`.
- **`json j = my_value` / `j.get<Type>()`** *(3)* — converts seamlessly between `Type` (or `std::vector<Type>`) and `json`.

---

## Explanation

`nlohmann::json` discovers custom conversions via argument-dependent lookup (ADL) for two free functions: `to_json(json& j, const T& v)` and `from_json(const json& j, T& v)`.

The `NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE*` macros generate both functions for you from a list of public member names. Because `nlohmann::json` composes serializers recursively, defining it once for `Candle` immediately enables `std::vector<Candle>`, `std::map<std::string, Candle>`, and outer structs holding a `Candle`.

---

## Examples

### 1. Struct to JSON and back

Place `NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(TypeName, field1, field2, ...)` right after your struct, in the same namespace. That generates the `to_json` and `from_json` functions for you automatically:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

struct Candle {
    double open = 0;
    double close = 0;
    double volume = 0;
};
NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(Candle, open, close, volume)

int main() {
    // struct -> json
    Candle c{78.2, 75.1, 1500.5};
    json j = c;
    fmt::print("{}\n", j.dump());

    // json -> struct
    auto back = json::parse(R"({"open": 1.5, "close": 2.5, "volume": 100})").get<Candle>();
    fmt::print("open = {}, close = {}, volume = {}\n", back.open, back.close, back.volume);
}
```

</CppRun>

Output:

```text
{"close":75.1,"open":78.2,"volume":1500.5}
open = 1.5, close = 2.5, volume = 100
```

### 2. Vectors and nested structs work automatically

Once `Candle` knows how to convert itself, standard containers like `std::vector<Candle>` — and any outer struct containing a `Candle` — work in both directions with zero extra code:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>
#include <vector>

using json = nlohmann::json;

struct Candle {
    double open = 0;
    double close = 0;
    double volume = 0;
};
NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(Candle, open, close, volume)

int main() {
    std::vector<Candle> candles{
        {78.2, 75.1, 1500.5},
        {75.1, 76.0, 900.0},
    };

    json arr = candles;
    fmt::print("{}\n", arr.dump());

    auto again = arr.get<std::vector<Candle>>();
    fmt::print("read back {} candles, last close = {}\n", again.size(), again.back().close);
}
```

</CppRun>

Output:

```text
[{"close":75.1,"open":78.2,"volume":1500.5},{"close":76.0,"open":75.1,"volume":900.0}]
read back 2 candles, last close = 76
```

### 3. Handling missing fields with defaults

The plain macro is strict: if a field is missing from the incoming JSON, `.get<T>()` throws `json::out_of_range`.

For config files or partial payloads where some fields are optional, use `NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE_WITH_DEFAULT` instead. Any missing key simply keeps the struct's default member value.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

struct Candle {
    double open = 0;
    double close = 0;
    double volume = 0;
};
NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE(Candle, open, close, volume)

struct Config {
    std::string symbol = "BTCUSDT";
    int depth = 20;
};
NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE_WITH_DEFAULT(Config, symbol, depth)

int main() {
    // Plain macro: a missing field throws
    try {
        json::parse(R"({"open": 1})").get<Candle>();
    } catch (const json::exception& e) {
        fmt::print("missing field: {}\n", e.what());
    }

    // _WITH_DEFAULT: missing fields fall back to struct defaults
    auto cfg = json::parse(R"({"depth": 50})").get<Config>();
    fmt::print("symbol = {}, depth = {}\n", cfg.symbol, cfg.depth);
}
```

</CppRun>

Output:

```text
missing field: [json.exception.out_of_range.403] key 'close' not found
symbol = BTCUSDT, depth = 50
```

---

## Notes & gotchas

- **Same namespace required:** Always place the macro in the same namespace as the struct so ADL finds the generated `to_json` / `from_json` functions.
- **Default-constructibility:** `j.get<T>()` requires `T` to be default-constructible. For types without a default constructor (or third-party types you don't own), specialize `nlohmann::adl_serializer<T>`.
- **Private members:** If your class has `private` fields, use `NLOHMANN_DEFINE_TYPE_INTRUSIVE` inside the class body instead of the non-intrusive macro.
- **Extra JSON keys are ignored:** Both macros ignore unknown keys present in the incoming JSON payload.

---

## See also

- [Types and conversions](/languages/cpp/json/04-types-and-conversions) — how `get<T>()` and `get_to()` work on built-in types
- [Parsing and dumping](/languages/cpp/json/02-parsing-and-dumping) — parsing JSON text before calling `.get<MyStruct>()`
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — teaching `{fmt}` to print custom structs

## Official reference

- [Arbitrary types](https://json.nlohmann.me/features/arbitrary_types/)
- [NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE](https://json.nlohmann.me/api/macros/nlohmann_define_type_non_intrusive/)
- [NLOHMANN_DEFINE_TYPE_INTRUSIVE](https://json.nlohmann.me/api/macros/nlohmann_define_type_intrusive/)
- [adl_serializer (custom to_json / from_json)](https://json.nlohmann.me/api/adl_serializer/)
