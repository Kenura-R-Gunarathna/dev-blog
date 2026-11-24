---
title: "String formatting with std::format"
date: 2026-11-24
description: "Replacing unsafe printf buffers and verbose stringstreams with C++20 std::format, format specifiers, and custom std::formatter specializations."
tags: [cpp, modern-cpp, format, cpp20]
lang: cpp
topic: modern-cpp
---

# String formatting with `std::format` <span class="std-badge">since C++20</span>

`std::format` brings Python-style `{}` string formatting into the C++20 standard library (`<format>`). It combines the speed and readability of `printf` with full compile-time type safety and extensibility for user-defined types.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::format( <i>fmt-string</i>, <i>args</i>... )</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::format_to( <i>out-iter</i>, <i>fmt-string</i>, <i>args</i>... )</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>template &lt;&gt; struct std::formatter&lt;<i>MyType</i>&gt; { ... };</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::format(...)`** *(1)* — formats `args` according to a compile-time-checked `fmt-string` and returns a `std::string`.
- **`std::format_to(...)`** *(2)* — writes formatted characters directly into an output iterator (such as `std::back_inserter(buf)`) to avoid intermediate allocations.
- **`std::formatter<MyType>`** *(3)* — specialization that teaches `std::format` (and C++23 `std::print`) how to format your own structs and classes.

---

## Explanation

Before C++20, formatting text meant choosing between two flawed tools:

- **`snprintf`** is fast and compact, but a single mismatch between `%d` and a string causes undefined behavior, and you have to manage fixed-size buffers yourself.
- **`std::ostringstream`** is type-safe, but slow and noisy — scattering sticky state like `std::fixed` and `std::setprecision(2)` across chains of `<<` operators.

C++20 adopted `{fmt}` directly into `<format>`. Placeholders `{}` deduce each argument's type automatically, format specifiers live neatly after a colon (`{:.2f}`, `{:#06x}`, `{:*^10}`), and format strings are validated at **compile time**.

Common format specifiers:

| Specifier | Meaning | Example input | Result |
| --- | --- | --- | --- |
| `{}` | Default formatting | `42`, `"hello"` | `42`, `hello` |
| `{:.2f}` | Fixed-point, 2 decimals | `3.14159` | `3.14` |
| `{:05d}` | Zero-padded width 5 | `42` | `00042` |
| `{:#06x}` | Lowercase hex with `0x`, width 6 | `255` | `0x00ff` |
| `{:#b}` | Binary with `0b` prefix | `5` | `0b101` |
| `{:>10}` | Right-aligned in 10 chars | `"test"` | `"      test"` |
| `{:*^10}` | Centered, padded with `*` | `"hi"` | `"****hi****"` |

---

## Examples

### 1. The old way: `snprintf` and `ostringstream`

Notice the fixed 128-byte buffer and `%%` escaping in `snprintf`, and the sticky stream manipulators in `std::ostringstream`:

<CppRun>

```cpp
#include <cstdio>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>

std::string format_stats_c(const char* name, int score, double accuracy) {
    char buffer[128];
    std::snprintf(buffer, sizeof(buffer),
                  "User: %s | Score: %d | Accuracy: %.2f%%",
                  name, score, accuracy);
    return std::string(buffer);
}

std::string format_stats_stream(const std::string& name, int score, double accuracy) {
    std::ostringstream oss;
    oss << "User: " << name
        << " | Score: " << score
        << " | Accuracy: " << std::fixed << std::setprecision(2) << accuracy << "%";
    return oss.str();
}

int main() {
    std::cout << "snprintf: " << format_stats_c("Kenura", 9500, 98.7654) << "\n";
    std::cout << "sstream:  " << format_stats_stream("Kenura", 9500, 98.7654) << "\n";
}
```

</CppRun>

Output:

```text
snprintf: User: Kenura | Score: 9500 | Accuracy: 98.77%
sstream:  User: Kenura | Score: 9500 | Accuracy: 98.77%
```

### 2. The C++20 way: `std::format`

The entire template stays readable in one string literal, and `{:.2f}` formats the floating-point number to two decimal places without touching any stream state:

<CppRun>

```cpp
#include <format>
#include <iostream>
#include <string>
#include <string_view>

std::string format_stats(std::string_view name, int score, double accuracy) {
    return std::format("User: {} | Score: {} | Accuracy: {:.2f}%",
                       name, score, accuracy);
}

int main() {
    std::cout << format_stats("Kenura", 9500, 98.7654) << "\n";
}
```

</CppRun>

Output:

```text
User: Kenura | Score: 9500 | Accuracy: 98.77%
```

### 3. Number bases, padding, and alignment

Zero-padding, hex and binary bases, and text alignment all live inside `{:...}` without pulling in `<iomanip>`:

<CppRun>

```cpp
#include <format>
#include <iostream>

int main() {
    std::cout << std::format("zero-pad:  {:05d}\n", 42);
    std::cout << std::format("hex:       {:#06x}\n", 255);
    std::cout << std::format("binary:    {:#b}\n", 5);
    std::cout << std::format("right:     |{:>10}|\n", "test");
    std::cout << std::format("centered:  |{:*^10}|\n", "hi");
}
```

</CppRun>

Output:

```text
zero-pad:  00042
hex:       0x00ff
binary:    0b101
right:     |      test|
centered:  |****hi****|
```

### 4. Formatting your own types with `std::formatter`

Specialize `std::formatter<T>` once and your type works anywhere `{}` is accepted. Inheriting from `std::formatter<std::string>` reuses its `parse()` method so string alignment specifiers like `{:>20}` work for free:

<CppRun>

```cpp
#include <format>
#include <iostream>
#include <string>

struct Point {
    int x;
    int y;
};

template <>
struct std::formatter<Point> : std::formatter<std::string> {
    auto format(const Point& p, std::format_context& ctx) const {
        return std::formatter<std::string>::format(
            std::format("Point(x={}, y={})", p.x, p.y), ctx);
    }
};

int main() {
    Point pt{10, 20};
    std::cout << std::format("Coordinate: {}\n", pt);
    std::cout << std::format("Padded:     |{:>20}|\n", pt);
}
```

</CppRun>

Output:

```text
Coordinate: Point(x=10, y=20)
Padded:     |     Point(x=10, y=20)|
```

---

## Notes & gotchas

- **Format strings must be compile-time constants:** Passing a runtime `std::string` directly to `std::format` is a compile error. For dynamic format strings, use `std::vformat(fmt, std::make_format_args(...))` (or `std::runtime_format` in C++26).
- **Escape literal braces by doubling them:** Write `{{` and `}}` to emit literal `{` and `}` characters.
- **Keep `format()` `const`-qualified:** Your `std::formatter<T>::format` member function should be marked `const` (required in C++23 for compatibility with `std::print` and ranges formatting).

---

## See also

- [`std::print` and `std::println`](/languages/cpp/modern-cpp/23-std-print) — printing formatted output directly in C++23 without `std::cout`
- [Caller info with `std::source_location`](/languages/cpp/modern-cpp/19-source-location) — pairing `std::format` with macro-free logging
- [`{fmt}` custom types](/languages/cpp/fmt/08-custom-types) — formatting user-defined types with `{fmt}`

## Official reference

- [cppreference: Standard library header `<format>`](https://en.cppreference.com/w/cpp/header/format)
- [cppreference: `std::format`](https://en.cppreference.com/w/cpp/utility/format/format)
- [cppreference: `std::formatter`](https://en.cppreference.com/w/cpp/utility/format/formatter)
- [cppreference: Standard format specification](https://en.cppreference.com/w/cpp/utility/format/spec)
