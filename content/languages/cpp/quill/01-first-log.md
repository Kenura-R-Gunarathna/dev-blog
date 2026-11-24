---
title: "Your first log"
date: 2026-11-09
description: "simple_logger gets you logging in three lines. LOG_INFO and friends, the default level, and the macro-free alternative."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Your first log

Quill is an asynchronous logger: your hot thread only copies raw arguments into a thread-local queue, while a dedicated **backend thread** formats and writes them out. `quill::simple_logger()` starts that backend and returns a console logger in a single call, ready to use with `LOG_INFO`, `LOG_WARNING`, `LOG_ERROR`, and friends.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>quill::Logger* <i>logger</i> = quill::simple_logger();</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>LOG_<i>LEVEL</i>( <i>logger</i>, <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;set_log_level( quill::LogLevel::<i>Level</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>quill::<i>level</i>( <i>logger</i>, <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`quill::simple_logger()`** *(1)* — from `"quill/SimpleSetup.h"`; starts the backend thread and returns a ready-to-use console `quill::Logger*`.
- **`LOG_LEVEL(...)`** *(2)* — from `"quill/LogMacros.h"`; macros such as `LOG_INFO`, `LOG_WARNING`, `LOG_ERROR`, and `LOG_DEBUG` using `{fmt}`-style format strings.
- **`set_log_level(...)`** *(3)* — changes the logger's minimum severity threshold (default is `quill::LogLevel::Info`).
- **`quill::level(...)`** *(4)* — from `"quill/LogFunctions.h"`; macro-free function equivalents like `quill::info(...)` and `quill::warning(...)`.

---

## Explanation

Every log call in Quill passes a `quill::Logger*` pointer (there is no implicit global default logger like `spdlog::info()`). Because formatting happens on the background thread, the calling thread only pays to enqueue the arguments and moves on immediately.

Just like spdlog, the default threshold is `Info`, so `LOG_DEBUG` is silently skipped until you lower it with `logger->set_log_level(quill::LogLevel::Debug)`. On normal program exit, Quill automatically flushes and stops the backend thread.

---

## Examples

### 1. Logging with `simple_logger` and `LOG_*` macros

`simple_logger()` starts the backend and gives you a console logger; `set_log_level` enables `LOG_DEBUG`.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/LogMacros.h"
#include "quill/SimpleSetup.h"

int main() {
    // starts the backend thread and makes a console logger in one call
    quill::Logger* logger = quill::simple_logger();

    LOG_INFO(logger, "Hello from {}!", "Quill");
    LOG_INFO(logger, "{} is {} years old", "Kenura", 20);
    LOG_WARNING(logger, "disk is {:.1f}% full", 91.256);
    LOG_ERROR(logger, "could not open {}", "config.json");

    LOG_DEBUG(logger, "you will NOT see this");   // default level is info
    logger->set_log_level(quill::LogLevel::Debug);
    LOG_DEBUG(logger, "now you will");
}
```

</CppRun>

Output:

```text
12:03:04.829768006 [383] a.cpp:9                      LOG_INFO      Hello from Quill!
12:03:04.829882110 [383] a.cpp:10                     LOG_INFO      Kenura is 20 years old
12:03:04.829882802 [383] a.cpp:11                     LOG_WARNING   disk is 91.3% full
12:03:04.829883396 [383] a.cpp:12                     LOG_ERROR     could not open config.json
12:03:04.829884091 [383] a.cpp:16                     LOG_DEBUG     now you will
```

### 2. Macro-free logging with `quill/LogFunctions.h`

If you prefer ordinary functions over macros, include `"quill/LogFunctions.h"` and call `quill::info`, `quill::warning`, etc.

<CppRun>

```cpp
#include "quill/LogFunctions.h"
#include "quill/SimpleSetup.h"

int main() {
    auto* logger = quill::simple_logger();
    quill::info(logger, "Hello from {}!", "Quill");     // no macro
    quill::warning(logger, "{} items left", 3);
}
```

</CppRun>

Output:

```text
12:03:04.884130166 [385] a2.cpp:6                     LOG_INFO      Hello from Quill!
12:03:04.884206566 [385] a2.cpp:7                     LOG_WARNING   3 items left
```

---

## Notes & gotchas

- **No `{fmt}` namespace collisions:** Quill bundles its own copy of `{fmt}` inside `namespace fmtquill`, so it never clashes with a standalone `{fmt}` library in your project.
- **Macros are faster than functions:** `LOG_*` macros check the log level *before* evaluating arguments and can be stripped at compile time; `quill::info()` functions cannot skip argument evaluation.
- **Default pattern includes source location:** Out of the box, Quill prints timestamp, thread ID, `file:line`, level, and message.

---

## See also

- [Frontend, backend and the lifecycle](/languages/cpp/quill/02-frontend-and-backend) — how `Backend::start()`, `Frontend`, and `flush_log()` work under the hood
- [Levels, macros and LOGV](/languages/cpp/quill/03-levels-and-macros) — all nine log levels, compile-time stripping, and `LOGV_`
- [Choosing a C++ logger](/topics/logging/choosing-a-logger) — when to pick Quill vs. spdlog

## Official reference

- [Quill: Quick start](https://quillcpp.readthedocs.io/en/latest/quick_start.html)
- [Quill: Macro-free mode](https://quillcpp.readthedocs.io/en/latest/macro_free_mode.html)
