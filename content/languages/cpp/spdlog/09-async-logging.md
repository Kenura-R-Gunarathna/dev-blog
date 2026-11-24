---
title: "Async logging"
date: 2026-11-09
description: "async_factory and the thread pool: log calls return immediately and a background thread does the writing."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Async logging

A synchronous logger formats and writes to the console or disk before `info()` returns, which can stall latency-sensitive code. An **async** logger pushes the message onto a bounded queue and returns immediately while a background thread from spdlog's thread pool handles the actual I/O.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>spdlog::init_thread_pool( <i>queue_size</i>, <i>thread_count</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>log</i> = spdlog::stdout_color_mt&lt;spdlog::async_factory&gt;( <i>name</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>log</i> = std::make_shared&lt;spdlog::async_logger&gt;( <i>name</i>, <i>sink</i>, spdlog::thread_pool(), <i>policy</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::shutdown();</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`queue_size`, `thread_count`** *(1)* — capacity of the message queue (e.g. `8192`) and number of background worker threads (use `1` to preserve strict message ordering).
- **`spdlog::async_factory`** *(2)* — template argument turning any factory helper (`stdout_color_mt`, `basic_logger_mt`, `rotating_logger_mt`) into an async logger (use `async_factory_nonblock` to drop oldest instead of blocking).
- **`policy`** *(3)* — `spdlog::async_overflow_policy`: `block` (wait when full, default), `overrun_oldest` (drop oldest queued item), or `discard_new` (drop the incoming message).
- **`spdlog::shutdown()`** *(4)* — drains the queue, flushes sinks, and cleanly stops the background thread pool before exit.

---

## Explanation

When you log on an async logger, the calling thread formats the message into a queue entry and pushes it into the global thread pool. The background worker pops entries and writes them to the logger's sinks.

Because writing happens asynchronously, `logger->flush()` only enqueues a flush marker—it does **not** wait for the worker to finish. Always call `spdlog::shutdown()` at program exit if you need a guarantee that every queued message has been written.

---

## Examples

### 1. Creating an async logger with `async_factory`

Initialize the thread pool, pass `spdlog::async_factory` to the factory function, and call `spdlog::shutdown()` to drain the queue before printing `"main is done"`.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/async.h>
#include <spdlog/sinks/stdout_color_sinks.h>

int main() {
    // queue of 8192 messages, 1 background thread
    spdlog::init_thread_pool(8192, 1);

    auto logger = spdlog::stdout_color_mt<spdlog::async_factory>("async");
    logger->set_pattern("[%n] [%l] %v");

    for (int i = 1; i <= 3; ++i)
        logger->info("message {}", i);   // returns right away; a background thread prints

    spdlog::shutdown();   // waits for the queue to empty, then stops the thread
    fmt::print("main is done\n");
}
```

</CppRun>

Output:

```text
[async] [info] message 1
[async] [info] message 2
[async] [info] message 3
main is done
```

### 2. Many threads sharing one `async_logger`

Construct `spdlog::async_logger` directly when you want explicit control over sinks and the overflow policy (`block`, `overrun_oldest`, or `discard_new`).

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/async.h>
#include <spdlog/sinks/stdout_color_sinks.h>
#include <thread>
#include <vector>

int main() {
    spdlog::init_thread_pool(8192, 1);
    auto sink = std::make_shared<spdlog::sinks::stdout_color_sink_mt>();
    auto logger = std::make_shared<spdlog::async_logger>(
        "worker", sink, spdlog::thread_pool(),
        spdlog::async_overflow_policy::block);   // full queue: wait (the default)
    logger->set_pattern("[%l] %v");

    std::vector<std::thread> threads;
    for (int t = 0; t < 3; ++t)
        threads.emplace_back([logger, t] {
            for (int i = 0; i < 2; ++i) logger->info("thread {} step {}", t, i);
        });
    for (auto& th : threads) th.join();

    logger->flush();
    spdlog::shutdown();
}
```

</CppRun>

Output (the order between threads changes from run to run):

```text
[info] thread 0 step 0
[info] thread 1 step 0
[info] thread 1 step 1
[info] thread 0 step 1
[info] thread 2 step 0
[info] thread 2 step 1
```

---

## Notes & gotchas

- **`flush()` does not block on an async logger:** It only queues a flush request. Call `spdlog::shutdown()` to wait until the queue is completely drained.
- **Keep `thread_count = 1` for ordered output:** Using multiple worker threads can reorder messages from the same thread because workers compete to write to the sink.
- **Don't reach for async by default:** Synchronous loggers are simpler and fast enough for most apps. If ultra-low hot-path latency is your primary goal, also consider Quill, which defers formatting itself to the backend thread.

---

## See also

- [Flushing and backtrace](/languages/cpp/spdlog/08-flushing-and-backtrace) — flush policies for synchronous and async loggers
- [Quill frontend and backend](/languages/cpp/quill/02-frontend-and-backend) — how Quill's always-async architecture differs from spdlog's
- [Choosing a C++ logger](/topics/logging/choosing-a-logger) — comparing spdlog async mode with Quill

## Official reference

- [spdlog: Asynchronous logging](https://github.com/gabime/spdlog/wiki/Asynchronous-logging)
- [spdlog: Thread safety](https://github.com/gabime/spdlog/wiki/Thread-Safety)
