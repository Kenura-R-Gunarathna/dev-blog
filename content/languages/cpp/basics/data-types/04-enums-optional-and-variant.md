---
title: "Enums, std::optional, and std::variant"
date: 2026-11-24
description: "Modeling choices and missing values cleanly in modern C++ with enum class, std::optional, and std::variant + std::visit."
tags: [cpp, basics, data-types, enum, optional, variant]
lang: cpp
topic: fundamentals
---

# Enums, `std::optional`, and `std::variant`

Real programs constantly model three things: a fixed set of named choices, a value that might be absent, and a value that can be one of several different types. Modern C++ gives you a type-safe tool for each: `enum class`, `std::optional`, and `std::variant`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>enum class <i>Name</i> [: <i>underlying_type</i>] { <i>E1</i> [= <i>val</i>], <i>E2</i>, ... }; <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::optional&lt;<i>T</i>&gt; <i>name</i> = std::nullopt; <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::variant&lt;<i>T1</i>, <i>T2</i>, ...&gt; <i>name</i>; <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::visit( <i>visitor</i>, <i>variant</i> ); <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`enum class`** *(1)* — a scoped enumeration. Enumerators live under `Name::E1`, never implicitly convert to `int`, and can fix their storage width with `: underlying_type` (e.g. `: uint8_t`).
- **`std::optional<T>`** *(2)* — defined in `<optional>`. Holds either a `T` or nothing (`std::nullopt`). Test with `if (opt)`, dereference with `*opt`, or supply a fallback with `opt.value_or(default)`.
- **`std::variant<T1, T2, ...>`** *(3)* — defined in `<variant>`. A type-safe tagged union holding exactly one of the listed alternative types at any time.
- **`std::visit`** *(4)* — invokes `visitor` with the currently active alternative inside `variant`, checked exhaustively at compile time.

---

## Explanation

1. **Scoped choices (`enum class`):** Unlike C-style `enum`, `enum class` keeps enumerator names from colliding in the enclosing scope and stops accidental comparisons between unrelated enums or raw `int`s. Use `static_cast<int>(e)` when you explicitly need the numeric value.
2. **Explicit absence (`std::optional`):** Instead of returning magic sentinels like `-1` or `""`, return `std::optional<T>`. The type itself forces callers to acknowledge that a result might be missing.
3. **Closed set of types (`std::variant` + `std::visit`):** When a value can be one of a known list of types, `std::variant` tracks which type is active for you. Dispatch with `std::visit` (often paired with the `overloaded` lambda helper) so the compiler flags any unhandled alternative if you add a new type later.

---

## Examples

### 1. `enum class` vs old `enum`

`enum class` scopes enumerators under the type name, lets you choose the underlying integer size, and blocks implicit conversions to `int`.

<CppRun>

```cpp
#include <cstdint>
#include <fmt/core.h>

enum class OrderSide : uint8_t {
    Buy,
    Sell
};

enum class Status : uint16_t {
    Ok = 200,
    NotFound = 404
};

int main() {
    OrderSide side = OrderSide::Buy;
    Status st = Status::NotFound;

    // if (side == 0) {}      // compile error: no implicit int conversion
    // if (side == st) {}     // compile error: different enum types

    if (side == OrderSide::Buy) {
        fmt::print("side = Buy\n");
    }
    fmt::print("status code = {}\n", static_cast<int>(st));
}
```

</CppRun>

Output:

```text
side = Buy
status code = 404
```

### 2. Values that might be missing: `std::optional`

Return `std::nullopt` on lookup miss, check presence with `if (auto port = ...)`, or fall back cleanly with `.value_or(...)`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <optional>
#include <string>
#include <unordered_map>

std::optional<int> find_port(const std::unordered_map<std::string, int>& cfg,
                             const std::string& service) {
    auto it = cfg.find(service);
    if (it == cfg.end()) {
        return std::nullopt;
    }
    return it->second;
}

int main() {
    std::unordered_map<std::string, int> cfg = {{"http", 80}, {"ssh", 22}};

    if (auto port = find_port(cfg, "ssh")) {
        fmt::print("ssh port = {}\n", *port);
    }

    int fallback = find_port(cfg, "grpc").value_or(50051);
    fmt::print("grpc port = {} (default)\n", fallback);
}
```

</CppRun>

Output:

```text
ssh port = 22
grpc port = 50051 (default)
```

### 3. One of several types: `std::variant` and `std::visit`

Combining `std::visit` with the small `overloaded` helper gives exhaustive, pattern-match-style handling for every alternative in the variant.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <variant>
#include <vector>

template <class... Ts>
struct overloaded : Ts... {
    using Ts::operator()...;
};
template <class... Ts>
overloaded(Ts...) -> overloaded<Ts...>;

using Value = std::variant<int, double, std::string>;

int main() {
    std::vector<Value> items = {42, 3.14, std::string{"hello"}};

    for (const auto& item : items) {
        std::visit(overloaded{
            [](int v)                { fmt::print("int: {}\n", v); },
            [](double v)             { fmt::print("double: {}\n", v); },
            [](const std::string& v) { fmt::print("string: \"{}\"\n", v); }
        }, item);
    }
}
```

</CppRun>

Output:

```text
int: 42
double: 3.14
string: "hello"
```

---

## Notes & gotchas

- **Dereferencing an empty `std::optional` is UB:** Always check `if (opt)` before using `*opt` or `opt->`, or call `.value()` (which throws `std::bad_optional_access` when empty) or `.value_or(fallback)`.
- **Targeted `std::variant` checks:** When you only care about one alternative, use `std::holds_alternative<T>(v)` to test or `std::get_if<T>(&v)` to safely get a `T*` (returns `nullptr` if another type is active) instead of `std::get<T>(v)` (which throws `std::bad_variant_access`).
- **Default-constructed `std::variant`:** A default-constructed `std::variant<T1, T2, ...>` initializes its *first* alternative `T1`. If `T1` isn't default-constructible, put `std::monostate` first.

---

## See also

- [Unions](/languages/cpp/basics/classes/10-unions) — how low-level `union` differs from `std::variant`
- [Monadic `std::optional`](/languages/cpp/modern-cpp/26-monadic-optional) — chaining `.and_then`, `.transform`, and `.or_else` (C++23)
- [`std::expected`](/languages/cpp/modern-cpp/22-std-expected) — returning either a value or a typed error (C++23)

## Official reference

- [Enumeration declaration (`enum class`)](https://en.cppreference.com/w/cpp/language/enum)
- [`std::optional`](https://en.cppreference.com/w/cpp/utility/optional)
- [`std::variant`](https://en.cppreference.com/w/cpp/utility/variant)
- [`std::visit`](https://en.cppreference.com/w/cpp/utility/variant/visit)
