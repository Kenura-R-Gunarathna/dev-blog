---
title: "Logging your own types and containers"
date: 2026-11-09
description: "Reuse a fmt::formatter in spdlog, log vectors and maps with fmt/ranges.h, and dump bytes with to_hex."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Logging your own types and containers

Because spdlog formats messages with `{fmt}`, anything `{fmt}` can format can be logged directly. Any `fmt::formatter<T>` specialization works automatically, standard containers only need `#include <spdlog/fmt/ranges.h>`, and raw byte buffers can be hex-dumped with `spdlog::to_hex()`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;&gt; struct fmt::formatter&lt;<i>T</i>&gt; : fmt::formatter&lt;std::string_view&gt; { ... };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>#include &lt;spdlog/fmt/ranges.h&gt;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::info( "{}", spdlog::to_hex( <i>container</i> ) );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`fmt::formatter<T>`** *(1)* — specialize `fmt::formatter` for your own struct or class and implement `format(const T&, fmt::format_context&) const`.
- **`spdlog/fmt/ranges.h`** *(2)* — enables `{}` formatting for `std::vector`, `std::map`, tuples, and `fmt::join(...)` using whichever `{fmt}` copy spdlog is configured with.
- **`spdlog::to_hex(container)`** *(3)* — from `<spdlog/fmt/bin_to_hex.h>`; formats any contiguous byte range as a hex dump (supports `{:n}` for single-line and `{:X}` for uppercase).

---

## Explanation

In **(1)**, inheriting from `fmt::formatter<std::string_view>` lets you skip writing a custom `parse()` function and only define `format()`. Once specialized, `T` works both standalone and nested inside containers like `std::vector<T>`.

In **(3)**, `spdlog::to_hex` defaults to a multi-line hex dump with a byte offset (`0000:`). Adding format flags like `{:n}` (no newline/offset) or `{:X}` (uppercase hex) customizes the layout inline.

---

## Examples

### 1. Custom types, containers, and `fmt::join`

A single `fmt::formatter<Point>` lets you log `Point` directly and inside `std::vector<Point>`, alongside built-in formatting for `std::vector` and `std::map`.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/fmt/ranges.h>   // lets fmt (and spdlog) print containers
#include <map>
#include <string>
#include <vector>

struct Point {
    int x, y;
};

// the same formatter you would write for fmt::print
template <>
struct fmt::formatter<Point> : fmt::formatter<std::string_view> {
    auto format(const Point& p, fmt::format_context& ctx) const {
        return fmt::format_to(ctx.out(), "({}, {})", p.x, p.y);
    }
};

int main() {
    spdlog::set_pattern("[%l] %v");

    spdlog::info("player at {}", Point{3, 4});

    std::vector<int> scores{90, 75, 88};
    spdlog::info("scores: {}", scores);

    std::map<std::string, int> stock{{"apples", 5}, {"pears", 0}};
    spdlog::warn("stock: {}", stock);

    std::vector<Point> path{{0, 0}, {1, 2}, {3, 4}};
    spdlog::info("path: {}", path);
    spdlog::info("joined: {}", fmt::join(scores, " | "));
}
```

</CppRun>

Output:

```text
[info] player at (3, 4)
[info] scores: [90, 75, 88]
[warning] stock: {"apples": 5, "pears": 0}
[info] path: [(0, 0), (1, 2), (3, 4)]
[info] joined: 90 | 75 | 88
```

### 2. Dumping raw bytes as hex

Use `spdlog::to_hex` from `<spdlog/fmt/bin_to_hex.h>` to inspect network packets or binary headers.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/fmt/bin_to_hex.h>
#include <vector>

int main() {
    spdlog::set_pattern("[%l] %v");
    std::vector<unsigned char> packet{0x48, 0x69, 0x21, 0x00, 0xff, 0x10};
    spdlog::info("packet: {}", spdlog::to_hex(packet));
    spdlog::info("packet: {:n}", spdlog::to_hex(packet));
    spdlog::info("packet: {:X}", spdlog::to_hex(packet));
}
```

</CppRun>

Output:

```text
[info] packet: 
0000: 48 69 21 00 ff 10
[info] packet: 48 69 21 00 ff 10
[info] packet: 
0000: 48 69 21 00 FF 10
```

---

## Notes & gotchas

- **Include `spdlog/fmt/ranges.h`, not `fmt/ranges.h`:** spdlog's wrapper header automatically selects either its bundled `{fmt}` or your external `{fmt}` when `SPDLOG_FMT_EXTERNAL` is defined.
- **Strings inside containers are quoted:** Just like `fmt::print`, formatting a `std::map<std::string, int>` or `std::vector<std::string>` wraps string elements in double quotes.
- **`to_hex` flags can be combined:** Use `{:Xn}` for uppercase hex on a single line without offsets, or `{:a}` to append an ASCII column.

---

## See also

- [Formatting custom types with `{fmt}`](/languages/cpp/fmt/08-custom-types) — deeper dive into `fmt::formatter` and custom format specifiers
- [Quill logging types](/languages/cpp/quill/06-logging-types) — how Quill formats containers and custom structs safely across threads
- [First log](/languages/cpp/spdlog/01-first-log) — basics of `{fmt}` formatting inside `spdlog::info()`

## Official reference

- [spdlog: Custom formatting, user defined types](https://github.com/gabime/spdlog/wiki/Custom-formatting)
- [fmt: Range and tuple formatting](https://fmt.dev/12.0/api/#ranges-api)
