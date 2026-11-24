---
title: "Characters, case and splitting"
date: 2026-11-09
description: "Looping over characters, changing case, counting digits, and splitting and joining strings."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# Characters, case and splitting

A `std::string` is a contiguous sequence of `char`, so range-based loops and `<algorithm>` functions work on it just like on a `std::vector`. Together with `<cctype>` helpers and a tiny `find`/`substr` loop, you can handle casing, character classification, splitting, and joining cleanly.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for (char <i>c</i> : <i>s</i>) { ... }</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::transform(<i>s</i>.begin(), <i>s</i>.end(), <i>s</i>.begin(), [](unsigned char c) { return std::toupper(c); });</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::count_if(<i>s</i>.begin(), <i>s</i>.end(), [](unsigned char c) { return std::isdigit(c); })</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Character loop** *(1)* — iterates over every `char` in `s` (use `char& c` to modify characters in place).
- **`std::transform` + `<cctype>`** *(2)* — applies a character transformation like `std::toupper` or `std::tolower` across the string.
- **`std::count_if` + `<cctype>`** *(3)* — counts characters matching a predicate like `std::isdigit`, `std::isalpha`, or `std::isspace`.

---

## Explanation

1. **Always cast to `unsigned char` for `<cctype>`:** Functions like `std::toupper` and `std::isdigit` expect an `int` representable as `unsigned char` (or `EOF`). Accepting `unsigned char c` in the lambda prevents undefined behavior on platforms where `char` is signed.
2. **Splitting strings:** `std::string` has no built-in `.split()` method. A 6-line helper using `find(delim, start)` and `substr(start, pos - start)` is the standard idiom and preserves empty fields (like `",,"`).
3. **Joining strings:** `fmt::join(parts, sep)` (from `<fmt/ranges.h>`) formats a container of strings separated by `sep` without trailing delimiters.

---

## Examples

### 1. Looping over characters

Iterate directly over every `char` in a `std::string` with a range-based `for` loop.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "Order 66";

    for (char c : s) {
        fmt::print("{} ", c);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
O r d e r   6 6 
```

### 2. Changing case and counting characters

Combine `std::transform` / `std::count_if` with `<cctype>` helpers using an `unsigned char` lambda parameter.

<CppRun>

```cpp
#include <algorithm>
#include <cctype>
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "Order 66 at 12:30";

    std::string up = s;
    std::transform(up.begin(), up.end(), up.begin(),
                   [](unsigned char c) { return std::toupper(c); });
    fmt::print("{}\n", up);

    auto digits = std::count_if(s.begin(), s.end(),
                                [](unsigned char c) { return std::isdigit(c); });
    fmt::print("digits: {}\n", digits);
}
```

</CppRun>

Output:

```text
ORDER 66 AT 12:30
digits: 6
```

### 3. Splitting and joining strings

Split on a delimiter with `find` + `substr`, and stitch pieces back together with `fmt::join`.

<CppRun>

```cpp
#include <fmt/format.h>
#include <fmt/ranges.h>
#include <string>
#include <vector>

std::vector<std::string> split(const std::string& s, char delim) {
    std::vector<std::string> parts;
    std::size_t start = 0;
    for (auto pos = s.find(delim); pos != std::string::npos; pos = s.find(delim, start)) {
        parts.push_back(s.substr(start, pos - start));
        start = pos + 1;
    }
    parts.push_back(s.substr(start));        // the last piece
    return parts;
}

int main() {
    auto parts = split("BTC,ETH,SOL,,XRP", ',');
    fmt::print("{} parts: {}\n", parts.size(), parts);
    fmt::print("joined: {}\n", fmt::join(parts, " | "));
}
```

</CppRun>

Output:

```text
5 parts: ["BTC", "ETH", "SOL", "", "XRP"]
joined: BTC | ETH | SOL |  | XRP
```

---

## Notes & gotchas

- **Never pass `&std::toupper` directly to `std::transform`:** Taking the address of a standard library function is disallowed, and passing a signed `char` directly is UB for non-ASCII bytes. Always wrap it in `[](unsigned char c) { return std::toupper(c); }`.
- **ASCII only:** `<cctype>` operates on single bytes in the current C locale — it does not handle multi-byte UTF-8 case folding (like `'ß'` or accented letters).
- **Zero-copy splitting:** If the source string outlives the result, returning `std::vector<std::string_view>` from `split` avoids allocating a `std::string` for every token.

---

## See also

- [Searching in a string](/languages/cpp/string/02-searching) — `find` and `npos` used in the split loop
- [substr, insert, erase and replace](/languages/cpp/string/03-substr-and-editing) — how `substr` slices pieces out
- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — iterating cleanly over containers and strings

## Official reference

- [cppreference: `std::toupper`](https://en.cppreference.com/cpp/string/byte/toupper)
- [cppreference: `std::isdigit`](https://en.cppreference.com/cpp/string/byte/isdigit)
- [cppreference: `std::transform`](https://en.cppreference.com/cpp/algorithm/transform)
- [cppreference: `std::count_if`](https://en.cppreference.com/cpp/algorithm/count)
- [fmt: `fmt::join`](https://fmt.dev/12.0/api/#join)
