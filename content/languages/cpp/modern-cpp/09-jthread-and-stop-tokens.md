---
title: "std::jthread and stop tokens"
date: 2026-11-24
description: "Avoid std::terminate crashes with RAII auto-joining threads and replace manual atomic flags with built-in std::stop_token cancellation."
tags: [cpp, modern-cpp, concurrency, jthread, threads]
lang: cpp
topic: modern-cpp
---

# `std::jthread` and stop tokens <span class="std-badge">since C++20</span>

An RAII replacement for `std::thread` that automatically requests cancellation and joins on destruction — eliminating `std::terminate()` crashes and hand-rolled `std::atomic<bool>` stop flags.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::jthread <i>t</i>(<i>callable</i>, <i>args...</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>void <i>worker</i>(std::stop_token <i>st</i>, <i>args...</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>t</i>.request_stop();</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Auto-joining thread** — starts a thread from `<thread>`. When `t` goes out of scope (normally or via an exception), its destructor automatically calls `request_stop()` and `join()`.
- **(2) Injected `std::stop_token`** — if the callable's first parameter is `std::stop_token`, `std::jthread` passes its internal stop token automatically; the worker checks `st.stop_requested()`.
- **(3) Cooperative cancellation** — signals the worker's `std::stop_token` that it should wrap up and exit cleanly.

---

## Explanation

C++11's `std::thread` had two notorious sharp edges:
1. **Forgetting `.join()` crashes the process.** If a joinable `std::thread` leaves scope (because of an early `return` or a thrown exception), its destructor calls `std::terminate()`.
2. **No built-in cancellation.** Stopping a worker meant creating a `std::atomic<bool>`, passing it with `std::ref`, and polling it manually.

C++20's **`std::jthread`** ("joining thread") fixes both at once: it follows RAII by joining in its destructor, and it owns an internal `std::stop_source` whose `std::stop_token` is injected into any worker that asks for it.

---

## Examples

### 1. The old way: manual `.join()` and atomic stop flags

Before C++20, a stoppable worker required wiring up a `std::atomic<bool>` and ensuring `.join()` ran on every exit path.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <functional>
#include <thread>
#include <vector>

void old_worker(std::atomic<bool>& stop_flag,
                std::atomic<bool>& ready,
                std::vector<int>& out) {
    for (int i = 0; i < 3; ++i) {
        out.push_back(i);
    }
    ready.store(true);

    // Spin/wait until the caller signals our manual flag
    while (!stop_flag.load()) {
        std::this_thread::yield();
    }
}

int main() {
    std::vector<int> collected;
    std::atomic<bool> stop_flag{false};
    std::atomic<bool> ready{false};

    std::thread worker(old_worker, std::ref(stop_flag), std::ref(ready), std::ref(collected));

    while (!ready.load()) {
        std::this_thread::yield();
    }

    stop_flag.store(true);
    worker.join(); // Mandatory! Omit this (or throw before it) -> std::terminate()

    fmt::print("old std::thread collected: {}\n", collected);
}
```

</CppRun>

Output:

```text
old std::thread collected: [0, 1, 2]
```

### 2. RAII auto-joining with `std::jthread`

When `worker` leaves the inner `{ ... }` block, its destructor joins automatically — so reading `result` afterward is guaranteed race-free.

<CppRun>

```cpp
#include <fmt/core.h>
#include <thread>

int main() {
    int result = 0;

    {
        std::jthread worker([&result] {
            for (int i = 1; i <= 5; ++i) {
                result += i;
            }
            fmt::print("worker finished computing\n");
        });
        // No manual worker.join() needed — destructor joins at '}'
    }

    fmt::print("after scope exit: result = {}\n", result);
}
```

</CppRun>

Output:

```text
worker finished computing
after scope exit: result = 15
```

### 3. Cooperative cancellation with `std::stop_token`

Declare `std::stop_token` as the first parameter of your worker function and `std::jthread` injects it automatically.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <functional>
#include <stop_token>
#include <thread>
#include <vector>

void modern_worker(std::stop_token st,
                   std::atomic<bool>& ready,
                   std::vector<int>& out) {
    for (int i = 0; i < 3; ++i) {
        out.push_back(i);
    }
    ready.store(true);

    // Poll the built-in stop token instead of a custom atomic<bool>
    while (!st.stop_requested()) {
        std::this_thread::yield();
    }
    fmt::print("worker observed stop request and exited cleanly\n");
}

int main() {
    std::vector<int> collected;
    std::atomic<bool> ready{false};

    {
        // jthread automatically injects its std::stop_token as the 1st argument
        std::jthread worker(modern_worker, std::ref(ready), std::ref(collected));

        while (!ready.load()) {
            std::this_thread::yield();
        }

        worker.request_stop(); // Built-in cooperative cancellation
        // Auto-joins when leaving scope!
    }

    fmt::print("std::jthread collected: {}\n", collected);
}
```

</CppRun>

Output:

```text
worker observed stop request and exited cleanly
std::jthread collected: [0, 1, 2]
```

---

## Notes & gotchas

- **Declare `std::jthread` *last* in a class or scope:** Members and locals are destroyed in reverse declaration order. Declaring `std::jthread` after the data it references guarantees the thread joins *before* those variables are destroyed.
- **Cancellation is cooperative:** `request_stop()` does not forcefully kill the thread — the worker must check `st.stop_requested()` (or wait on `std::condition_variable_any::wait(lock, st, pred)` or register a `std::stop_callback`).
- **Prefer `std::jthread` over `std::thread` in C++20+:** It is a drop-in upgrade with zero extra boilerplate and exception-safe joining by default.

---

## See also

- [Concurrency synchronization primitives](/languages/cpp/modern-cpp/21-concurrency-sync) — `std::latch`, `std::barrier`, and `std::counting_semaphore`
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — the scope-bound cleanup principle behind `std::jthread`
- [`noexcept` and RAII safety](/languages/cpp/basics/exceptions/02-noexcept-and-raii-safety) — keeping resource cleanup exception-safe

## Official reference

- [std::jthread](https://en.cppreference.com/w/cpp/thread/jthread)
- [std::stop_token](https://en.cppreference.com/w/cpp/thread/stop_token)
- [std::stop_source](https://en.cppreference.com/w/cpp/thread/stop_source)
