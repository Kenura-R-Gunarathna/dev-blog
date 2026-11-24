---
title: "Flushing and backtrace"
date: 2026-11-09
description: "flush_on and flush_every so logs reach the disk, and enable_backtrace to replay debug messages after an error."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Flushing and backtrace

File sinks buffer writes in memory for speed, which means recent log lines can disappear if your program crashes. spdlog gives you **automatic flush policies** (`flush_on`, `flush_every`) to keep disk logs current, plus an in-memory **backtrace ring buffer** to replay recent debug logs only when an error actually happens.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>logger</i>-&gt;flush_on( spdlog::level::<i>level_enum</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::flush_every( std::chrono::seconds( <i>n</i> ) );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;enable_backtrace( <i>n_messages</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;dump_backtrace();</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`flush_on(level)`** *(1)* — automatically flushes the logger whenever a message at or above `level` is logged (e.g. `spdlog::level::warn`).
- **`flush_every(duration)`** *(2)* — spawns a background worker that periodically flushes all registered loggers every `duration`.
- **`enable_backtrace(n_messages)`** *(3)* — allocates a fixed-size ring buffer storing the last `n_messages` log entries, even those filtered out by the logger's level.
- **`dump_backtrace()`** *(4)* — outputs every message currently held in the ring buffer to the logger's sinks.

---

## Explanation

**Flushing** trades a small amount of I/O for crash safety. A common production setup combines `flush_on(spdlog::level::warn)` (so errors hit disk immediately) with `spdlog::flush_every(std::chrono::seconds(3))` (so normal `info` logs are never more than a few seconds stale).

**Backtrace** lets you run at `info` level in production without losing diagnostic context. Filtered `debug`/`trace` calls are stored cheaply in a circular buffer in RAM; if an error occurs, calling `dump_backtrace()` replays the exact trail of events that led up to it.

---

## Examples

### 1. Flushing automatically on warnings with `flush_on`

The first two `info` lines stay buffered in memory until the `warn` arrives and triggers a flush of all three lines to disk.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/basic_file_sink.h>
#include <fstream>
#include <iostream>

int main() {
    auto file = spdlog::basic_logger_mt("file", "logs/flush.log", true);
    file->set_pattern("[%l] %v");

    auto count_lines = [] {
        std::ifstream in("logs/flush.log");
        int n = 0;
        for (std::string line; std::getline(in, line);) ++n;
        return n;
    };

    file->info("first");
    file->info("second");
    std::cout << "after two infos:  " << count_lines() << " lines on disk\n";

    file->flush_on(spdlog::level::warn);   // flush whenever a warn or worse is logged
    file->warn("third");
    std::cout << "after a warn:     " << count_lines() << " lines on disk\n";
}
```

</CppRun>

Output:

```text
after two infos:  0 lines on disk
after a warn:     3 lines on disk
```

### 2. Replaying filtered debug logs with `enable_backtrace`

Even with the logger set to `info`, `enable_backtrace(4)` retains the last 4 messages of any level until `dump_backtrace()` prints them.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/stdout_color_sinks.h>

int main() {
    auto logger = spdlog::stdout_color_mt("app");
    logger->set_pattern("[%l] %v");
    logger->set_level(spdlog::level::info);     // debug messages are filtered...

    logger->enable_backtrace(4);                // ...but the last 4 messages are kept anyway

    for (int i = 1; i <= 5; ++i)
        logger->debug("processing item {}", i);

    logger->error("item 5 failed!");

    logger->dump_backtrace();                   // now show what led up to it
}
```

</CppRun>

Output:

```text
[error] item 5 failed!
[info] ****************** Backtrace Start ******************
[debug] processing item 3
[debug] processing item 4
[debug] processing item 5
[error] item 5 failed!
[info] ****************** Backtrace End ********************
```

---

## Notes & gotchas

- **The backtrace ring buffer stores *all* levels:** Both filtered (`debug`) and emitted (`error`) messages take slots in the buffer, which is why `item 5 failed!` appears in the dump and items 1 and 2 were evicted.
- **`flush_every()` requires `_mt` loggers:** Because the periodic flusher runs on a background thread, only use `spdlog::flush_every()` with thread-safe (`_mt`) loggers.
- **Async loggers treat `flush()` asynchronously:** On an `async_logger`, `flush()` enqueues a flush command rather than blocking—use `spdlog::shutdown()` to wait for all queued messages to hit disk.

---

## See also

- [Sinks: console, files, or both](/languages/cpp/spdlog/04-sinks-and-files) — why file sinks buffer writes in memory
- [Async logging](/languages/cpp/spdlog/09-async-logging) — how flushing and shutdown behave with a background thread pool
- [Quill backtrace and threads](/languages/cpp/quill/07-backtrace-and-threads) — automatic error-triggered backtrace in Quill

## Official reference

- [spdlog: Flush policy](https://github.com/gabime/spdlog/wiki/Flush-policy)
- [spdlog: QuickStart, backtrace support](https://github.com/gabime/spdlog/wiki/QuickStart)
