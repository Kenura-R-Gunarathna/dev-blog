---
title: "std::string_view"
date: 2026-11-09
description: "A non-owning window onto characters: cheap to pass and slice, as long as it doesn't outlive the text."
tags: [cpp, string]
lang: cpp
topic: stdlib
---

# `std::string_view`

A `std::string_view` (from `<string_view>`) is a tiny, non-owning window onto a sequence of characters — just a pointer and a length. Passing or slicing it costs nothing and never allocates, as long as the underlying characters stay alive.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>void <i>fn</i>(std::string_view <i>s</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>.substr(<i>pos</i>, <i>count</i>)   /   <i>v</i>.remove_prefix(<i>n</i>)   /   <i>v</i>.remove_suffix(<i>n</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **Pass by value** *(1)* — `std::string_view` is just two words (pointer + size), so pass it by value rather than `const std::string_view&`. Accepts `std::string`, string literals, and `const char*` without copying.
- **`O(1)` slicing** *(2)* — `substr`, `remove_prefix`, and `remove_suffix` only adjust the pointer/length; they never allocate and never modify the underlying text.

---

## Explanation

1. **Zero-copy function parameters:** Replacing `const std::string&` with `std::string_view` for read-only parameters lets callers pass a string literal `"BTC"` without constructing a temporary `std::string`.
2. **Non-owning means lifetime matters:** `std::string_view` does *not* keep its target string alive. If the source `std::string` is destroyed or reallocated, the view dangles.
3. **Rule of thumb:** Use `std::string_view` for **function parameters** that only read text, and `std::string` for data you **store in structs or return from functions**.

---

## Examples

### 1. Passing text without copying

A function taking `std::string_view` accepts a `std::string`, a string literal, or a temporary string with zero copies.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <string_view>

// takes anything string-like, copies nothing
void shout(std::string_view s) {
    fmt::print("{} ({} chars)\n", s, s.size());
}

int main() {
    std::string owned = "BTCUSDT";
    shout(owned);                 // from a std::string
    shout("literal");             // from a string literal
    shout(owned.substr(0, 3));    // from a temporary std::string
}
```

</CppRun>

Output:

```text
BTCUSDT (7 chars)
literal (7 chars)
BTC (3 chars)
```

### 2. Slicing in `O(1)`

`remove_prefix` and `substr` shift the view's window without touching `owned` or allocating memory.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <string_view>

int main() {
    std::string owned = "BTCUSDT";

    std::string_view v = owned;
    v.remove_prefix(3);                                        // shifts the window only
    fmt::print("view: {}, owned: {}\n", v, owned);

    std::string_view head = std::string_view(owned).substr(0, 3);  // O(1), no allocation
    fmt::print("head: {}\n", head);
    fmt::print("find U: {}\n", head.find('U') == std::string_view::npos ? "not found" : "found");
}
```

</CppRun>

Output:

```text
view: USDT, owned: BTCUSDT
head: BTC
find U: not found
```

### 3. The one trap: dangling views

Returning a `std::string_view` to a local `std::string` is undefined behavior because `s` is destroyed on return:

```cpp
std::string_view bad() {
    std::string s = "temporary";
    return s;            // danger: s is destroyed here, leaving the view dangling
}
```

---

## Notes & gotchas

- **Not guaranteed to be null-terminated:** Unlike `std::string::c_str()`, `v.data()` may *not* end with `'\0'` (especially after `substr` or `remove_suffix`). Never pass `v.data()` to a C API that expects a null-terminated `const char*`.
- **Watch temporary `std::string` lifetimes:** `std::string_view v = make_string();` immediately dangles at the semicolon because the temporary `std::string` is destroyed.
- **Explicit conversion back to `std::string`:** Converting a `std::string_view` to a `std::string` is explicit (`std::string(v)`) so allocations never happen silently.

---

## See also

- [std::string basics](/languages/cpp/string/01-basics) — owning strings when you need to store or mutate text
- [Pointers and lifetimes](/languages/cpp/basics/memory/02-pointers-and-lifetimes) — why non-owning views and pointers can dangle
- [std::string and std::string_view](/languages/cpp/modern-cpp/14-string-and-string-view) — deeper comparison in modern C++

## Official reference

- [cppreference: `std::basic_string_view` (`std::string_view`)](https://en.cppreference.com/cpp/string/basic_string_view)
