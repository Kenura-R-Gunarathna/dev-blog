---
title: "Streams, strings and files"
date: 2026-11-09
description: "Reading and writing JSON with standard C++ streams (>>, <<, std::setw) and file streams."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Streams, strings and files

Reads and writes `nlohmann::json` directly through standard C++ streams (`std::istream`, `std::ostream`, `std::ifstream`, `std::ofstream`, and string streams) using `>>` and `<<`. Formatting width manipulators like `std::setw(2)` control pretty-printing on output streams.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>istream</i> &gt;&gt; <i>j</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ostream</i> &lt;&lt; <i>j</i>;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>ostream</i> &lt;&lt; std::setw(<i>indent</i>) &lt;&lt; <i>j</i>;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>json <i>j</i> = json::parse(<i>istream</i>);</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`istream >> j`** *(1)* — parses one JSON value from any `std::istream` (file, `std::cin`, or `std::istringstream`).
- **`ostream << j`** *(2)* — writes compact JSON to any `std::ostream`.
- **`std::setw(indent)`** *(3)* — from `<iomanip>`; pretty-prints `j` with `indent` spaces per nesting level (equivalent to `j.dump(indent)`).
- **`json::parse(istream)`** *(4)* — stream overload of `json::parse()` that also accepts `allow_exceptions` and `ignore_comments` flags.

---

## Explanation

In **(1)** and **(2)**, `nlohmann::json` overloads `operator>>` and `operator<<` so JSON integrates cleanly with C++ I/O streams. Because `>>` stops after reading one complete JSON value, you can loop over a stream containing multiple back-to-back JSON documents (such as NDJSON logs).

In **(3)**, `std::setw(n)` toggles pretty-printing for the next `<< j` operation, and in **(4)**, `json::parse(in)` gives you the full option set (like `ignore_comments = true`) when reading from a file stream.

---

## Examples

### 1. Reading and writing with `>>` and `<<`

Use `in >> j` to parse from a stream, and `out << j` to serialize back out. By default `<<` writes compact JSON; pass `std::setw(2)` (from `<iomanip>`) right before `j` to get pretty-printed output, just like `dump(2)`.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <iomanip>
#include <iostream>
#include <nlohmann/json.hpp>
#include <sstream>

using json = nlohmann::json;

int main() {
    // Read from a stream
    std::istringstream in(R"({"symbol": "BTCUSDT", "levels": [1, 2, 3]})");
    json j;
    in >> j;
    fmt::print("read: {}\n", j.dump());

    // Write to a stream: compact vs. pretty
    std::ostringstream compact, pretty;
    compact << j;
    pretty << std::setw(2) << j;
    fmt::print("compact: {}\n", compact.str());
    fmt::print("pretty:\n{}\n", pretty.str());

    // Stream straight to std::cout
    std::cout << "to cout: " << j["symbol"] << '\n';
}
```

</CppRun>

Output:

```text
read: {"levels":[1,2,3],"symbol":"BTCUSDT"}
compact: {"levels":[1,2,3],"symbol":"BTCUSDT"}
pretty:
{
  "levels": [
    1,
    2,
    3
  ],
  "symbol": "BTCUSDT"
}
to cout: "BTCUSDT"
```

### 2. Reading multiple documents from one stream

Sometimes a stream (like a log file or pipe) contains several JSON values back-to-back. Skip any leading whitespace with `std::ws` and check `peek() != EOF` before each `>>` so you stop cleanly at the end of the stream instead of throwing a parse error on EOF:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>
#include <sstream>

using json = nlohmann::json;

int main() {
    std::istringstream many(R"({"n":1} {"n":2} {"n":3})");

    int sum = 0;
    while (many >> std::ws && many.peek() != std::char_traits<char>::eof()) {
        json doc;
        many >> doc;
        sum += doc["n"].get<int>();
    }

    fmt::print("sum of n = {}\n", sum);
}
```

</CppRun>

Output:

```text
sum of n = 6
```

### 3. Reading and writing real files

With files on disk, swap `std::istringstream` / `std::ostringstream` for `std::ifstream` / `std::ofstream`. `json::parse(in)` works on streams too, and is handy when you want to pass options like `ignore_comments`:

```cpp
#include <fstream>
#include <iomanip>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

std::ifstream in("config.json");
json cfg = json::parse(in);          // or: in >> cfg;

std::ofstream out("out.json");
out << std::setw(2) << cfg << '\n';
```

---

## Notes & gotchas

- **Streaming a JSON string includes quotes:** `std::cout << j["symbol"]` prints `"BTCUSDT"` (with JSON quotes). Use `j["symbol"].get<std::string>()` if you want unquoted text.
- **Check if the file opened:** `std::ifstream in("missing.json");` does not throw on a missing file — passing an unopened stream to `json::parse(in)` produces a confusing "unexpected end of input" `parse_error`. Always check `if (!in)` first.
- **Trailing whitespace in multi-doc streams:** Always consume whitespace (`in >> std::ws`) and test `in.peek() != EOF` before looping with `in >> doc`, otherwise trailing newlines trigger a `parse_error`.

---

## See also

- [Parsing and dumping](/languages/cpp/json/02-parsing-and-dumping) — `json::parse()` options, `dump()`, and non-throwing parsing
- [Converting your own structs](/languages/cpp/json/07-your-own-types) — loading config files straight into a C++ struct
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — common `nlohmann::json` traps to avoid

## Official reference

- [Read and write files](https://json.nlohmann.me/features/files/)
- [operator>> (input)](https://json.nlohmann.me/api/operator_gtgt/)
- [operator<< (output)](https://json.nlohmann.me/api/operator_ltlt/)
