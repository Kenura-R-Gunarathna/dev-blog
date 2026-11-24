---
title: "Frontend, backend and the lifecycle"
date: 2026-11-09
description: "Backend::start, sinks and loggers, flush_log, Frontend::get_logger, and why a queued message can be lost on a crash."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Frontend, backend and the lifecycle

Quill separates logging into a **frontend** (your threads enqueueing raw arguments into lock-free queues) and a single **backend** thread (draining queues, formatting messages, and writing to sinks). Understanding this split explains how loggers are created, looked up, and flushed before exit.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>quill::Backend::start();</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>sink</i> = quill::Frontend::create_or_get_sink&lt;<i>SinkType</i>&gt;( <i>name</i>, <i>args</i>... );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>quill::Logger* <i>log</i> = quill::Frontend::create_or_get_logger( <i>name</i>, <i>sink</i>, <i>pattern_opts</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>quill::Logger* <i>log</i> = quill::Frontend::get_logger( <i>name</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code><i>log</i>-&gt;flush_log();</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **`Backend::start()`** *(1)* — starts the single background thread that formats and writes all log entries (call once at startup).
- **`create_or_get_sink<SinkType>`** *(2)* — creates or retrieves a named sink (e.g. `quill::ConsoleSink`, `quill::FileSink`) that decides *where* logs go.
- **`create_or_get_logger`** *(3)* — creates or retrieves a named `quill::Logger*` bound to one or more sinks and optional `quill::PatternFormatterOptions`.
- **`get_logger(name)`** *(4)* — looks up an existing logger by name; returns `nullptr` if not found.
- **`flush_log()`** *(5)* — blocks the calling thread until the backend has formatted and written every message queued so far.

---

## Explanation

Setting up Quill manually always follows three steps: start the backend, create one or more sinks, and create a logger attached to those sinks.

Because the backend runs asynchronously, there is a brief window between calling `LOG_INFO(...)` and the line actually hitting the console or disk. Normal `return` from `main()` drains all queues automatically, but an abrupt termination (such as `std::_Exit`, `abort()`, or a crash) skips destructors and loses any unflushed messages unless you call `flush_log()` or install a signal handler.

---

## Examples

### 1. Three-step manual setup with `Backend` and `Frontend`

Start the backend, create a `ConsoleSink`, attach it to a named logger with a custom pattern, and call `flush_log()`.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <utility>

int main() {
    // 1. start the backend thread (it formats and writes everything)
    quill::Backend::start();

    // 2. a sink says WHERE to write; a logger says WHAT and HOW
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink),
        quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    // 3. log
    LOG_INFO(logger, "hello from the frontend");
    LOG_INFO(logger, "{} + {} = {}", 2, 3, 2 + 3);

    logger->flush_log();   // wait until the backend has written everything
}
```

</CppRun>

Output:

```text
[INFO] hello from the frontend
[INFO] 2 + 3 = 5
```

### 2. Looking up existing loggers by name

`get_logger` returns `nullptr` for unknown names, while `create_or_get_logger` returns the existing logger instead of throwing.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <iostream>
#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    quill::Logger* same = quill::Frontend::get_logger("app");
    std::cout << "get_logger(\"app\") is the same logger: " << (same == logger) << "\n";

    quill::Logger* missing = quill::Frontend::get_logger("nope");
    std::cout << "get_logger(\"nope\") is null: " << (missing == nullptr) << "\n";

    // create_or_get_logger with an existing name just returns the old one
    quill::Logger* again = quill::Frontend::create_or_get_logger("app", quill::Frontend::get_sink("console"));
    std::cout << "create_or_get_logger(\"app\") returned the old one: " << (again == logger) << "\n";

    LOG_INFO(logger, "done");
    logger->flush_log();
}
```

</CppRun>

Output:

```text
get_logger("app") is the same logger: 1
get_logger("nope") is null: 1
create_or_get_logger("app") returned the old one: 1
[INFO] done
```

### 3. Queued messages lost on an abrupt exit

Calling `std::_Exit(0)` simulates a crash: destructors never run, so the queued message disappears before the backend writes it.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <cstdlib>
#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    LOG_INFO(logger, "this message is queued, not yet written");

    std::_Exit(0);   // simulates a crash: no destructors run, nothing drains the queue
}
```

</CppRun>

Output:

```text
(nothing is printed)
```

### 4. Calling `flush_log()` before an abrupt exit

Waiting with `logger->flush_log()` ensures the backend finishes writing before `std::_Exit(0)` terminates the process.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <cstdlib>
#include <utility>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    LOG_INFO(logger, "this message is queued, not yet written");

    logger->flush_log();   // wait for the backend to write it
    std::_Exit(0);         // same abrupt exit as before, but now nothing is lost
}
```

</CppRun>

Output:

```text
[INFO] this message is queued, not yet written
```

---

## Notes & gotchas

- **`flush_log()` really blocks:** Unlike spdlog's async `flush()`, Quill's `flush_log()` waits until the backend thread has finished writing everything queued up to that point.
- **Reusing a logger name ignores new options:** Calling `create_or_get_logger("app", ...)` a second time with a different pattern or sink silently returns the original `"app"` logger unchanged.
- **Crash protection via signal handlers:** For real crashes (`SIGSEGV`, `SIGABRT`), use `quill::simple_logger_with_signal_handler()` or pass `quill::SignalHandlerOptions` to `Backend::start()` so Quill flushes queued logs before dying.

---

## See also

- [Your first log](/languages/cpp/quill/01-first-log) — one-line setup with `quill::simple_logger()`
- [Sinks and files](/languages/cpp/quill/05-sinks-and-files) — writing to files, rotating files, and multiple sinks
- [spdlog async logging](/languages/cpp/spdlog/09-async-logging) — compare Quill's architecture with spdlog's thread pool

## Official reference

- [Quill: Quick start, architecture](https://quillcpp.readthedocs.io/en/latest/quick_start.html)
- [Quill: Loggers](https://quillcpp.readthedocs.io/en/latest/loggers.html)
- [Quill: Sinks](https://quillcpp.readthedocs.io/en/latest/sinks.html)
