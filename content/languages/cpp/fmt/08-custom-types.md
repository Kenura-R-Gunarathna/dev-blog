---
title: "Printing your own types with format_as"
date: 2026-11-09
description: "Define a short format_as function so fmt can print your own struct — both standalone and inside containers."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing your own types with format_as

Teaches `fmt` how to print your own `struct` or `enum` by defining a single free function named `format_as` in the same namespace as your type. Once defined, your type works automatically in `fmt::print`, `fmt::format`, and containers formatted via `<fmt/ranges.h>`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto format_as(const <i>MyType</i>&amp; <i>value</i>) { return <i>formattable_value</i>; }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>my_value</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`MyType`** *(1)* — your user-defined `struct`, `class`, or `enum`; `format_as` must be declared in the **same namespace** as `MyType` so argument-dependent lookup (ADL) finds it.
- **`formattable_value`** *(1)* — any type `fmt` already knows how to format (such as `std::string`, `fmt::string_view`, or an integer for an `enum`).
- **`my_value`** *(2)* — an instance of `MyType`, or a container holding `MyType` when `<fmt/ranges.h>` is included.

---

## Explanation

When `fmt` encounters a type without a custom `fmt::formatter<T>` specialization, it looks for a `format_as(value)` function via ADL. If found, `fmt` calls `format_as(value)` and delegates formatting (including any format specs) to the returned type's formatter.

This is the fastest way to make custom structs and enums printable without writing `parse` and `format` boilerplate.

---

## Examples

### 1. Teaching `fmt` to print a struct

`format_as` takes your type and returns something `fmt` already knows how to format — here, a `std::string` built with `fmt::format`. Once it exists, `fmt::print` and `fmt::format` pick it up automatically:

<CppRun>

```cpp
#include <fmt/format.h>

struct Candle {
    double open;
    double close;
    double volume;
};

// tell fmt how to represent a Candle
auto format_as(const Candle& c) {
    return fmt::format("Candle(O: {}, C: {}, Vol: {})", c.open, c.close, c.volume);
}

int main() {
    Candle my_candle{78.2, 75.1, 1500.5};

    fmt::print("{}\n", my_candle);
}
```

</CppRun>

Output:

```text
Candle(O: 78.2, C: 75.1, Vol: 1500.5)
```

### 2. Using it inside containers automatically

Because `fmt` now knows how to format a single `Candle`, combining it with `<fmt/ranges.h>` lets you print a whole `std::vector<Candle>` with no extra code:

<CppRun>

```cpp
#include <fmt/format.h>
#include <fmt/ranges.h>
#include <vector>

struct Candle {
    double open;
    double close;
    double volume;
};

auto format_as(const Candle& c) {
    return fmt::format("Candle(O: {}, C: {}, Vol: {})", c.open, c.close, c.volume);
}

int main() {
    std::vector<Candle> candles{
        {78.2, 75.1, 1500.5},
        {75.1, 76.0, 900.0},
    };

    fmt::print("{}\n", candles);
}
```

</CppRun>

Output:

```text
["Candle(O: 78.2, C: 75.1, Vol: 1500.5)", "Candle(O: 75.1, C: 76, Vol: 900)"]
```

---

## Notes & gotchas

- **Quoted elements inside containers:** Because `format_as` returns a `std::string`, each `Candle` inside a `std::vector<Candle>` prints inside quotes — that is how `fmt` formats strings inside ranges. Specialize `fmt::formatter<Candle>` instead if you want unquoted elements or custom format specs.
- **Must be in the same namespace:** Putting `format_as` in the global namespace for a type inside `namespace trading` will not be found by ADL. Always define `format_as` alongside the type.
- **Great for `enum class`:** For scoped enums, `format_as` returning `fmt::string_view` (or the underlying integer via `fmt::underlying(e)`) avoids allocating a `std::string` altogether.

---

## See also

- [Printing vectors](/languages/cpp/fmt/01-vectors) — printing `std::vector` with `<fmt/ranges.h>` and `fmt::join`
- [Printing pairs and tuples](/languages/cpp/fmt/06-pairs-and-tuples) — formatting tuples containing custom types
- [Your own types in JSON](/languages/cpp/json/07-your-own-types) — teaching `nlohmann::json` to serialize custom structs

## Official reference

- [fmt: Formatting user-defined types](https://fmt.dev/12.0/api/#formatting-user-defined-types)
