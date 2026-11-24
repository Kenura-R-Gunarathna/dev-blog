---
title: "std::string basics"
date: 2026-11-09
description: "Creating, joining, appending to, and indexing a std::string — plus [] versus at()."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# `std::string` basics

`std::string` (from `<string>`) is C++'s standard owning text type. Unlike raw C character arrays, it manages its own memory, tracks its length, and grows automatically as you append characters.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::string <i>s</i> = "<i>text</i>";   /   std::string <i>s</i>(<i>n</i>, '<i>c</i>');</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.push_back('<i>c</i>');   /   <i>s</i> += <i>other</i>;   /   <i>s</i>.append(<i>other</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>[<i>i</i>]   /   <i>s</i>.at(<i>i</i>)   /   <i>s</i>.front()   /   <i>s</i>.back()</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Construction** *(1)* — initializes from a string literal or repeats character `c` `n` times. Query length with `s.size()` and emptiness with `s.empty()`.
- **Appending in place** *(2)* — adds a single character (`push_back`) or text (`+=`, `append`) to the end of `s` without constructing a brand-new string.
- **Character access** *(3)* — `s[i]` is unchecked (fast, UB out of bounds); `s.at(i)` checks bounds and throws `std::out_of_range`; `front()` and `back()` access the first and last characters.

---

## Explanation

1. **Concatenation vs. in-place append:** `a + b` allocates and returns a new `std::string`, while `s += text`, `s.append(text)`, and `s.push_back(c)` grow `s` in place (often avoiding reallocation thanks to spare capacity).
2. **Reading and mutating characters:** `s[i]`, `s.at(i)`, `s.front()`, and `s.back()` all return references to `char`, so you can overwrite characters directly (e.g. `s[0] = 'J'`).
3. **Bounds checking:** Use `s[i]` when you already know `i < s.size()`, and `s.at(i)` when an index comes from untrusted input and you want an exception on out-of-range access.

---

## Examples

### 1. Creating and joining strings

Construct strings from literals or repeated characters, concatenate with `+`, and inspect `size()` / `empty()`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string a = "Hello";
    std::string b("World");
    std::string c(3, '!');            // three '!' characters

    std::string s = a + ", " + b + c;
    fmt::print("{}\n", s);
    fmt::print("size = {}, empty = {}\n", s.size(), s.empty());
}
```

</CppRun>

Output:

```text
Hello, World!!!
size = 15, empty = false
```

### 2. Appending in place

Use `push_back` for a single character and `+=` or `append` for strings.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

int main() {
    std::string s = "Hello, World!!!";

    s.push_back('?');
    s += " ok";
    s.append(" really");

    fmt::print("{}\n", s);
}
```

</CppRun>

Output:

```text
Hello, World!!!? ok really
```

### 3. Reading and changing characters: `[]` vs. `at()`

Overwrite a character with `[]`, read ends with `front()`/`back()`, and catch `std::out_of_range` from `at()`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <string>

int main() {
    std::string s = "Hello, World";
    s[0] = 'J';                       // modify a character in place
    fmt::print("front = {}, back = {}, s = {}\n", s.front(), s.back(), s);

    try {
        s.at(1000);                   // checked access
    } catch (const std::out_of_range& e) {
        fmt::print("at() threw: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
front = J, back = d, s = Jello, World
at() threw: basic_string
```

---

## Notes & gotchas

- **Exception message varies by standard library:** `e.what()` on `std::out_of_range` prints `"basic_string"` on libc++, while libstdc++ and MSVC include the index and length.
- **Calling `front()` or `back()` on an empty string is UB:** Always check `!s.empty()` first.
- **Small String Optimization (SSO):** Short strings (typically up to 15–22 bytes depending on the standard library) are stored inline inside the `std::string` object itself with zero heap allocation.

---

## See also

- [Searching in a string](/languages/cpp/string/02-searching) — `find`, `rfind`, `npos`, `starts_with`, and `ends_with`
- [substr, insert, erase and replace](/languages/cpp/string/03-substr-and-editing) — slicing and editing strings in place
- [std::string_view](/languages/cpp/string/05-string-view) — passing and slicing text without copying

## Official reference

- [cppreference: `std::basic_string` (`std::string`)](https://en.cppreference.com/cpp/string/basic_string)
- [cppreference: `std::string::at`](https://en.cppreference.com/cpp/string/basic_string/at)
