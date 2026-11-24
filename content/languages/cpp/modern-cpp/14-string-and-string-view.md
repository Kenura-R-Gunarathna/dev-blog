---
title: "std::string and std::string_view"
date: 2026-11-24
description: "Leaving null-terminated char* buffers behind — safe dynamic text with std::string and zero-copy slicing with std::string_view."
tags: [cpp, modern-cpp, strings, string-view]
lang: cpp
topic: modern-cpp
---

# `std::string` and `std::string_view` <span class="std-badge">since C++17</span>

Modern C++ replaces error-prone null-terminated `char*` buffers with two complementary types: **`std::string`** for owning and mutating text safely, and **`std::string_view`** for zero-copy reading and `O(1)` slicing.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::string <i>s</i> = "<i>text</i>";</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::string_view <i>sv</i> = <i>str</i>;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code><i>sv</i>.starts_with(<i>prefix</i>) / <i>sv</i>.ends_with(<i>suffix</i>)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>sv</i>.remove_prefix(<i>n</i>) / <i>sv</i>.remove_suffix(<i>n</i>)</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **(1) `std::string`** (`<string>`) — owns its character buffer, tracks length in `O(1)`, grows automatically, and frees memory via RAII.
- **(2) `std::string_view`** (`<string_view>`) — non-owning `(const char*, std::size_t)` pair (16 bytes); accepts string literals, `std::string`, and `const char*` with zero allocations.
- **(3) `.starts_with()` / `.ends_with()`** — C++20 prefix and suffix checks on both `std::string` and `std::string_view`.
- **(4) `.remove_prefix()` / `.remove_suffix()`** — shrinks a `std::string_view` in `O(1)` by advancing the pointer or decreasing the length, without modifying the underlying characters.

---

## Explanation

In C, strings are null-terminated `char*` pointers: `strlen` scans in `O(n)`, fixed buffers invite overflows, and extracting a substring requires `malloc`, `strncpy`, `'\0'`, and `free`.

Modern C++ separates **owning text** from **viewing text**:

| Type | Ownership | Typical size | Best used for |
| --- | --- | --- | --- |
| **`std::string`** | Owns its memory on the heap (plus SSO for short strings) | 24–32 bytes | Building, concatenating, or modifying text |
| **`std::string_view`** | Non-owning view (pointer + length) | 16 bytes | Reading or slicing text with **zero copies** |

---

## Examples

### 1. Zero-copy substrings: `malloc` + `strncpy` vs `std::string_view`

`std::string_view::substr()` performs `O(1)` pointer arithmetic — zero heap allocations, zero copies, and nothing to `free()`.

<CppRun>

```cpp
#include <cstdlib>
#include <cstring>
#include <fmt/core.h>
#include <string_view>

namespace old_way {
    char* extract_substring(const char* str, std::size_t start, std::size_t length) {
        char* sub = static_cast<char*>(std::malloc(length + 1));
        if (!sub) return nullptr;
        std::strncpy(sub, str + start, length);
        sub[length] = '\0'; // Mandatory null terminator
        return sub;
    }
}

namespace modern {
    // 0 heap allocations: returns a 16-byte view into existing characters
    std::string_view extract_substring(std::string_view str, std::size_t start, std::size_t length) {
        return str.substr(start, length);
    }
}

int main() {
    const char* full_text = "Modern C++20 for C Programmers";

    char* old_sub = old_way::extract_substring(full_text, 7, 5);
    std::string_view new_sub = modern::extract_substring(full_text, 7, 5);

    fmt::print("old_way: {}\n", old_sub);
    fmt::print("modern:  {}\n", new_sub);

    std::free(old_sub); // Easy to forget in C
}
```

</CppRun>

Output:

```text
old_way: C++20
modern:  C++20
```

### 2. Safe concatenation: `strlen` + `malloc` vs `std::string`

Accept `std::string_view` parameters so callers can pass any string type, reserve once, and return an owning `std::string`.

<CppRun>

```cpp
#include <cstdlib>
#include <cstring>
#include <fmt/core.h>
#include <string>
#include <string_view>

namespace old_way {
    char* concatenate(const char* a, const char* b) {
        std::size_t len_a = std::strlen(a); // O(n) scan
        std::size_t len_b = std::strlen(b); // O(n) scan
        char* result = static_cast<char*>(std::malloc(len_a + len_b + 1));
        if (!result) return nullptr;
        std::strcpy(result, a);
        std::strcat(result, b);
        return result;
    }
}

namespace modern {
    std::string concatenate(std::string_view a, std::string_view b) {
        std::string result;
        result.reserve(a.size() + b.size()); // Single allocation
        result += a;
        result += b;
        return result;
    }
}

int main() {
    char* old_joined = old_way::concatenate("Hello, ", "World!");
    std::string new_joined = modern::concatenate("Hello, ", "World!");

    fmt::print("old_way: {}\n", old_joined);
    fmt::print("modern:  {}\n", new_joined);

    std::free(old_joined);
}
```

</CppRun>

Output:

```text
old_way: Hello, World!
modern:  Hello, World!
```

### 3. C++20 prefix and suffix helpers

Combine `.starts_with()` / `.ends_with()` with `.remove_prefix()` / `.remove_suffix()` to trim paths in `O(1)` without copying.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string_view>

int main() {
    std::string_view path = "src/main.cpp";

    fmt::print("starts with src/? {}\n", path.starts_with("src/"));
    fmt::print("ends with .cpp?   {}\n", path.ends_with(".cpp"));

    // Shrink the view in O(1) without allocating or mutating the original text
    if (path.starts_with("src/")) path.remove_prefix(4);
    if (path.ends_with(".cpp"))   path.remove_suffix(4);

    fmt::print("stem: {}\n", path);
}
```

</CppRun>

Output:

```text
starts with src/? true
ends with .cpp?   true
stem: main
```

---

## Notes & gotchas

- **Pass `std::string_view` by value:** It is only 16 bytes (pointer + length) — write `std::string_view sv`, not `const std::string_view& sv`.
- **Not guaranteed null-terminated:** Because `std::string_view` can slice the middle of a string, `sv.data()` may *not* end with `'\0'`. Don't pass `sv.data()` to C APIs expecting a null-terminated `const char*` (convert to `std::string` first if a C API requires `c_str()`).
- **Watch lifetimes:** `std::string_view` does not own its characters. Never bind a `string_view` to a temporary `std::string` (e.g., `std::string_view sv = make_string();` immediately dangles) or return a `string_view` to a local `std::string`.

---

## See also

- [`std::string_view` deep dive](/languages/cpp/string/05-string-view) — more slicing and lifetime patterns
- [`std::string` basics](/languages/cpp/string/01-basics) — constructing, indexing, and modifying strings
- [`std::span`](/languages/cpp/modern-cpp/04-span) — the general-purpose non-owning view for any contiguous array

## Official reference

- [`std::basic_string` (cppreference)](https://en.cppreference.com/w/cpp/string/basic_string)
- [`std::basic_string_view` (cppreference)](https://en.cppreference.com/w/cpp/string/basic_string_view)
