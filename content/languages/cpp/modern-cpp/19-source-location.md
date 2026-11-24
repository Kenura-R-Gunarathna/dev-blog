---
title: "Caller info with std::source_location"
date: 2026-11-24
description: "Replacing __FILE__, __LINE__, and __func__ logging macros with C++20 std::source_location."
tags: [cpp, modern-cpp, source-location, cpp20]
lang: cpp
topic: modern-cpp
---

# Caller info with `std::source_location` <span class="std-badge">since C++20</span>

`std::source_location` (in `<source_location>`) captures the caller's file name, line number, column, and enclosing function name at compile time — letting ordinary, type-safe functions replace `__FILE__`, `__LINE__`, and `__func__` logging macros.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>void <i>log</i>( std::string_view <i>msg</i>, std::source_location <i>loc</i> = std::source_location::current() );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>loc</i>.file_name() / <i>loc</i>.function_name() / <i>loc</i>.line() / <i>loc</i>.column()</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::source_location::current()`** *(1)* — a `consteval` static function. Used as a **default parameter**, C++ evaluates it at the *caller's* site rather than inside the callee.
- **Metadata getters** *(2)* — four lightweight, `constexpr`-friendly accessors for inspecting the captured location.

| Method | Return type | What it returns |
| --- | --- | --- |
| `loc.line()` | `std::uint_least32_t` | Line number at the call site |
| `loc.column()` | `std::uint_least32_t` | Column number at the call site |
| `loc.file_name()` | `const char*` | Source file name |
| `loc.function_name()` | `const char*` | Enclosing function name |

---

## Explanation

For decades, recording where a logger or assertion was called required a preprocessor macro expanding `__FILE__`, `__LINE__`, and `__func__` at the call site. Macros work, but they ignore namespaces and classes, cannot be overloaded, have no type checking, and produce noisy compiler errors.

`std::source_location` works without macros because of a single C++ rule: **default function arguments are evaluated in the context of the caller**. When a caller writes `log_modern("hello")`, the compiler silently fills in `std::source_location::current()` at that exact line and column — while keeping `log_modern` a completely ordinary function that lives in namespaces, supports overloading, and has normal IDE autocomplete.

---

## Examples

### 1. The old way: `__FILE__` and `__LINE__` macros

Without `std::source_location`, you split your logger into an internal function and a macro wrapper that expands `__LINE__` and `__func__` at the call site:

<CppRun>

```cpp
#include <iostream>

void log_internal(const char* msg, int line, const char* func) {
    std::cout << "[line " << line << "] in " << func << "() -> " << msg << "\n";
}

#define LOG_OLD(msg) log_internal(msg, __LINE__, __func__)

int main() {
    LOG_OLD("Database query started");
    LOG_OLD("Query finished");
}
```

</CppRun>

Output:

```text
[line 10] in main() -> Database query started
[line 11] in main() -> Query finished
```

### 2. The C++20 way: default argument at the call site

Placing `std::source_location loc = std::source_location::current()` as a default parameter captures each call site automatically with zero macros:

<CppRun>

```cpp
#include <iostream>
#include <source_location>
#include <string_view>

void log_modern(std::string_view msg,
                std::source_location loc = std::source_location::current()) {
    std::cout << "[line " << loc.line() << ", col " << loc.column()
              << "] in " << loc.function_name() << " -> " << msg << "\n";
}

int main() {
    log_modern("Database query started");
    log_modern("Query finished");
}
```

</CppRun>

Output:

```text
[line 12, col 15] in int main() -> Database query started
[line 13, col 15] in int main() -> Query finished
```

### 3. Combining `std::source_location` with `std::format`

Pairing `std::source_location` with `std::format` gives you a clean, namespaced, macro-free logger in a handful of lines:

<CppRun>

```cpp
#include <format>
#include <iostream>
#include <source_location>
#include <string_view>

namespace logger {

void info(std::string_view msg,
          std::source_location loc = std::source_location::current()) {
    std::cout << std::format("[{}:{}] {} -> {}\n",
                             loc.file_name(), loc.line(), loc.function_name(), msg);
}

} // namespace logger

void process_order() {
    logger::info("Validating order payload");
}

int main() {
    logger::info("User logged in");
    process_order();
}
```

</CppRun>

Output:

```text
[example.cpp:21] int main() -> User logged in
[example.cpp:17] void process_order() -> Validating order payload
```

---

## Notes & gotchas

- **Variadic functions need a helper struct:** Because a parameter pack (`Args&&...`) must come last, you cannot put a defaulted `std::source_location` after `Args&&...`. Wrap the format string in a tiny struct with an implicit `consteval` constructor that takes `std::source_location = std::source_location::current()`.
- **Output format is implementation-defined:** `function_name()` (e.g. `int main()` on GCC vs `main` elsewhere), `file_name()` path style, and `column()` offsets vary slightly by compiler and build flags.
- **Don't call `current()` inside the function body:** Calling `std::source_location::current()` inside `log_modern` records `log_modern`'s own line number instead of the caller's.

---

## See also

- [String formatting with `std::format`](/languages/cpp/modern-cpp/18-std-format) — formatting log messages safely at compile time
- [`consteval` and `constinit`](/languages/cpp/modern-cpp/07-consteval-and-constinit) — how `consteval` guarantees compile-time evaluation
- [spdlog macros and source location](/languages/cpp/spdlog/07-macros-and-source-location) — capturing caller metadata in production logging

## Official reference

- [cppreference: Standard library header `<source_location>`](https://en.cppreference.com/w/cpp/header/source_location)
- [cppreference: `std::source_location`](https://en.cppreference.com/w/cpp/utility/source_location)
- [cppreference: `std::source_location::current`](https://en.cppreference.com/w/cpp/utility/source_location/current)
