---
title: "substr, insert, erase and replace"
date: 2026-11-09
description: "Slicing out substrings and modifying a std::string in place with insert, replace, erase, resize and clear."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# `substr`, `insert`, `erase` and `replace`

Once you know an index in a `std::string`, you can extract a piece or edit the string directly. `substr` returns a **new** `std::string`, while `insert`, `replace`, `erase`, `resize`, and `clear` mutate the string **in place**.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.substr(<i>pos</i> = 0, <i>count</i> = npos)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.insert(<i>pos</i>, <i>text</i>)   /   <i>s</i>.erase(<i>pos</i>, <i>count</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.replace(<i>pos</i>, <i>count</i>, <i>replacement</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.resize(<i>new_len</i>)   /   <i>s</i>.clear()</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`substr(pos, count)`** *(1)* — copies up to `count` characters starting at `pos` into a new `std::string`. Omitting `count` copies to the end.
- **`insert` / `erase`** *(2)* — inserts `text` before index `pos`, or removes `count` characters starting at `pos`.
- **`replace(pos, count, replacement)`** *(3)* — replaces `count` characters starting at `pos` with `replacement` (which can be shorter or longer).
- **`resize` / `clear`** *(4)* — truncates or pads `s` to `new_len` characters, or empties it to length 0.

---

## Explanation

1. **Second parameter is a length, not an end index:** `s.substr(3, 4)`, `s.erase(3, 4)`, and `s.replace(3, 4, ...)` all operate on *4 characters starting at index 3*, not indices `[3, 4)`.
2. **In-place edits shift trailing characters:** `insert`, `erase`, and `replace` in the middle of a string are `O(n)` because characters after `pos` shift left or right.
3. **Replacing all occurrences:** `std::string` has no built-in `replace_all`. Loop with `find` + `replace`, advancing the next search offset by `pos + to.size()` so you never re-match the replacement text you just inserted.

---

## Examples

### 1. Slicing out a piece with `substr`

`substr` leaves the original string untouched and returns a new copy.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "BTCUSDT";

    fmt::print("substr(0, 3) = {}\n", s.substr(0, 3));   // 3 chars starting at 0
    fmt::print("substr(3)    = {}\n", s.substr(3));      // from index 3 to the end
    fmt::print("original     = {}\n", s);                // unchanged
}
```

</CppRun>

Output:

```text
substr(0, 3) = BTC
substr(3)    = USDT
original     = BTCUSDT
```

### 2. Editing a string in place

`insert`, `replace`, `erase`, `resize`, and `clear` all modify `s` directly.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "BTCUSDT";

    s.insert(3, "/");                // BTC/USDT
    fmt::print("insert:  {}\n", s);

    s.replace(4, 4, "USD");          // 4 chars at index 4 become "USD"
    fmt::print("replace: {}\n", s);

    s.erase(3, 1);                   // remove the "/"
    fmt::print("erase:   {}\n", s);

    s.resize(3);                     // keep the first 3 chars
    fmt::print("resize:  {}\n", s);

    s.clear();
    fmt::print("clear:   size = {}\n", s.size());
}
```

</CppRun>

Output:

```text
insert:  BTC/USDT
replace: BTC/USD
erase:   BTCUSD
resize:  BTC
clear:   size = 0
```

### 3. Replacing every occurrence

Combine `find` and `replace` in a loop, advancing by `pos + to.size()` after each replacement.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string t = "a-b-c-d";
    const std::string from = "-";
    const std::string to   = "::";

    for (auto pos = t.find(from); pos != std::string::npos; pos = t.find(from, pos + to.size())) {
        t.replace(pos, from.size(), to);
    }

    fmt::print("{}\n", t);
}
```

</CppRun>

Output:

```text
a::b::c::d
```

---

## Notes & gotchas

- **Length, not end index:** Coming from Python/JS, it's easy to write `s.substr(start, end)` instead of `s.substr(start, end - start)`.
- **Out-of-range `pos` throws:** Passing `pos > s.size()` to `substr`, `insert`, `erase`, or `replace` throws `std::out_of_range`. (`pos == s.size()` is valid and yields an empty slice.)
- **Zero-allocation slicing:** If you only need to *read* a slice without owning a copy, use `std::string_view::substr` instead — it runs in `O(1)` with no allocation.

---

## See also

- [Searching in a string](/languages/cpp/string/02-searching) — finding positions with `find` and `npos`
- [std::string_view](/languages/cpp/string/05-string-view) — non-owning `O(1)` slicing without copying
- [Characters, case and splitting](/languages/cpp/string/06-characters-and-splitting) — splitting and joining strings

## Official reference

- [cppreference: `substr`](https://en.cppreference.com/cpp/string/basic_string/substr)
- [cppreference: `insert`](https://en.cppreference.com/cpp/string/basic_string/insert)
- [cppreference: `erase`](https://en.cppreference.com/cpp/string/basic_string/erase)
- [cppreference: `replace`](https://en.cppreference.com/cpp/string/basic_string/replace)
