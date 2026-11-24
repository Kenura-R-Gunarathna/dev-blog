---
title: "Logging std types and your own types"
date: 2026-11-09
description: "Include quill/std/... for containers, and teach quill your own types with a formatter plus DeferredFormatCodec or DirectFormatCodec."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Logging std types and your own types

Because Quill's frontend copies raw arguments into a binary queue for the backend thread to format later, Quill must know **how to serialize each type**. Built-in numbers and strings work automatically, STL containers require their matching `quill/std/` header, and custom types need both a `fmtquill::formatter<T>` and a `quill::Codec<T>`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include "quill/std/Vector.h"   // Map.h, Set.h, Optional.h, ...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;&gt; struct fmtquill::formatter&lt;<i>T</i>&gt; { ... };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;&gt; struct quill::Codec&lt;<i>T</i>&gt; : quill::DeferredFormatCodec&lt;<i>T</i>&gt; {};</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;&gt; struct quill::Codec&lt;<i>T</i>&gt; : quill::DirectFormatCodec&lt;<i>T</i>&gt; {};</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`quill/std/...`** *(1)* — per-type codec headers for standard library types (`Vector.h`, `Map.h`, `Set.h`, `Array.h`, `Optional.h`, `Pair.h`, `Tuple.h`, `Variant.h`, `Chrono.h`, etc.).
- **`fmtquill::formatter<T>`** *(2)* — identical to `fmt::formatter<T>`, except in Quill's private `fmtquill` namespace.
- **`DeferredFormatCodec<T>`** *(3)* — copies `T` into the queue on the hot thread and formats it later on the backend thread (fastest for the caller; requires a copyable, self-contained type).
- **`DirectFormatCodec<T>`** *(4)* — formats `T` immediately on the calling thread and enqueues the resulting string (works for non-copyable or reference-holding types).

---

## Explanation

When you log `Point{3, 4}` with **`DeferredFormatCodec`** (or `TriviallyCopyableTypeCodec` for plain structs of numbers), your calling thread only does a fast copy into the queue—the backend runs `fmtquill::formatter<Point>` off the hot path.

When you log a type with **`DirectFormatCodec`**, formatting happens synchronously on the caller so you never have to worry about dangling pointers or non-copyable members. For raw pointers like `int*`, Quill refuses to guess whether you want the address or the pointee—cast explicitly to `void*`.

---

## Examples

### 1. Logging STL containers with `quill/std/` headers

Include `"quill/std/Vector.h"` and `"quill/std/Map.h"` to log `std::vector` and `std::map` with both `LOG_*` and `LOGV_*`.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"
#include "quill/std/Map.h"
#include "quill/std/Vector.h"

#include <map>
#include <string>
#include <utility>
#include <vector>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    std::vector<int> scores{90, 75, 88};
    LOG_INFO(logger, "scores: {}", scores);

    std::map<std::string, int> stock{{"apples", 5}, {"pears", 0}};
    LOG_WARNING(logger, "stock: {}", stock);

    LOGV_INFO(logger, "both at once", scores, stock);

    logger->flush_log();
}
```

</CppRun>

Output:

```text
[INFO] scores: [90, 75, 88]
[WARNING] stock: {"apples": 5, "pears": 0}
[INFO] both at once [scores: [90, 75, 88], stock: {"apples": 5, "pears": 0}]
```

### 2. Custom types with `DeferredFormatCodec` and `DirectFormatCodec`

Specialize `fmtquill::formatter<T>` and pick either `DeferredFormatCodec` (copy now, format on backend) or `DirectFormatCodec` (format on caller).

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/DeferredFormatCodec.h"
#include "quill/DirectFormatCodec.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <string>
#include <utility>

struct Point {
    int x, y;
};

// Step 1: teach quill how to print a Point (same shape as a fmt::formatter,
// but in quill's own copy of fmt: the namespace is fmtquill)
template <>
struct fmtquill::formatter<Point> {
    constexpr auto parse(format_parse_context& ctx) { return ctx.begin(); }
    auto format(const Point& p, format_context& ctx) const {
        return fmtquill::format_to(ctx.out(), "({}, {})", p.x, p.y);
    }
};

// Step 2: tell quill how to carry a Point from your thread to the backend thread.
// Deferred: copy the Point now, format it later in the backend.
template <>
struct quill::Codec<Point> : quill::DeferredFormatCodec<Point> {};

struct Name {
    std::string first, last;
};

template <>
struct fmtquill::formatter<Name> {
    constexpr auto parse(format_parse_context& ctx) { return ctx.begin(); }
    auto format(const Name& n, format_context& ctx) const {
        return fmtquill::format_to(ctx.out(), "{} {}", n.first, n.last);
    }
};

// Direct: format right now, on the calling thread, and send the finished text.
template <>
struct quill::Codec<Name> : quill::DirectFormatCodec<Name> {};

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    LOG_INFO(logger, "player at {}", Point{3, 4});
    LOG_INFO(logger, "player is {}", Name{"Kenura", "Ransana"});
    logger->flush_log();
}
```

</CppRun>

Output:

```text
[INFO] player at (3, 4)
[INFO] player is Kenura Ransana
```

### 3. Strings, string literals, and raw pointers

Strings are copied immediately at the call site, while raw pointers must be cast to `void*`.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <chrono>
#include <iostream>
#include <thread>
#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    std::string s = "original";
    LOG_INFO(logger, "string is {}", s);   // quill COPIES the text now, at the call
    s = "changed";                         // so this can't affect the log line

    const char* literal = "a literal";
    LOG_INFO(logger, "literal is {}", literal);

    int* p = nullptr;
    LOG_INFO(logger, "pointer is {}", static_cast<void*>(p));   // pointers need a cast to void*

    logger->flush_log();
}
```

</CppRun>

Output:

```text
[INFO] string is original
[INFO] literal is a literal
[INFO] pointer is 0x0
```

---

## Notes & gotchas

- **Missing `quill/std/` header causes a `static_assert`:** Logging a `std::vector` without `#include "quill/std/Vector.h"` fails to compile because no `quill::Codec` is visible.
- **Use `fmtquill`, not `fmt`:** Specializing `fmt::formatter<MyType>` will not be picked up by Quill—always specialize `fmtquill::formatter<MyType>`.
- **Keep `DeferredFormatCodec` structs self-contained:** Never use `DeferredFormatCodec` on a struct holding raw pointers or references to local variables that could die before the backend formats the entry; use `DirectFormatCodec` instead.

---

## See also

- [Quill pitfalls](/languages/cpp/quill/08-pitfalls) — dangling views, missing codecs, and `fmtquill` traps
- [spdlog custom types and containers](/languages/cpp/spdlog/06-custom-types) — compare Quill's codecs with spdlog's `fmt/ranges.h`
- [Formatting custom types with `{fmt}`](/languages/cpp/fmt/08-custom-types) — writing custom `parse()` and `format()` methods

## Official reference

- [Quill: Recipes, STL and user-defined types](https://quillcpp.readthedocs.io/en/latest/recipes.html)
- [Quill: Formatters](https://quillcpp.readthedocs.io/en/latest/formatters.html)
