---
title: "try, catch, and throw"
date: 2026-11-24
description: "Signaling and handling runtime errors with try/catch/throw, why you throw by value and catch by const&, standard exception types, and writing a custom exception class."
tags: [cpp, basics, exceptions, error-handling]
lang: cpp
topic: fundamentals
---

# `try`, `catch`, and `throw`

Exceptions separate normal control flow from error handling: when a function encounters a failure it cannot recover from locally, `throw` unwinds the call stack until a matching `catch` block handles it. Follow C++'s golden rule — **throw by value, catch by `const&`** — and derive custom exceptions from `std::runtime_error`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>throw <i>ExceptionType</i>(<i>args</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>try { <i>statements</i> } catch ( const <i>ExceptionType</i>&amp; <i>e</i> ) { <i>handler</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>throw;</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`throw ExceptionType(args);`** *(1)* — constructs an exception object by value and immediately begins unwinding the stack.
- **`try { ... } catch (const T& e) { ... }`** *(2)* — monitors the `try` block and catches the first matching handler from top to bottom without copying or slicing.
- **Bare `throw;`** *(3)* — rethrows the currently active exception from inside a `catch` block, preserving its exact dynamic type.

---

## Explanation

1. **Immediate jump to `catch`:** Once `throw` executes, the rest of the `try` block is skipped and C++ walks up the call stack to find the first matching `catch` block.
2. **Throw by value, catch by `const&`:** Throwing by value lets C++ manage the exception object's lifetime automatically (never `throw new ...`). Catching by `const std::exception&` avoids copies and prevents **object slicing**, so `.what()` dispatches polymorphically.
3. **Order `catch` blocks most-specific first:** Handlers are checked top-to-bottom. Put derived types like `std::invalid_argument` and `std::out_of_range` above the base `std::exception`.
4. **Custom exceptions:** Inherit from `std::runtime_error` to attach structured fields (like an HTTP status code) while keeping `.what()` and `const std::exception&` compatibility for free.

---

## Examples

### 1. Throwing and catching basics

Signal division by zero with `std::invalid_argument` and inspect `.what()` in `catch`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>

double divide(double a, double b) {
    if (b == 0.0) {
        throw std::invalid_argument("cannot divide by zero");
    }
    return a / b;
}

int main() {
    try {
        fmt::print("10 / 2 = {}\n", divide(10.0, 2.0));
        fmt::print("10 / 0 = {}\n", divide(10.0, 0.0)); // throws here
        fmt::print("this line never runs\n");
    } catch (const std::invalid_argument& e) {
        fmt::print("error: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
10 / 2 = 5
error: cannot divide by zero
```

### 2. Throw by value, catch by `const&`

Catching a derived `std::out_of_range` via `const std::exception&` preserves polymorphism and its full `.what()` message.

<CppRun>

```cpp
#include <exception>
#include <fmt/core.h>
#include <stdexcept>

void load_slot(int index) {
    if (index < 0 || index >= 4) {
        throw std::out_of_range("slot index must be between 0 and 3");
    }
}

int main() {
    try {
        load_slot(9);
    } catch (const std::exception& e) {
        // Polymorphism works because we caught by const reference
        fmt::print("caught std::exception: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
caught std::exception: slot index must be between 0 and 3
```

### 3. Standard exception types and stacked `catch` blocks

Stack specific handlers (`std::invalid_argument`, `std::out_of_range`) before the general `std::exception` fallback.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <string>
#include <vector>

std::string get_user(const std::vector<std::string>& users, int index) {
    if (index < 0) {
        throw std::invalid_argument("index cannot be negative");
    }
    if (static_cast<size_t>(index) >= users.size()) {
        throw std::out_of_range("user index out of range");
    }
    return users[index];
}

int main() {
    std::vector<std::string> users = {"alice", "bob"};

    for (int idx : {1, -1, 5}) {
        try {
            fmt::print("user[{}] = {}\n", idx, get_user(users, idx));
        } catch (const std::invalid_argument& e) {
            fmt::print("bad input: {}\n", e.what());
        } catch (const std::out_of_range& e) {
            fmt::print("bounds error: {}\n", e.what());
        } catch (const std::exception& e) {
            fmt::print("other error: {}\n", e.what());
        }
    }
}
```

</CppRun>

Output:

```text
user[1] = bob
bad input: index cannot be negative
bounds error: user index out of range
```

### 4. Writing a custom exception class

Derive `HttpError` from `std::runtime_error` to carry a `status_code()` alongside `.what()`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <string>

class HttpError : public std::runtime_error {
public:
    HttpError(int status_code, const std::string& message)
        : std::runtime_error(message), status_code_(status_code) {}

    int status_code() const noexcept { return status_code_; }

private:
    int status_code_;
};

void fetch_profile(int user_id) {
    if (user_id == 0) {
        throw HttpError(404, "profile not found");
    }
}

int main() {
    try {
        fetch_profile(0);
    } catch (const HttpError& e) {
        fmt::print("HTTP {}: {}\n", e.status_code(), e.what());
    }
}
```

</CppRun>

Output:

```text
HTTP 404: profile not found
```

---

## Notes & gotchas

- **Rethrow with bare `throw;`, never `throw e;`:** Writing `throw e;` inside `catch (const std::exception& e)` slices `e` into a base `std::exception` copy; bare `throw;` preserves the original derived exception.
- **Uncaught exceptions call `std::terminate`:** If an exception escapes `main()` without a matching `catch`, the program aborts immediately.
- **Don't catch `...` and swallow silently:** `catch (...)` catches every exception type, which is useful at FFI/thread boundaries to log or translate errors — never as a silent no-op.

---

## See also

- [noexcept and RAII exception safety](/languages/cpp/basics/exceptions/02-noexcept-and-raii-safety) — stack unwinding, `noexcept` moves, and `std::expected`
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — automatic cleanup when exceptions unwind the stack
- [`std::expected`](/languages/cpp/modern-cpp/22-std-expected) — C++23 return-value error handling without exceptions

## Official reference

- [cppreference: `try` block and exception handling](https://en.cppreference.com/w/cpp/language/try)
- [cppreference: `throw` expression](https://en.cppreference.com/w/cpp/language/throw)
- [cppreference: `std::exception`](https://en.cppreference.com/w/cpp/error/exception)
- [cppreference: Standard exception types (`<stdexcept>`)](https://en.cppreference.com/w/cpp/header/stdexcept)
