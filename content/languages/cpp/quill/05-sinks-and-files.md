---
title: "Sinks: console, files and rotation"
date: 2026-11-09
description: "FileSink and FileSinkConfig, one logger with several sinks, per-sink level filters, and RotatingFileSink."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Sinks: console, files and rotation

In Quill, each **sink** writes formatted log lines to a single destination—console, a plain file, or a rotating file. You configure file sinks with a small config struct passed to `create_or_get_sink()`, and you can attach multiple sinks with independent level filters to one logger.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>sink</i> = quill::Frontend::create_or_get_sink&lt;quill::FileSink&gt;( <i>path</i>, <i>cfg</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>sink</i>-&gt;set_log_level_filter( quill::LogLevel::<i>Level</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>log</i> = quill::Frontend::create_or_get_logger( <i>name</i>, { <i>sink1</i>, <i>sink2</i> }, <i>pattern_opts</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>rot</i> = quill::Frontend::create_or_get_sink&lt;quill::RotatingFileSink&gt;( <i>path</i>, <i>rot_cfg</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`path`, `cfg`** *(1)* — for file sinks, the file path doubles as the sink's registry name (so the same file is never opened twice). `quill::FileSinkConfig` controls open mode (`'a'` append by default, `'w'` truncate).
- **`set_log_level_filter(...)`** *(2)* — restricts a specific sink to messages at or above `Level` while leaving other sinks unaffected.
- **`{ sink1, sink2 }`** *(3)* — attaches multiple sinks to a single logger.
- **`RotatingFileSinkConfig`** *(4)* — configures `set_rotation_max_file_size(bytes)`, `set_max_backup_files(n)`, and optional time-based rules such as `set_rotation_time_daily("18:30")`.

---

## Explanation

Every message passes **two** filters: first the **logger's** log level, then each attached **sink's** level filter. That lets you keep a verbose `Debug` file sink alongside a quiet `Warning`-only console sink on the same logger.

`RotatingFileSink` bounds disk usage by renaming `app.log` -> `app.1.log` -> `app.2.log` when the active file reaches its size limit (or scheduled rotation time), deleting archives beyond `max_backup_files`.

---

## Examples

### 1. Writing to a file with `FileSink`

An immediately invoked lambda keeps `FileSinkConfig` setup compact; `'w'` starts with a clean file on each run.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/FileSink.h"

#include <fstream>
#include <iostream>
#include <utility>

int main() {
    quill::Backend::start();

    auto file_sink = quill::Frontend::create_or_get_sink<quill::FileSink>(
        "logs/app.log",
        []() {
            quill::FileSinkConfig cfg;
            cfg.set_open_mode('w');   // 'w' = start empty, 'a' = append (the default)
            return cfg;
        }());

    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "file", std::move(file_sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    LOG_INFO(logger, "written to a file, not the console");
    LOG_WARNING(logger, "{} warning so far", 1);

    logger->flush_log();   // blocks until the backend has written AND flushed

    std::ifstream in("logs/app.log");
    std::cout << in.rdbuf();
}
```

</CppRun>

Output:

```text
[INFO] written to a file, not the console
[WARNING] 1 warning so far
```

### 2. One logger, two sinks with per-sink filtering

Pass `{console, file}` to one logger so only warnings and errors appear on screen while every `Debug` line is saved to disk.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"
#include "quill/sinks/FileSink.h"

#include <fstream>
#include <iostream>
#include <utility>

int main() {
    quill::Backend::start();

    auto console = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    console->set_log_level_filter(quill::LogLevel::Warning);   // console: only problems

    auto file = quill::Frontend::create_or_get_sink<quill::FileSink>(
        "logs/both.log", []() {
            quill::FileSinkConfig cfg;
            cfg.set_open_mode('w');
            return cfg;
        }());
    // the file sink has no filter, so it keeps everything the logger lets through

    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "app", {console, file}, quill::PatternFormatterOptions{"[%(log_level)] %(message)"});
    logger->set_log_level(quill::LogLevel::Debug);

    LOG_DEBUG(logger, "cache warmed up");
    LOG_INFO(logger, "server started");
    LOG_ERROR(logger, "lost connection");
    logger->flush_log();

    std::cout << "--- logs/both.log ---\n";
    std::ifstream in("logs/both.log");
    std::cout << in.rdbuf();
}
```

</CppRun>

Output:

```text
[ERROR] lost connection
--- logs/both.log ---
[DEBUG] cache warmed up
[INFO] server started
[ERROR] lost connection
```

### 3. Rotating log files by size with `RotatingFileSink`

Cap each file at 1 KB and keep 2 backup files; `app.log` always holds the newest entries and `app.2.log` the oldest.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/RotatingFileSink.h"

#include <filesystem>
#include <iostream>
#include <set>
#include <utility>

namespace fs = std::filesystem;

int main() {
    fs::remove_all("logs/rot");
    quill::Backend::start();

    auto sink = quill::Frontend::create_or_get_sink<quill::RotatingFileSink>(
        "logs/rot/app.log", []() {
            quill::RotatingFileSinkConfig cfg;
            cfg.set_open_mode('w');
            cfg.set_rotation_max_file_size(1024);   // 1 KB per file (tiny, for the demo)
            cfg.set_max_backup_files(2);            // keep 2 old files
            return cfg;
        }());

    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "rot", std::move(sink), quill::PatternFormatterOptions{"%(message)"});

    for (int i = 0; i < 100; ++i)
        LOG_INFO(logger, "line {:03} with some padding text", i);
    logger->flush_log();

    std::set<std::string> names;
    for (auto& e : fs::directory_iterator("logs/rot")) names.insert(e.path().filename().string());
    for (auto& n : names) std::cout << n << "  " << fs::file_size("logs/rot/" + n) << " bytes\n";
}
```

</CppRun>

Output:

```text
app.1.log  1024 bytes
app.2.log  1024 bytes
app.log  128 bytes
```

---

## Notes & gotchas

- **Logger level still comes first:** If the logger stays at the default `Info`, a sink with no filter (or a `Debug` filter) will never receive `Debug` messages.
- **File path is the sink's identity:** Calling `create_or_get_sink<quill::FileSink>("logs/app.log", ...)` twice returns the same open sink so two sinks never fight over the same file handle.
- **Combine size and daily rotation:** `RotatingFileSinkConfig` lets you set both `set_rotation_max_file_size(...)` and `set_rotation_time_daily("18:30")` on the same sink.

---

## See also

- [Frontend, backend and the lifecycle](/languages/cpp/quill/02-frontend-and-backend) — why `flush_log()` guarantees file writes are on disk
- [Patterns: shaping each line](/languages/cpp/quill/04-patterns) — sharing a sink across multiple formatted loggers
- [spdlog rotating and daily files](/languages/cpp/spdlog/05-rotating-and-daily) — compare Quill's `RotatingFileSink` with spdlog's rotating/daily sinks

## Official reference

- [Quill: Sinks](https://quillcpp.readthedocs.io/en/latest/sinks.html)
- [Quill: Sink types](https://quillcpp.readthedocs.io/en/latest/sink_types.html)
