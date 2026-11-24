---
title: "Searching in a string"
date: 2026-11-09
description: "Finding substrings and characters with find, rfind, find_first_of, npos, starts_with and ends_with."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# Searching in a string

`std::string` includes built-in methods for finding characters, substrings, prefixes, and suffixes. When a search finds nothing, it returns the sentinel **`std::string::npos`** rather than `-1`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.find(<i>needle</i>, <i>pos</i> = 0)   /   <i>s</i>.rfind(<i>needle</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.find_first_of(<i>chars</i>, <i>pos</i> = 0)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.starts_with(<i>prefix</i>)   /   <i>s</i>.ends_with(<i>suffix</i>)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`find` / `rfind`** *(1)* — searches left-to-right or right-to-left for a character or substring; returns its 0-based index or `std::string::npos`.
- **`find_first_of`** *(2)* — returns the index of the first character in `s` that matches *any* character in `chars` (not the whole substring).
- **`starts_with` / `ends_with`** *(3)* — returns `bool`, cleanly checking prefixes and suffixes without index math.

---

## Explanation

1. **Always check against `std::string::npos`:** Search methods return `std::size_t` (unsigned). When nothing matches, they return `std::string::npos` — never compare against `-1` or `0` (index `0` is a valid match at the start of the string!).
2. **Finding every match:** Pass an optional starting index `pos` as the second argument to `find(needle, pos)`. Advancing by `pos + 1` (or `pos + needle.size()` for non-overlapping matches) walks every occurrence in a loop.
3. **Prefer `starts_with` / `ends_with` (and `contains` in C++23):** They express intent directly and avoid off-by-one bugs.

---

## Examples

### 1. Finding substrings and characters

Search from the left with `find`, from the right with `rfind`, for any delimiter with `find_first_of`, and test misses against `npos`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "BTCUSDT-perp-BTCUSDT";

    auto first = s.find("BTC");
    auto last  = s.rfind("BTC");
    fmt::print("first at {}, last at {}\n", first, last);

    auto dash = s.find('-');
    fmt::print("first dash at {}\n", dash);
    fmt::print("first of \"-_\" at {}\n", s.find_first_of("-_"));

    if (s.find("ETH") == std::string::npos) {
        fmt::print("no ETH in {}\n", s);
    }
}
```

</CppRun>

Output:

```text
first at 0, last at 13
first dash at 7
first of "-_" at 7
no ETH in BTCUSDT-perp-BTCUSDT
```

### 2. Checking prefixes and suffixes

C++20's `starts_with` and `ends_with` check prefixes and suffixes directly.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "BTCUSDT-perp-BTCUSDT";

    fmt::print("starts with BTC: {}\n", s.starts_with("BTC"));
    fmt::print("ends with perp:  {}\n", s.ends_with("perp"));
}
```

</CppRun>

Output:

```text
starts with BTC: true
ends with perp:  false
```

### 3. Finding every match in a loop

Pass `pos + 1` as the starting offset to step through every occurrence in `s`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "BTCUSDT-perp-BTCUSDT";

    int count = 0;
    for (auto pos = s.find("BTC"); pos != std::string::npos; pos = s.find("BTC", pos + 1)) {
        fmt::print("match at index {}\n", pos);
        ++count;
    }
    fmt::print("BTC appears {} times\n", count);
}
```

</CppRun>

Output:

```text
match at index 0
match at index 13
BTC appears 2 times
```

---

## Notes & gotchas

- **`find_first_of` searches for a character set, not a substring:** `s.find_first_of("abc")` matches the first `'a'`, `'b'`, *or* `'c'`, not `"abc"`. Use `find("abc")` for a full substring.
- **Don't treat the return value as a `bool`:** `if (s.find("BTC"))` is *false* when `"BTC"` is found at index `0` and *true* when it's not found (`npos` is nonzero)! Always write `!= std::string::npos`.
- **Substring checks in C++23** <span class="std-badge">since C++23</span>: C++23 adds `s.contains("BTC")` so you don't even have to write `!= std::string::npos` for simple membership tests.

---

## See also

- [std::string basics](/languages/cpp/string/01-basics) — constructing, appending, and indexing strings
- [substr, insert, erase and replace](/languages/cpp/string/03-substr-and-editing) — using found indices to slice or replace text
- [Characters, case and splitting](/languages/cpp/string/06-characters-and-splitting) — splitting a string on a delimiter with `find`

## Official reference

- [cppreference: `find`](https://en.cppreference.com/cpp/string/basic_string/find)
- [cppreference: `rfind`](https://en.cppreference.com/cpp/string/basic_string/rfind)
- [cppreference: `find_first_of`](https://en.cppreference.com/cpp/string/basic_string/find_first_of)
- [cppreference: `npos`](https://en.cppreference.com/cpp/string/basic_string/npos)
- [cppreference: `starts_with` / `ends_with`](https://en.cppreference.com/cpp/string/basic_string/starts_with)
