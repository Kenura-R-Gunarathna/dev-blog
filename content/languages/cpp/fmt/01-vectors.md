---
title: "Printing vectors"
date: 2026-11-09
description: "Print a whole std::vector in one line with fmt/ranges.h, inline braced lists, and custom separators via fmt::join."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing vectors

Prints an entire `std::vector` (or any iterable range) in a single `fmt::print` call without writing manual loops. Include `<fmt/ranges.h>` for bracketed `[a, b, c]` output, or wrap the range in `fmt::join` when you want a custom separator.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include &lt;fmt/ranges.h&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>range</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", fmt::join(<i>range</i>, <i>separator</i>));</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`<fmt/ranges.h>`** *(1)* — header that enables formatting for ranges, containers, pairs, and tuples.
- **`range`** *(2, 3)* — any iterable container or temporary (e.g. `std::vector<int>`, `std::vector{1, 2, 3}`).
- **`separator`** *(3)* — string inserted between consecutive elements (e.g. `", "` or `" - "`), without surrounding brackets.

---

## Explanation

In **(2) direct range formatting**, `fmt` iterates over `range`, formats each element with its standard formatter, wraps the result in `[...]`, and separates elements with `", "`. Strings inside a range are automatically quoted so values containing spaces or commas stay unambiguous.

In **(3) `fmt::join`**, `fmt` omits the outer brackets and joins each formatted element using your chosen `separator`.

---

## Examples

### 1. Printing a vector directly

`fmt/ranges.h` teaches `fmt` how to format anything you can iterate over. Pass a `std::vector` to `{}` and it prints inside square brackets, separated by commas:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};

    fmt::print("v.size() = {}\n", v.size());
    fmt::print("v = {}\n", v);
}
```

</CppRun>

Output:

```text
v.size() = 3
v = [1, 2, 3]
```

### 2. Printing a temporary vector inline

You don't have to store a vector in a variable first. Because C++ deduces the element type from the initializer list, a temporary like `std::vector{1, 2, 3}` works right inside `fmt::print`:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <string>
#include <vector>

int main() {
    fmt::print("{}\n", std::vector{1, 2, 3});
    fmt::print("{}\n", std::vector<std::string>{"BTC", "ETH", "SOL"});
}
```

</CppRun>

Output:

```text
[1, 2, 3]
["BTC", "ETH", "SOL"]
```

### 3. Customizing the separator with `fmt::join`

If you don't want the square brackets — or you want a different separator between elements — wrap the vector in `fmt::join(v, separator)`:

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> v{1, 2, 3};

    fmt::print("{}\n", fmt::join(v, ", "));
    fmt::print("{}\n", fmt::join(v, " - "));
}
```

</CppRun>

Output:

```text
1, 2, 3
1 - 2 - 3
```

---

## Notes & gotchas

- **Missing `<fmt/ranges.h>`:** `<fmt/core.h>` alone only knows how to format built-in types and strings. Forgetting `<fmt/ranges.h>` produces a compile-time `static_assert` error when passing a `std::vector`.
- **Quoted strings inside ranges:** Strings inside a directly printed range are automatically escaped and wrapped in double quotes (e.g. `["BTC", "ETH"]`). `fmt::join`, by contrast, formats elements without extra quotes.
- **Per-element format specs:** With `fmt::join`, any format spec on the placeholder (like `{:.2f}`) applies to every element in the range.

---

## See also

- [Printing sets and maps](/languages/cpp/fmt/02-sets-and-maps) — associative containers formatted with `{...}`
- [Printing pairs and tuples](/languages/cpp/fmt/06-pairs-and-tuples) — formatting heterogeneous tuples and pairs
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — formatting vectors of custom structs

## Official reference

- [fmt: Range and tuple formatting](https://fmt.dev/12.0/api/#range-and-tuple-formatting)
- [fmt: Range format specifications](https://fmt.dev/12.0/syntax/#range-format-specifications)
- [cppreference: std::vector](https://en.cppreference.com/cpp/container/vector)
