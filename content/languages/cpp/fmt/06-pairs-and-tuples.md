---
title: "Printing pairs and tuples"
date: 2026-11-09
description: "fmt/ranges.h formats std::pair and std::tuple as (a, b, c) with strings automatically quoted."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing pairs and tuples

Formats `std::pair` and `std::tuple` inside parentheses `(a, b, ...)` using `<fmt/ranges.h>`. Each element is formatted according to its own type, with strings automatically wrapped in quotes so mixed values stay easy to read.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include &lt;fmt/ranges.h&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>pair</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>tuple</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`<fmt/ranges.h>`** *(1)* — header that enables tuple-like formatting in addition to range formatting.
- **`pair`** *(2)* — any `std::pair<T1, T2>` whose element types are formattable; formatted as `(first, second)`.
- **`tuple`** *(3)* — any `std::tuple<Ts...>` whose element types are formattable; formatted as `(e0, e1, ...)`.

---

## Explanation

`<fmt/ranges.h>` provides a formatter for tuple-like types (`std::pair`, `std::tuple`, and `std::array` if treated as a range). It wraps the elements in `(...)` and separates them with `", "`.

Any string or character element inside a pair or tuple is formatted in debug/quoted form (`"BTC"`, `'A'`) so commas or spaces inside a string never look like extra tuple fields.

---

## Examples

### 1. Printing a `std::pair`

A `std::pair` holds two values of any types. Include `<fmt/ranges.h>` and pass it straight to `{}`:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <string>
#include <utility>

int main() {
    std::pair<std::string, double> price{"BTC", 68500.25};

    fmt::print("Price: {}\n", price);
}
```

</CppRun>

Output:

```text
Price: ("BTC", 68500.25)
```

### 2. Printing a `std::tuple`

`std::tuple` works the same way for any number of mixed types. Each element uses its normal `fmt` formatting (`int`, quoted `std::string`, `bool` as `true`/`false`):

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <string>
#include <tuple>

int main() {
    std::tuple<int, std::string, bool> user{101, "Kenura", true};

    fmt::print("User: {}\n", user);
}
```

</CppRun>

Output:

```text
User: (101, "Kenura", true)
```

---

## Notes & gotchas

- **Every element must be formattable:** If a tuple holds a custom struct or a raw pointer like `int*`, formatting the tuple fails to compile until that element type has a formatter (or `format_as`).
- **Omitting parentheses:** Use `{:n}` to drop the outer `(` and `)` when printing a pair or tuple.
- **Custom separator with `fmt::join`:** `fmt::join(my_tuple, " | ")` also works on tuples, printing elements with your chosen separator and without surrounding parentheses.

---

## See also

- [Printing vectors](/languages/cpp/fmt/01-vectors) — formatting sequence containers and `fmt::join`
- [Printing sets and maps](/languages/cpp/fmt/02-sets-and-maps) — formatting associative containers as `{...}`
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — making custom structs formattable inside tuples and containers

## Official reference

- [fmt: Range and tuple formatting](https://fmt.dev/12.0/api/#range-and-tuple-formatting)
- [cppreference: std::pair](https://en.cppreference.com/cpp/utility/pair)
- [cppreference: std::tuple](https://en.cppreference.com/cpp/utility/tuple)
