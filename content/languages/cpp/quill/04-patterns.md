---
title: "Patterns: shaping each line"
date: 2026-11-09
description: "Formatting Quill log lines with PatternFormatterOptions: named %(...) attributes, column alignment, shared sinks, and source location."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Patterns: shaping each line

In Quill, log formatting is configured **per logger** via `quill::PatternFormatterOptions` when you create the logger. Instead of cryptic single-letter `%` flags, Quill uses readable `%(name)` attributes—almost always ending with `%(message)`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>quill::PatternFormatterOptions{ <i>format_pattern</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>quill::PatternFormatterOptions{ <i>format_pattern</i>, <i>timestamp_pattern</i>, <i>timezone</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`format_pattern`** *(1, 2)* — string mixing literal text with `%(attribute)` placeholders (supports alignment inside the placeholder, e.g. `%(log_level:<7)` or `%(log_level:>7)`).
- **`timestamp_pattern`** *(2)* — `strftime`-style format string plus Quill sub-second specifiers `%Qms` (milliseconds), `%Qus` (microseconds), and `%Qns` (nanoseconds), e.g. `"%H:%M:%S.%Qns"`.
- **`timezone`** *(2)* — `quill::Timezone::LocalTime` (default) or `quill::Timezone::GmtTime`.

---

## Explanation

In Quill's model, **the sink decides where** bytes go and **the logger decides how** each line looks. Because the pattern belongs to the logger, several loggers can share one `ConsoleSink` or `FileSink` while each stamps its own `%(logger)` name or custom layout.

| Attribute | Meaning |
| --- | --- |
| `%(message)` | the message |
| `%(log_level)` | level name, e.g. `INFO` |
| `%(log_level_short_code)` | one letter, e.g. `I` |
| `%(logger)` | logger name |
| `%(time)` | timestamp |
| `%(thread_id)` | thread id |
| `%(short_source_location)` | `file.cpp:12` |
| `%(source_location)` | full path and line |
| `%(function_name)` | the function that logged |

---

## Examples

### 1. Setting a pattern on a logger

Pass `quill::PatternFormatterOptions` as the third argument to `create_or_get_logger()` to keep lines concise.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");

    quill::Logger* log = quill::Frontend::create_or_get_logger(
        "plain", sink, quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    LOG_INFO(log, "just level and message");
    log->flush_log();
}
```

</CppRun>

Output:

```text
[INFO] just level and message
```

### 2. Logger names, padding, and shared sinks

Two named loggers share the same `ConsoleSink`, using `%(log_level:<7)` to left-align the level column so messages line up cleanly.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");

    quill::Logger* net = quill::Frontend::create_or_get_logger(
        "net", sink, quill::PatternFormatterOptions{"[%(logger)] [%(log_level:<7)] %(message)"});
    quill::Logger* db = quill::Frontend::create_or_get_logger(
        "db", sink, quill::PatternFormatterOptions{"[%(logger)] [%(log_level:<7)] %(message)"});

    LOG_INFO(net, "listening on port 8080");
    LOG_WARNING(db, "connection pool almost full");

    net->flush_log();
    db->flush_log();
}
```

</CppRun>

Output:

```text
[net] [INFO   ] listening on port 8080
[db] [WARNING] connection pool almost full
```

### 3. Including file and line numbers

Quill's `LOG_*` macros capture source location automatically, so adding `%(short_source_location)` prints `file:line` with no extra setup.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");

    quill::Logger* log = quill::Frontend::create_or_get_logger(
        "where", sink,
        quill::PatternFormatterOptions{"%(short_source_location) | %(message)"});

    LOG_INFO(log, "file and line");
    log->flush_log();
}
```

</CppRun>

Output:

```text
main.cpp:15 | file and line
```

---

## Notes & gotchas

- **Patterns are fixed when the logger is first created:** Calling `create_or_get_logger` again with an existing name returns the existing logger and ignores the new `PatternFormatterOptions`.
- **Padding lives inside the attribute:** Use `%(log_level:<9)` for left-aligned (right-padded) columns and `%(log_level:>9)` for right-aligned (left-padded) columns.
- **Sub-second timestamps use `%Qms`, `%Qus`, `%Qns`:** Pass a custom timestamp string and `quill::Timezone::GmtTime` if you want UTC timestamps with nanosecond precision.

---

## See also

- [Frontend, backend and the lifecycle](/languages/cpp/quill/02-frontend-and-backend) — how `create_or_get_logger` and `create_or_get_sink` work together
- [Sinks and files](/languages/cpp/quill/05-sinks-and-files) — route formatted lines to files, rotating files, or JSON
- [spdlog patterns](/languages/cpp/spdlog/02-patterns) — compare Quill's `%(...)` attributes with spdlog's `%` flags

## Official reference

- [Quill: Formatters](https://quillcpp.readthedocs.io/en/latest/formatters.html)
