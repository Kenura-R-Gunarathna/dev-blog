---
title: "noexcept and RAII exception safety"
date: 2026-11-24
description: "How stack unwinding and RAII clean up resources automatically when exceptions fire, why move constructors should be noexcept, and when to prefer std::expected."
tags: [cpp, basics, exceptions, noexcept, raii]
lang: cpp
topic: fundamentals
---

# `noexcept` and RAII exception safety

When an exception unwinds the call stack, C++ automatically destroys every local object in reverse order — making **RAII** the foundation of leak-free exception safety without needing a `finally` keyword. Marking non-throwing operations (especially move constructors) **`noexcept`** unlocks fast moves in standard containers, while `std::optional` and `std::expected` handle routine, expected errors cleanly.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ret</i> <i>func</i>( <i>params</i> ) noexcept;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>( <i>T</i>&amp;&amp; <i>other</i> ) noexcept;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>ret</i> <i>func</i>( <i>params</i> ) noexcept( <i>bool_expr</i> );</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Unconditional `noexcept`** *(1)* — promises the function will never emit an exception; if one escapes anyway, `std::terminate()` is called immediately.
- **`noexcept` move constructor** *(2)* — lets `std::vector` and other containers *move* elements during reallocation instead of falling back to copying.
- **Conditional `noexcept(expr)`** *(3)* — used in generic/template code to propagate `noexcept` only when the underlying operations are themselves `noexcept`.

---

## Explanation

1. **Stack unwinding + RAII:** As an exception travels up the call stack toward a `catch`, every already-constructed local object has its destructor called in LIFO order, automatically releasing files, locks, and memory.
2. **Why `std::vector` checks `noexcept` on moves:** To preserve the strong exception guarantee during buffer reallocation, `std::vector` uses `std::move_if_noexcept` — it only moves elements if the move constructor is `noexcept`, otherwise it copies every element.
3. **Exceptions vs. return values:** Use exceptions for genuinely rare, unexpected failures that cannot be handled locally. Use `std::optional` or C++23's `std::expected` for routine, expected failures (like parsing user input or cache misses).

---

## Examples

### 1. Stack unwinding and automatic RAII cleanup

Both `ScopedResource` objects are released in reverse order *before* the `catch` block runs.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <string>
#include <utility>

struct ScopedResource {
    std::string name;

    explicit ScopedResource(std::string n) : name(std::move(n)) {
        fmt::print("acquired {}\n", name);
    }

    ~ScopedResource() {
        fmt::print("released {}\n", name);
    }
};

void run_job() {
    ScopedResource file("config.txt");
    ScopedResource lock("db_lock");

    fmt::print("doing work...\n");
    throw std::runtime_error("disk full");
}

int main() {
    try {
        run_job();
    } catch (const std::exception& e) {
        fmt::print("caught: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
acquired config.txt
acquired db_lock
doing work...
released db_lock
released config.txt
caught: disk full
```

### 2. Why move constructors need `noexcept`

Watch `std::vector` copy `SlowMove` (non-`noexcept` move) during reallocation, while moving `FastMove` (`noexcept` move).

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

struct SlowMove {
    SlowMove() = default;
    SlowMove(const SlowMove&) { fmt::print("SlowMove: copied\n"); }
    SlowMove(SlowMove&&)      { fmt::print("SlowMove: moved\n"); } // not noexcept!
};

struct FastMove {
    FastMove() = default;
    FastMove(const FastMove&)          { fmt::print("FastMove: copied\n"); }
    FastMove(FastMove&&) noexcept      { fmt::print("FastMove: moved\n"); }
};

int main() {
    std::vector<SlowMove> a;
    a.reserve(1);
    a.emplace_back();
    a.emplace_back(); // triggers reallocation

    std::vector<FastMove> b;
    b.reserve(1);
    b.emplace_back();
    b.emplace_back(); // triggers reallocation
}
```

</CppRun>

Output:

```text
SlowMove: copied
FastMove: moved
```

### 3. Choosing between `std::optional` / `std::expected` and exceptions

Return `std::optional` for expected bad input (`parse_port`), and throw for unexpected runtime failures (`bind_port`).

<CppRun>

```cpp
#include <charconv>
#include <fmt/core.h>
#include <optional>
#include <stdexcept>
#include <string_view>

// Expected failure: bad user input is common -> return std::optional (or std::expected)
std::optional<int> parse_port(std::string_view text) {
    int port = 0;
    auto [ptr, ec] = std::from_chars(text.data(), text.data() + text.size(), port);
    if (ec != std::errc{} || ptr != text.data() + text.size() || port < 1 || port > 65535) {
        return std::nullopt;
    }
    return port;
}

// Unexpected failure: cannot continue without a valid port -> throw
void bind_port(int port) {
    if (port < 1024) {
        throw std::runtime_error("privileged ports require root");
    }
    fmt::print("listening on port {}\n", port);
}

int main() {
    for (std::string_view raw : {"abc", "80", "8080"}) {
        auto port = parse_port(raw);
        if (!port) {
            fmt::print("\"{}\" is not a valid port number\n", raw);
            continue;
        }
        try {
            bind_port(*port);
        } catch (const std::exception& e) {
            fmt::print("bind failed for {}: {}\n", *port, e.what());
        }
    }
}
```

</CppRun>

Output:

```text
"abc" is not a valid port number
bind failed for 80: privileged ports require root
listening on port 8080
```

---

## Notes & gotchas

- **Never throw from a destructor:** Destructors are implicitly `noexcept`. Throwing during stack unwinding leaves two active exceptions simultaneously, which immediately triggers `std::terminate()`.
- **Always mark moves and `swap` as `noexcept`:** Move constructors, move assignment operators, and custom `swap` functions should almost always be `noexcept` so STL containers stay fast and exception-safe.
- **Need an error reason without exceptions?** Use C++23's [`std::expected`](/languages/cpp/modern-cpp/22-std-expected) when callers need *why* a routine operation failed instead of just `std::nullopt`.

---

## See also

- [try, catch, and throw](/languages/cpp/basics/exceptions/01-try-catch-and-throw) — throwing by value, catching by `const&`, and custom exceptions
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — tying resource lifetimes to scope
- [Copy, move and the rule of zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — writing `noexcept` move operations or letting the compiler generate them
- [`std::expected`](/languages/cpp/modern-cpp/22-std-expected) — C++23 value-or-error return type

## Official reference

- [cppreference: `noexcept` specifier](https://en.cppreference.com/w/cpp/language/noexcept_spec)
- [cppreference: `noexcept` operator](https://en.cppreference.com/w/cpp/language/noexcept)
- [cppreference: Exception safety](https://en.cppreference.com/w/cpp/language/exceptions#Exception_safety)
- [cppreference: `std::move_if_noexcept`](https://en.cppreference.com/w/cpp/utility/move_if_noexcept)
