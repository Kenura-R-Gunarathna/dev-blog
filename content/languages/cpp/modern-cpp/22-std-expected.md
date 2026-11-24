---
title: "Error handling with std::expected"
date: 2026-11-24
description: "Returning values or typed errors on the stack with C++23 std::expected<T, E>, and composing fallible steps with and_then, transform, and or_else."
tags: [cpp, modern-cpp, expected, cpp23]
lang: cpp
topic: modern-cpp
---

# Error handling with `std::expected` <span class="std-badge">since C++23</span>

`std::expected<T, E>` (in `<expected>`) is a stack-allocated tagged union that holds **either** an expected value of type `T` **or** an error of type `E`. Inspired by Rust's `Result<T, E>`, it gives you explicit, zero-allocation error handling with built-in monadic chaining.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::expected&lt;<i>T</i>, <i>E</i>&gt; <i>fn</i>( ... ) { return <i>value</i>; }</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>return std::unexpected( <i>err</i> );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code><i>exp</i>.and_then( <i>f</i> ).transform( <i>g</i> ).or_else( <i>h</i> ).value_or( <i>fallback</i> )</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **`std::expected<T, E>`** *(1)* — return type declaring both the success type `T` (which may be `void`) and the error type `E`. Returning a `T` constructs the success state directly.
- **`std::unexpected(err)`** *(2)* — wrapper that signals the error state when returning from a function returning `std::expected<T, E>`.
- **Monadic operations** *(3)* — chain fallible steps cleanly without repetitive `if (!res)` checks; the pipeline short-circuits automatically on the first error.

---

## Explanation

Error handling in C++ has long forced a choice between two extremes:
- **C-style error codes + out-pointers** require pre-declaring output variables, invite ignored return values, and bury the happy path under `if (err != OK)` boilerplate.
- **Exceptions** clean up the call site, but introduce hidden control flow and stack-unwinding overhead — so many embedded, kernel, game, and trading codebases disable them with `-fno-exceptions`.

`std::expected<T, E>` stores `T` and `E` in an inline union plus a `bool` flag right on the stack (zero heap allocation). Callers inspect it with `if (res)` or compose it with monadic methods:

| Method | What it does |
| --- | --- |
| `bool(exp)` / `exp.has_value()` | Checks whether a value is held |
| `*exp` / `exp.value()` | Accesses the value (`.value()` throws `std::bad_expected_access` on error) |
| `exp.error()` | Accesses the contained error |
| `exp.value_or(fallback)` | Returns the value, or `fallback` if in error state |
| `.and_then(f)` | Chains another function returning `std::expected` |
| `.transform(f)` | Applies `f` to the value if present |
| `.transform_error(f)` | Applies `f` to the error if present |
| `.or_else(f)` | Recovers from an error by returning a new `std::expected` |

---

## Examples

### 1. The old way: error codes and out-pointers

A three-step pipeline — parse an integer, check that it is positive, and divide `100` by it — written with C-style error codes and out-pointers. Every step pre-declares an output variable, repeats the same check, and returning `-1` throws away *why* the pipeline failed:

<CppRun>

```cpp
#include <charconv>
#include <iostream>
#include <string_view>

enum class ParseError { OK, EmptyInput, InvalidFormat, NotPositive, DivisionByZero };

ParseError parse_int(std::string_view s, int* out) {
    if (!out) return ParseError::InvalidFormat;
    if (s.empty()) return ParseError::EmptyInput;
    int val = 0;
    auto [ptr, ec] = std::from_chars(s.data(), s.data() + s.size(), val);
    if (ec != std::errc{} || ptr != s.data() + s.size()) return ParseError::InvalidFormat;
    *out = val;
    return ParseError::OK;
}

ParseError validate_positive(int val, int* out) {
    if (val <= 0) return ParseError::NotPositive;
    *out = val;
    return ParseError::OK;
}

ParseError divide_100_by(int divisor, int* out) {
    if (divisor == 0) return ParseError::DivisionByZero;
    *out = 100 / divisor;
    return ParseError::OK;
}

int run_pipeline(std::string_view input) {
    int parsed = 0;
    if (parse_int(input, &parsed) != ParseError::OK) return -1;

    int positive = 0;
    if (validate_positive(parsed, &positive) != ParseError::OK) return -1;

    int result = 0;
    if (divide_100_by(positive, &result) != ParseError::OK) return -1;

    return result;
}

int main() {
    std::cout << "\"25\"  -> " << run_pipeline("25") << "\n";
    std::cout << "\"abc\" -> " << run_pipeline("abc") << "\n";
    std::cout << "\"-50\" -> " << run_pipeline("-50") << "\n";
}
```

</CppRun>

Output:

```text
"25"  -> 4
"abc" -> -1
"-50" -> -1
```

### 2. The C++23 way: returning `std::expected<T, E>`

With `std::expected<int, AppError>`, each function returns either its `int` result directly or `std::unexpected(err)` — no out-pointers, no sentinel magic numbers, and the error type is part of the signature:

<CppRun std="c++23">

```cpp
#include <charconv>
#include <expected>
#include <iostream>
#include <string_view>

enum class AppError { EmptyInput, InvalidFormat, NotPositive, DivisionByZero };

std::string_view to_string(AppError err) {
    switch (err) {
        case AppError::EmptyInput:     return "EmptyInput";
        case AppError::InvalidFormat:  return "InvalidFormat";
        case AppError::NotPositive:    return "NotPositive";
        case AppError::DivisionByZero: return "DivisionByZero";
    }
    return "Unknown";
}

std::expected<int, AppError> parse_int(std::string_view s) {
    if (s.empty()) return std::unexpected(AppError::EmptyInput);
    int val = 0;
    auto [ptr, ec] = std::from_chars(s.data(), s.data() + s.size(), val);
    if (ec != std::errc{} || ptr != s.data() + s.size()) {
        return std::unexpected(AppError::InvalidFormat);
    }
    return val;
}

int main() {
    for (std::string_view input : {"42", "", "oops"}) {
        auto res = parse_int(input);
        if (res) {
            std::cout << "\"" << input << "\" -> value: " << *res << "\n";
        } else {
            std::cout << "\"" << input << "\" -> error: " << to_string(res.error()) << "\n";
        }
    }
}
```

</CppRun>

Output:

```text
"42" -> value: 42
"" -> error: EmptyInput
"oops" -> error: InvalidFormat
```

### 3. Monadic pipelines: `and_then`, `transform`, and `or_else`

Compose multiple fallible steps in one readable chain that short-circuits automatically on the first error:

<CppRun std="c++23">

```cpp
#include <charconv>
#include <expected>
#include <iostream>
#include <string>
#include <string_view>

enum class AppError { EmptyInput, InvalidFormat, NotPositive, DivisionByZero };

std::expected<int, AppError> parse_int(std::string_view s) {
    if (s.empty()) return std::unexpected(AppError::EmptyInput);
    int val = 0;
    auto [ptr, ec] = std::from_chars(s.data(), s.data() + s.size(), val);
    if (ec != std::errc{} || ptr != s.data() + s.size()) {
        return std::unexpected(AppError::InvalidFormat);
    }
    return val;
}

std::expected<int, AppError> validate_positive(int val) {
    if (val <= 0) return std::unexpected(AppError::NotPositive);
    return val;
}

std::expected<int, AppError> divide_100_by(int divisor) {
    if (divisor == 0) return std::unexpected(AppError::DivisionByZero);
    return 100 / divisor;
}

int main() {
    auto run = [](std::string_view input) {
        return parse_int(input)
            .and_then(validate_positive)
            .and_then(divide_100_by)
            .value_or(-1);
    };

    std::cout << "pipeline(\"25\")  = " << run("25") << "\n";
    std::cout << "pipeline(\"abc\") = " << run("abc") << "\n";
    std::cout << "pipeline(\"-50\") = " << run("-50") << "\n";

    // Transform on success, convert error, and recover with or_else
    auto compute = [](std::string_view input) -> std::expected<int, std::string> {
        return parse_int(input)
            .transform([](int x) { return x * 10; })
            .transform_error([](AppError) { return std::string("parsing failed"); })
            .or_else([](const std::string&) -> std::expected<int, std::string> {
                return 999; // fallback recovery value
            });
    };

    std::cout << "compute(\"5\")       = " << compute("5").value() << "\n";
    std::cout << "compute(\"invalid\") = " << compute("invalid").value() << "\n";
}
```

</CppRun>

Output:

```text
pipeline("25")  = 4
pipeline("abc") = -1
pipeline("-50") = -1
compute("5")       = 50
compute("invalid") = 999
```

---

## Notes & gotchas

- **Dereferencing `*exp` or calling `exp.error()` without checking is UB:** Use `if (exp)` before `*exp`, or call `.value()` if you want a checked access that throws `std::bad_expected_access<E>` on error.
- **`std::expected<void, E>` is supported:** For operations that succeed without producing a value (like writing to disk), return `{}` on success and `std::unexpected(err)` on failure.
- **`and_then` vs `transform`:** Use `and_then(f)` when `f` returns a `std::expected<U, E>` (with the same error type `E`), and `transform(f)` when `f` returns a plain value `U` that cannot fail.

---

## See also

- [Monadic `std::optional`](/languages/cpp/modern-cpp/26-monadic-optional) — the same `and_then` / `transform` / `or_else` pattern when you don't need an error payload
- [Enums, `std::optional`, and `std::variant`](/languages/cpp/basics/data-types/04-enums-optional-and-variant) — sum types and enum classes in C++
- [`try`, `catch`, and `throw`](/languages/cpp/basics/exceptions/01-try-catch-and-throw) — comparing exception-based error handling

## Official reference

- [cppreference: Standard library header `<expected>`](https://en.cppreference.com/w/cpp/header/expected)
- [cppreference: `std::expected`](https://en.cppreference.com/w/cpp/utility/expected)
- [cppreference: `std::unexpected`](https://en.cppreference.com/w/cpp/utility/expected/unexpected)
