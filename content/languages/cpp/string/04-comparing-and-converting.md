---
title: "Comparing and converting strings"
date: 2026-11-09
description: "Comparing strings, converting numbers with to_string and stoi/stod, and non-throwing parsing with std::from_chars."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# Comparing and converting strings

Comparing `std::string` values works with the standard relational operators, while converting between text and numbers gives you a choice between simple throwing helpers (`std::to_string`, `std::stoi`/`std::stod`) and the fast, non-throwing `std::from_chars`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>a</i> == <i>b</i>   /   <i>a</i> &lt; <i>b</i>   /   <i>a</i>.compare(<i>b</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::to_string(<i>num</i>)   /   std::stoi(<i>s</i>)   /   std::stod(<i>s</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>auto [<i>ptr</i>, <i>ec</i>] = std::from_chars(<i>first</i>, <i>last</i>, <i>value</i>);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **Comparison** *(1)* — `==`, `!=`, `<`, `<=`, `>`, `>=` compare lexicographically; `a.compare(b)` returns `< 0`, `0`, or `> 0`.
- **Throwing conversions** *(2)* — `std::to_string` formats a number; `std::stoi` / `std::stod` parse a `std::string` and throw `std::invalid_argument` or `std::out_of_range` on failure.
- **`std::from_chars`** *(3)* — in `<charconv>`; parses `[first, last)` into `value` with zero allocations, no locale overhead, and no exceptions (`ec == std::errc{}` means success).

---

## Explanation

1. **Lexicographical comparison:** Strings compare character by character by character code, so `"10" < "9"` is `true` because `'1'` comes before `'9'`.
2. **Quick conversions:** `std::to_string` and `std::stoi`/`std::stod` are concise for everyday scripts, though `std::to_string(double)` prints fixed 6 decimal places (use `fmt::format` / `std::format` when you want control over formatting).
3. **High-performance parsing:** `std::from_chars` operates directly on raw character ranges (works seamlessly with `std::string_view`), returns where parsing stopped, and reports errors via `std::errc` instead of exceptions.

---

## Examples

### 1. Comparing strings

Operators and `compare()` perform lexicographical (character-by-character) comparison.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string a = "apple";
    std::string b = "banana";

    fmt::print("a == b: {}, a < b: {}, compare = {}\n", a == b, a < b, a.compare(b));
    fmt::print("\"10\" < \"9\": {}   (text, not numbers)\n",
               std::string("10") < std::string("9"));
}
```

</CppRun>

Output:

```text
a == b: false, a < b: true, compare = -1
"10" < "9": true   (text, not numbers)
```

### 2. Converting numbers with `to_string`, `stoi`, and `stod`

Convert numbers to strings and parse strings back, catching `std::invalid_argument` on bad input.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <string>

int main() {
    // number -> string
    std::string n = std::to_string(42) + "/" + std::to_string(3.5);
    fmt::print("{}\n", n);

    // string -> number
    int i = std::stoi("123");
    double d = std::stod("3.25");
    fmt::print("{} {}\n", i + 1, d * 2);

    try {
        [[maybe_unused]] int bad = std::stoi("abc");
    } catch (const std::invalid_argument&) {
        fmt::print("stoi(\"abc\") threw invalid_argument\n");
    }
}
```

</CppRun>

Output:

```text
42/3.500000
124 6.5
stoi("abc") threw invalid_argument
```

### 3. Parsing without exceptions: `std::from_chars`

Check `ec == std::errc{}` to verify parsing succeeded without any `try`/`catch`.

<CppRun>

```cpp
#include <charconv>
#include <fmt/core.h>
#include <string>

int main() {
    std::string text = "9001";
    int value = 0;

    auto [end, ec] = std::from_chars(text.data(), text.data() + text.size(), value);
    fmt::print("from_chars ok = {}, value = {}\n", ec == std::errc{}, value);

    std::string bad = "xyz";
    auto r = std::from_chars(bad.data(), bad.data() + bad.size(), value);
    fmt::print("from_chars on \"xyz\" ok = {}\n", r.ec == std::errc{});
}
```

</CppRun>

Output:

```text
from_chars ok = true, value = 9001
from_chars on "xyz" ok = false
```

---

## Notes & gotchas

- **Trailing junk in `stoi` and `from_chars`:** Both `std::stoi("42abc")` and `std::from_chars` on `"42abc"` succeed with `42` and stop at `'a'`. With `from_chars`, also check `end == text.data() + text.size()` if you require the entire string to be a valid number.
- **`from_chars` does not skip leading whitespace:** Unlike `std::stoi`, `std::from_chars` fails on `" 42"` unless you trim leading spaces first.
- **`compare()` returns an integer, not a `bool`:** `a.compare(b) == 0` means equal — writing `if (a.compare(b))` checks for *inequality*. Prefer `a == b` for readability.

---

## See also

- [std::string basics](/languages/cpp/string/01-basics) — constructing and manipulating `std::string`
- [std::string_view](/languages/cpp/string/05-string-view) — passing non-owning slices into `std::from_chars`
- [Numbers and precision (fmt)](/languages/cpp/fmt/04-numbers-and-precision) — formatting numbers cleanly instead of `std::to_string`

## Official reference

- [cppreference: `compare`](https://en.cppreference.com/cpp/string/basic_string/compare)
- [cppreference: `std::to_string`](https://en.cppreference.com/cpp/string/basic_string/to_string)
- [cppreference: `std::stoi` / `stol`](https://en.cppreference.com/cpp/string/basic_string/stol)
- [cppreference: `std::stof` / `stod`](https://en.cppreference.com/cpp/string/basic_string/stof)
- [cppreference: `std::from_chars`](https://en.cppreference.com/cpp/utility/from_chars)
