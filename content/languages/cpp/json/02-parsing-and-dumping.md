---
title: "Parsing and dumping"
date: 2026-11-09
description: "Turning JSON text into C++ values and back again — plus handling broken input cleanly, with or without exceptions."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Parsing and dumping

Converts raw JSON text into a `nlohmann::json` value with `json::parse()` and serializes it back to compact or pretty-printed text with `.dump()`. Supports both exception-based error reporting and non-throwing validation, plus optional comment stripping for config files.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>json j = json::parse(<i>text</i>, <i>cb</i> = nullptr, <i>allow_exceptions</i> = true, <i>ignore_comments</i> = false);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::string s = j.dump(<i>indent</i> = -1);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>bool ok = json::accept(<i>text</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`text`** *(1, 3)* — input JSON string (or stream / iterator range).
- **`allow_exceptions`** *(1)* — when `true` (default), invalid input throws `json::parse_error`; when `false`, returns a discarded value (`j.is_discarded() == true`).
- **`ignore_comments`** *(1)* — when `true`, skips `//` and `/* ... */` comments in non-standard JSON config files.
- **`indent`** *(2)* — `-1` (default) produces compact single-line JSON; a non-negative integer (e.g. `2` or `4`) pretty-prints with that many spaces per level.
- **`json::accept`** *(3)* — validates JSON syntax without allocating or building a DOM tree.

---

## Explanation

In **(1)**, `json::parse()` reads JSON text into a DOM tree. On malformed input, it throws `json::parse_error` carrying the error `id` and exact `byte` offset — or, if you pass `allow_exceptions = false`, returns a special discarded sentinel you can check with `.is_discarded()`.

In **(2)**, `.dump()` walks the `json` tree and emits UTF-8 JSON text: compact (`dump()`) for wire payloads and logs, or indented (`dump(2)`) for human-readable output.

---

## Examples

### 1. Text to JSON, and back again

`json::parse()` takes a string and turns it into a JSON value. To go the other direction, call `.dump()`.

With no arguments, `dump()` gives you compact single-line JSON — great for network payloads and logs. Pass an indent number like `dump(2)`, and you get a nicely formatted string that is easy for humans to read.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    std::string text = R"({"symbol":"BTCUSDT","bids":[[68500.1,2.5],[68500.0,1.0]],"ok":true})";

    json j = json::parse(text);

    fmt::print("compact:\n{}\n\n", j.dump());
    fmt::print("pretty:\n{}\n", j.dump(2));
}
```

</CppRun>

Output:

```text
compact:
{"bids":[[68500.1,2.5],[68500.0,1.0]],"ok":true,"symbol":"BTCUSDT"}

pretty:
{
  "bids": [
    [
      68500.1,
      2.5
    ],
    [
      68500.0,
      1.0
    ]
  ],
  "ok": true,
  "symbol": "BTCUSDT"
}
```

### 2. What happens when the JSON is broken?

Real-world input is messy: truncated responses, trailing commas, or someone hand-editing a config file. By default, `json::parse()` throws a `json::parse_error` exception with a surprisingly clear message telling you *what* went wrong and *where* (line, column, and byte offset).

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    try {
        [[maybe_unused]] auto bad = json::parse(R"({"a": })");
    } catch (const json::parse_error& e) {
        fmt::print("parse_error: {}\n", e.what());
        fmt::print("  id = {}, byte = {}\n", e.id, e.byte);
    }
}
```

</CppRun>

Output:

```text
parse_error: [json.exception.parse_error.101] parse error at line 1, column 7: syntax error while parsing value - unexpected '}'; expected '[', '{', or a literal
  id = 101, byte = 7
```

### 3. Parsing safely without exceptions

Sometimes you don't want `try`/`catch` blocks — maybe you're in a hot loop, or you just prefer checking a return value. `nlohmann::json` gives you two clean ways to avoid exceptions:

- **`json::accept(text)`** — a fast yes/no check that tells you whether a string is valid JSON without building the full object.
- **`json::parse(text, nullptr, false)`** — pass `allow_exceptions = false` as the third argument. If parsing fails, instead of throwing, it returns a special "discarded" value you can test with `.is_discarded()`.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    std::string good = R"({"ok":true})";
    std::string bad  = "{oops";

    // Quick yes/no validation
    fmt::print("accept(good) = {}, accept(bad) = {}\n",
               json::accept(good), json::accept(bad));

    // Parse without throwing
    json result = json::parse(bad, nullptr, /*allow_exceptions=*/false);
    if (result.is_discarded()) {
        fmt::print("parsing failed cleanly (no exception thrown)\n");
    }
}
```

</CppRun>

Output:

```text
accept(good) = true, accept(bad) = false
parsing failed cleanly (no exception thrown)
```

### 4. Bonus: config files with comments

Strictly speaking, standard JSON does not allow comments. In practice, people love adding `//` or `/* ... */` notes inside local config files.

If you pass `ignore_comments = true` as the fourth argument, `json::parse()` will quietly skip both `//` and `/* ... */` comments for you:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    std::string config = R"({
        // retry settings
        "retries": 3,
        "timeout_ms": 5000 /* 5 seconds */
    })";

    json c = json::parse(config, nullptr, /*allow_exceptions=*/true, /*ignore_comments=*/true);
    fmt::print("{}\n", c.dump());
}
```

</CppRun>

Output:

```text
{"retries":3,"timeout_ms":5000}
```

---

## Notes & gotchas

- **Sorted keys on `dump()`:** Object keys come out in alphabetical order (`bids`, `ok`, `symbol`) because `nlohmann::json` uses `std::map` internally. Switch to `nlohmann::ordered_json` if you need original key order preserved.
- **Invalid UTF-8 in `dump()`:** By default, `dump()` throws `json::type_error` if a string contains invalid UTF-8 bytes. Pass `json::error_handler_t::replace` (or `ignore`) if you need to sanitize untrusted strings.
- **Always check `.is_discarded()`:** When using `allow_exceptions = false`, never access fields before checking `result.is_discarded()`.

---

## See also

- [Creating JSON values](/languages/cpp/json/01-creating-values) — constructing JSON objects and arrays in C++
- [Reading and writing with streams](/languages/cpp/json/08-streams) — parsing directly from files and `std::istream`
- [Pitfalls and gotchas](/languages/cpp/json/10-pitfalls) — `ordered_json` and common parsing/serialization traps

## Official reference

- [Parsing](https://json.nlohmann.me/features/parsing/)
- [Parse exceptions](https://json.nlohmann.me/features/parsing/parse_exceptions/)
- [Serialization](https://json.nlohmann.me/features/serialization/)
- [json::parse](https://json.nlohmann.me/api/basic_json/parse/)
- [dump](https://json.nlohmann.me/api/basic_json/dump/)
- [accept](https://json.nlohmann.me/api/basic_json/accept/)
- [Comments](https://json.nlohmann.me/features/comments/)
