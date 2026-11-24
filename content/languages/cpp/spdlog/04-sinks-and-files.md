---
title: "Sinks: console, files, or both"
date: 2026-11-09
description: "basic_file_sink, one logger with several sinks, and a different level for each sink."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Sinks: console, files, or both

In spdlog, a **logger** decides *whether* a message is accepted, while its **sinks** decide *where* it goes (console, file, rotating file, etc.). You can use a factory shortcut for a single file sink, or attach several sinks with different levels and patterns to one logger.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>log</i> = spdlog::basic_logger_mt( <i>name</i>, <i>filename</i>, <i>truncate</i> = false );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>sink</i> = std::make_shared&lt;spdlog::sinks::<i>sink_type</i>&gt;( <i>args</i>... );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::logger <i>log</i>( <i>name</i>, { <i>sink1</i>, <i>sink2</i>, ... } );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`name`** *(1, 3)* — logger name (`basic_logger_mt` registers it automatically; constructing `spdlog::logger` directly does not).
- **`filename`, `truncate`** *(1)* — path to the log file (missing parent directories are created automatically). Pass `true` to clear the file on open; default `false` appends.
- **`sink_type`** *(2)* — concrete sink class such as `stdout_color_sink_mt` or `basic_file_sink_mt`.
- **`{ sink1, sink2, ... }`** *(3)* — initializer list of `spdlog::sink_ptr` attached to the logger; each sink can have its own `set_level()` and `set_pattern()`.

---

## Explanation

Every log call passes through **two** level gates:
1. First, the **logger's** level filter. If the message is below it, the call stops immediately.
2. Next, each attached **sink's** level filter. A sink only formats and writes messages at or above its own level.

File sinks buffer writes in memory for speed. Data reaches disk when the buffer fills, the logger is destroyed, or you call `flush()`.

---

## Examples

### 1. Logging to a single file with `basic_logger_mt`

`basic_logger_mt` creates a logger backed by one `basic_file_sink_mt` and automatically creates parent directories like `logs/`.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/basic_file_sink.h>
#include <fstream>
#include <iostream>

int main() {
    // true = truncate: start with an empty file each run
    auto file = spdlog::basic_logger_mt("file", "logs/app.log", true);
    file->set_pattern("[%l] %v");

    file->info("written to a file, not the console");
    file->warn("{} warning so far", 1);
    file->flush();   // make sure it is on disk before we read it back

    std::ifstream in("logs/app.log");
    std::cout << in.rdbuf();
}
```

</CppRun>

Output (read back from `logs/app.log`):

```text
[info] written to a file, not the console
[warning] 1 warning so far
```

### 2. One logger, two sinks with separate levels

Send only warnings and errors to the console while recording everything from `debug` upward in a file.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/stdout_color_sinks.h>
#include <spdlog/sinks/basic_file_sink.h>
#include <fstream>
#include <iostream>

int main() {
    auto console = std::make_shared<spdlog::sinks::stdout_color_sink_mt>();
    console->set_level(spdlog::level::warn);          // console: only problems
    console->set_pattern("console [%l] %v");

    auto file = std::make_shared<spdlog::sinks::basic_file_sink_mt>("logs/both.log", true);
    file->set_level(spdlog::level::debug);            // file: everything
    file->set_pattern("file    [%l] %v");

    spdlog::logger logger("app", {console, file});
    logger.set_level(spdlog::level::debug);           // the logger lets debug through

    logger.debug("cache warmed up");
    logger.info("server started");
    logger.error("lost connection");
    logger.flush();

    std::cout << "--- logs/both.log ---\n";
    std::ifstream in("logs/both.log");
    std::cout << in.rdbuf();
}
```

</CppRun>

Output:

```text
console [error] lost connection
--- logs/both.log ---
file    [debug] cache warmed up
file    [info] server started
file    [error] lost connection
```

---

## Notes & gotchas

- **The logger level must be at least as low as your lowest sink:** Leaving the logger at the default `info` blocks `debug` messages before they ever reach a sink set to `debug`.
- **File writes are buffered:** Call `flush()`, configure `flush_on()`, or use `spdlog::flush_every()` if you need logs on disk immediately (for example, before reading the file back or in case of a crash).
- **Sharing a sink across multiple loggers:** Two loggers can safely share the same `std::shared_ptr` to an `_mt` sink, ensuring their interleaved writes to one file stay serialized.

---

## See also

- [Rotating and daily log files](/languages/cpp/spdlog/05-rotating-and-daily) — cap file sizes or roll over logs by date
- [Flushing and backtrace](/languages/cpp/spdlog/08-flushing-and-backtrace) — automatic flushing policies and crash ring buffers
- [Quill sinks and files](/languages/cpp/quill/05-sinks-and-files) — how Quill handles console, file, and rotating sinks

## Official reference

- [spdlog: Sinks](https://github.com/gabime/spdlog/wiki/Sinks)
- [spdlog: Creating loggers](https://github.com/gabime/spdlog/wiki/Creating-loggers)
