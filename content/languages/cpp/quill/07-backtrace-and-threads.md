---
title: "Backtrace and threads"
date: 2026-11-24
description: "Keep hidden debug logs around with init_backtrace, log safely from multiple threads, and preallocate thread queues so the hot path never pauses."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Backtrace and threads

Quill gives you a zero-noise **backtrace ring buffer** (`LOG_BACKTRACE`) that only replays recent diagnostic messages when an error strikes, plus lock-free **per-thread SPSC queues** so multiple worker threads can share a single `quill::Logger*` without ever contending on a mutex.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>logger</i>-&gt;init_backtrace( <i>capacity</i>, quill::LogLevel::<i>trigger_level</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>LOG_BACKTRACE( <i>logger</i>, <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;flush_backtrace();</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>quill::Frontend::preallocate();</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`init_backtrace(capacity, trigger_level)`** *(1)* — enables a ring buffer holding the last `capacity` `LOG_BACKTRACE` messages; automatically dumps them whenever a message at or above `trigger_level` is logged (omit `trigger_level` for manual-only dumping).
- **`LOG_BACKTRACE(...)`** *(2)* — records a message strictly into the backtrace ring buffer without writing it to sinks.
- **`flush_backtrace()`** *(3)* — manually dumps all buffered backtrace entries on demand.
- **`quill::Frontend::preallocate()`** *(4)* — optional per-thread call that allocates the calling thread's SPSC queue upfront, keeping the one-time heap allocation off latency-critical loops.

---

## Explanation

In **backtrace mode**, `LOG_BACKTRACE` entries overwrite the oldest slot in a fixed ring buffer in RAM. Your disk stays clean during normal operation, and the instant an `Error` (or `Critical`) occurs, Quill automatically replays the last `N` steps leading up to the failure.

For **multithreading**, every thread that logs automatically gets its own **single-producer, single-consumer (SPSC)** queue. Worker threads never block each other on a shared mutex; the single backend thread polls all queues, sorts messages by timestamp, and writes them out in chronological order.

---

## Examples

### 1. Backtrace: debug logs only when things go wrong

Store the last 3 `LOG_BACKTRACE` messages in memory and dump them automatically when `LOG_ERROR` fires.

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
        "app", std::move(sink), quill::PatternFormatterOptions{"[%(log_level)] %(message)"});

    // Keep the last 3 backtrace messages; dump them automatically on Error or worse
    logger->init_backtrace(3, quill::LogLevel::Error);

    for (int i = 1; i <= 5; ++i) {
        LOG_BACKTRACE(logger, "checking step {}", i);
    }

    // Nothing from LOG_BACKTRACE has been printed yet...
    // Now an error happens, and Quill automatically replays steps 3, 4, and 5:
    LOG_ERROR(logger, "step 5 failed!");

    logger->flush_log();
}
```

</CppRun>

Output:

```text
[ERROR] step 5 failed!
[BACKTRACE] checking step 3
[BACKTRACE] checking step 4
[BACKTRACE] checking step 5
```

### 2. Logging from multiple threads with `preallocate()`

Share one `quill::Logger*` across worker threads; each thread preallocates its own lock-free SPSC queue before logging.

<CppRun>

```cpp
#include "quill/Backend.h"
#include "quill/Frontend.h"
#include "quill/LogMacros.h"
#include "quill/Logger.h"
#include "quill/sinks/ConsoleSink.h"

#include <thread>
#include <utility>
#include <vector>

int main() {
    quill::Backend::start();
    auto sink = quill::Frontend::create_or_get_sink<quill::ConsoleSink>("console");
    quill::Logger* logger = quill::Frontend::create_or_get_logger(
        "workers", std::move(sink),
        quill::PatternFormatterOptions{"[T:%(thread_id)] [%(log_level)] %(message)"});

    std::vector<std::thread> threads;
    for (int id = 1; id <= 3; ++id) {
        threads.emplace_back([logger, id] {
            // Optional: allocate this thread's queue before timing-sensitive work starts
            quill::Frontend::preallocate();

            LOG_INFO(logger, "worker {} started", id);
            LOG_INFO(logger, "worker {} finished", id);
        });
    }

    for (auto& t : threads) {
        t.join();
    }

    logger->flush_log();
}
```

</CppRun>

Output (thread IDs and interleaving will vary):

```text
[T:1024] [INFO] worker 1 started
[T:1025] [INFO] worker 2 started
[T:1024] [INFO] worker 1 finished
[T:1026] [INFO] worker 3 started
[T:1025] [INFO] worker 2 finished
[T:1026] [INFO] worker 3 finished
```

---

## Notes & gotchas

- **Sharing one `Logger*` across threads is completely safe:** You don't need a logger per thread—Quill manages per-thread SPSC queues transparently behind the scenes.
- **Call `preallocate()` once per latency-sensitive thread:** Otherwise, the thread's very first log call pays for a one-time heap allocation to create its queue.
- **Manual vs. automatic backtrace flushing:** Omit the second argument (`logger->init_backtrace(16)`) if you only want to dump the buffer manually via `logger->flush_backtrace()`.

---

## See also

- [Frontend, backend and the lifecycle](/languages/cpp/quill/02-frontend-and-backend) — how the backend thread drains per-thread queues
- [spdlog flushing and backtrace](/languages/cpp/spdlog/08-flushing-and-backtrace) — compare Quill's `LOG_BACKTRACE` with spdlog's `enable_backtrace()`
- [Choosing a C++ logger](/topics/logging/choosing-a-logger) — when Quill's per-thread SPSC design shines

## Official reference

- [Quill: Backtrace](https://quillcpp.readthedocs.io/en/latest/cheat_sheet.html#backtrace)
- [Quill: Multithreading & Preallocation](https://quillcpp.readthedocs.io/en/latest/cheat_sheet.html)
