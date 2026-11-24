---
title: "Levels, macros and LOGV"
date: 2026-11-09
description: "Quill's nine levels, runtime vs compile-time filtering, why macros skip evaluating arguments, and LOGV_ for printing variable names."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Levels, macros and LOGV

Quill provides nine log levels (including three trace tiers and `Notice`), two-layer filtering that skips evaluating arguments whenever a message is filtered out, and `LOGV_*` macros that print variable names alongside their values automatically.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#define QUILL_COMPILE_ACTIVE_LOG_LEVEL QUILL_COMPILE_ACTIVE_LOG_LEVEL_<i>LEVEL</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;set_log_level( quill::LogLevel::<i>Level</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>LOG_<i>LEVEL</i>( <i>logger</i>, <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>LOGV_<i>LEVEL</i>( <i>logger</i>, <i>msg</i>, <i>var1</i>, <i>var2</i>, ... );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`QUILL_COMPILE_ACTIVE_LOG_LEVEL`** *(1)* — compile-time threshold defined **before** including `"quill/LogMacros.h"`; strips lower-level `LOG_*` calls completely during preprocessing.
- **`set_log_level(...)`** *(2)* — runtime threshold on `quill::LogLevel` (`TraceL3`, `TraceL2`, `TraceL1`, `Debug`, `Info`, `Notice`, `Warning`, `Error`, `Critical`, `None`). Default is `Info`.
- **`LOG_LEVEL(...)`** *(3)* — checks the runtime level *before* evaluating `args...`, so filtered calls pay almost nothing.
- **`LOGV_LEVEL(...)`** *(4)* — logs a short label plus `name: value` pairs generated automatically from the variable names passed in.

---

## Explanation

From lowest to highest, Quill's nine active levels are:

`TraceL3` < `TraceL2` < `TraceL1` < `Debug` < `Info` < `Notice` < `Warning` < `Error` < `Critical`

`Notice` sits between `Info` and `Warning` for normal but notable events. Unlike plain function calls (such as `spdlog::debug`), every `LOG_*` macro expands to an `if` check around the arguments—so **neither** compile-time-stripped calls **nor** runtime-filtered calls evaluate their argument expressions.

---

## Examples

### 1. All nine severity levels and runtime filtering

Set the level to `TraceL3` to see every tier, then raise it to `Warning` to suppress `Info` and below.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink),
        quill::PatternFormatterOptions{"%(log_level:<9) %(message)"});

    logger->set_log_level(quill::LogLevel::TraceL3);   // show everything

    LOG_TRACE_L3(logger, "trace level 3: the tiniest details");
    LOG_TRACE_L2(logger, "trace level 2");
    LOG_TRACE_L1(logger, "trace level 1");
    LOG_DEBUG(logger, "debug: useful while developing");
    LOG_INFO(logger, "info: normal events");
    LOG_NOTICE(logger, "notice: normal but important");
    LOG_WARNING(logger, "warning: something looks off");
    LOG_ERROR(logger, "error: something failed");
    LOG_CRITICAL(logger, "critical: the program is in trouble");

    logger->set_log_level(quill::LogLevel::Warning);   // from now on, warning and above
    LOG_INFO(logger, "hidden");
    LOG_WARNING(logger, "shown");

    logger->flush_log();
}
```

</CppRun>

Output:

```text
TRACE_L3  trace level 3: the tiniest details
TRACE_L2  trace level 2
TRACE_L1  trace level 1
DEBUG     debug: useful while developing
INFO      info: normal events
NOTICE    notice: normal but important
WARNING   warning: something looks off
ERROR     error: something failed
CRITICAL  critical: the program is in trouble
WARNING   shown
```

### 2. Macros skip evaluating filtered arguments

Both the compile-time-removed `LOG_DEBUG` and the runtime-filtered `LOG_INFO` skip calling `expensive()`.

<CppRun>

```cpp
#define QUILL_COMPILE_ACTIVE_LOG_LEVEL QUILL_COMPILE_ACTIVE_LOG_LEVEL_INFO   // before the include
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <iostream>
#include <utility>

int expensive(const char* who) {
    std::cout << "  (expensive() called from " << who << ")\n";
    return 42;
}

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    // removed at compile time (below INFO): the argument is never evaluated
    LOG_DEBUG(logger, "compile-time removed {}", expensive("LOG_DEBUG"));

    // compiled in, but the runtime level is Info... so debug is filtered
    logger->set_log_level(quill::LogLevel::Warning);
    LOG_INFO(logger, "runtime filtered {}", expensive("LOG_INFO"));

    // passes both checks: evaluated and logged
    LOG_WARNING(logger, "shown {}", expensive("LOG_WARNING"));
    logger->flush_log();
}
```

</CppRun>

Output:

```text
  (expensive() called from LOG_WARNING)
[WARNING] shown 42
```

### 3. Automatic `name: value` formatting with `LOGV_`

`LOGV_INFO` prints each variable's name and value without manually writing `{}` placeholders.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <string>
#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"%(log_level) %(message)"});

    int user_id = 42;
    std::string name = "Kenura";
    double score = 9.5;

    // LOGV_ prints the variable NAMES for you
    LOGV_INFO(logger, "login", user_id, name, score);

    // the same thing written by hand
    LOG_INFO(logger, "login [user_id: {}, name: {}, score: {}]", user_id, name, score);

    logger->flush_log();
}
```

</CppRun>

Output:

```text
INFO login [user_id: 42, name: Kenura, score: 9.5]
INFO login [user_id: 42, name: Kenura, score: 9.5]
```

---

## Notes & gotchas

- **Define `QUILL_COMPILE_ACTIVE_LOG_LEVEL` before including `LogMacros.h`:** Even better, pass `-DQUILL_COMPILE_ACTIVE_LOG_LEVEL=...` via your build system so every translation unit agrees.
- **Override the starting level via environment variable:** Running `QUILL_LOG_LEVEL=debug ./app` sets the initial runtime level of created loggers without recompiling.
- **When to pick `LOGV_` vs. `LOG_`:** `LOGV_` prevents mismatched labels and values during debugging, while `LOG_` gives you full control over sentence wording and format specifiers.

---

## See also

- [Patterns: shaping each line](/languages/cpp/quill/04-patterns) — align level names with `%(log_level:<9)` and customize line layout
- [spdlog macros and source location](/languages/cpp/spdlog/07-macros-and-source-location) — compare `QUILL_COMPILE_ACTIVE_LOG_LEVEL` with `SPDLOG_ACTIVE_LEVEL`
- [Quill pitfalls](/languages/cpp/quill/08-pitfalls) — compile-time macro ordering and other gotchas

## Official reference

- [Quill: Log levels](https://quillcpp.readthedocs.io/en/latest/log_levels.html)
- [Quill: Logging macros](https://quillcpp.readthedocs.io/en/latest/logging_macros.html)
