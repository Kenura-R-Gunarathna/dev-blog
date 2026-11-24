---
title: "Modern I/O with std::print"
date: 2026-11-24
description: "Type-safe, zero-allocation terminal output in C++23 — replacing printf and std::cout with std::print and std::println."
tags: [cpp, modern-cpp, cpp23, print, io]
lang: cpp
topic: modern-cpp
---

# Modern I/O with `std::print` <span class="std-badge">since C++23</span>

`std::print` and `std::println` (in `<print>`) combine `std::format`'s compile-time-checked `{}` placeholders with direct output to `stdout`, `stderr`, or any `FILE*` / `std::ostream` — without intermediate `std::string` allocations or `std::cout`'s sticky formatting flags.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::print( <i>fmt-string</i>, <i>args</i>... );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::println( <i>fmt-string</i>, <i>args</i>... );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::println( <i>stream</i>, <i>fmt-string</i>, <i>args</i>... );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **`std::print(...)`** *(1)* — formats and writes directly to `stdout` without a trailing newline.
- **`std::println(...)`** *(2)* — formats and writes to `stdout` with a trailing `'\n'` (without forcing an expensive buffer flush like `std::endl`).
- **`std::println(stream, ...)`** *(3)* — writes to a specific `FILE*` (such as `stdout`, `stderr`, or an open file) or a `std::ostream&` (via `<ostream>`).

---

## Explanation

Terminal output in C++ has long forced an awkward trade-off:
- **C's `printf`** is fast and concise, but one mismatched specifier (`%s` with an `int`) is undefined behavior.
- **C++98's `std::cout`** is type-safe, but verbose (`<<` chains), stateful (`std::setw`, `std::setfill`, and `std::fixed` leak across lines unless manually reset), and easy to slow down with `std::endl`.

C++23's `<print>` builds directly on C++20's `<format>`:
1. Format strings and argument types are validated at **compile time**.
2. Output is formatted into a stack buffer and emitted in a single OS write (preventing interleaved lines across threads and avoiding heap allocations).
3. Unicode (UTF-8) text renders properly even on Windows consoles, and any custom `std::formatter<T>` works automatically.

---

## Examples

### 1. Old way vs modern way: aligned formatting

With `std::ostringstream` or `std::cout`, formatting padded columns mutates sticky stream flags. With `std::println`, formatting stays localized inside each `{}` placeholder:

<CppRun std="c++23">

```cpp
#include <iomanip>
#include <iostream>
#include <print>
#include <sstream>
#include <string>

// Old C++98 way: verbose and stateful
std::string format_row_old(int id, double metric) {
    std::ostringstream oss;
    oss << "ID: " << std::setw(4) << std::setfill('0') << id
        << " | Metric: " << std::setw(8) << std::setfill(' ')
        << std::fixed << std::setprecision(2) << metric;
    return oss.str();
}

int main() {
    std::cout << "Old: " << format_row_old(7, 45.123) << "\n";

    // Modern C++23: concise, type-safe, no sticky stream state
    std::println("New: ID: {:04d} | Metric: {:8.2f}", 7, 45.123);
}
```

</CppRun>

Output:

```text
Old: ID: 0007 | Metric:    45.12
New: ID: 0007 | Metric:    45.12
```

### 2. Direct stream output with `std::print` and `std::println`

Use `std::print` to stay on the same line, `std::println` to finish a line, and pass `stdout` or `stderr` as the first argument to choose the destination stream:

<CppRun std="c++23">

```cpp
#include <cstdio>
#include <print>

int main() {
    // Stay on the same line with std::print
    std::print("Connecting to server");
    std::print("... ");
    std::println("done!");

    // Write directly to stdout or stderr
    std::println(stdout, "Status: {} ({:.1f} ms)", "OK", 12.34);
    std::println(stderr, "Warning: retry count = {}", 2);
}
```

</CppRun>

Output:

```text
Connecting to server... done!
Status: OK (12.3 ms)
Warning: retry count = 2
```

### 3. Printing your own types with `std::formatter`

Specializing `std::formatter<T>` makes your custom structs work everywhere — `std::format`, `std::print`, and `std::println`. Inheriting from `std::formatter<std::string_view>` gives you width and alignment specifiers (like `{:>40}`) for free:

<CppRun std="c++23">

```cpp
#include <format>
#include <print>
#include <string>
#include <string_view>

struct UserRecord {
    int id;
    std::string name;
    double balance;
};

template <>
struct std::formatter<UserRecord> : std::formatter<std::string_view> {
    auto format(const UserRecord& u, std::format_context& ctx) const {
        auto text = std::format("[User #{}: {} | Balance: ${:.2f}]",
                                u.id, u.name, u.balance);
        return std::formatter<std::string_view>::format(text, ctx);
    }
};

int main() {
    UserRecord alice{101, "Alice Smith", 1450.75};
    UserRecord bob{102, "Bob Jones", 89.50};

    std::println("Account 1: {}", alice);
    std::println("Account 2: {}", bob);
}
```

</CppRun>

Output:

```text
Account 1: [User #101: Alice Smith | Balance: $1450.75]
Account 2: [User #102: Bob Jones | Balance: $89.50]
```

---

## Notes & gotchas

- **Empty `std::println()` prints a blank line:** Calling `std::println()` with no arguments (or `std::println(stderr)`) outputs a single newline cleanly (added via defect report for C++23).
- **Avoid mixing `std::cout` and `std::print` without flushing:** `std::print` writes to C `stdout` directly; if you turned off `std::ios::sync_with_stdio(false)`, output from `std::cout` and `std::print` can appear out of order unless you flush between them.
- **Compile-time format strings only:** Like `std::format`, the format string must be a compile-time constant. Use `std::vprint_unicode` / `std::vprint_nonunicode` if you truly need a runtime format string.

---

## See also

- [String formatting with `std::format`](/languages/cpp/modern-cpp/18-std-format) — full format specifier syntax and custom `std::formatter`
- [Modules (C++20)](/languages/cpp/modern-cpp/28-modules) — pairing `std::println` with C++23 `import std;`
- [`{fmt}` strings and named arguments](/languages/cpp/fmt/03-strings-and-named-arguments) — the library that inspired `<format>` and `<print>`

## Official reference

- [cppreference: Standard library header `<print>`](https://en.cppreference.com/w/cpp/header/print)
- [cppreference: `std::print`](https://en.cppreference.com/w/cpp/io/print)
- [cppreference: `std::println`](https://en.cppreference.com/w/cpp/io/println)
- [cppreference: `std::formatter`](https://en.cppreference.com/w/cpp/utility/format/formatter)
