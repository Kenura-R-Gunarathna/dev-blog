---
title: "Threads and std::jthread"
date: 2026-11-24
description: "Launching OS threads with std::thread, passing arguments by value and reference, avoiding std::terminate, and upgrading to C++20 std::jthread with std::stop_token."
tags: [cpp, stdlib, concurrency, threads, jthread]
lang: cpp
topic: stdlib
---

# Threads and `std::jthread` <span class="std-badge">since C++11</span>

The `<thread>` header provides portable handles to operating-system threads. C++11 introduced `std::thread`; C++20 added `std::jthread`, an RAII upgrade that automatically joins on destruction and supports built-in cooperative cancellation via `std::stop_token`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::thread <i>t</i>( <i>callable</i>, <i>args...</i> ); &nbsp;// must call t.join() or t.detach()</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::jthread <i>jt</i>( <i>callable</i>, <i>args...</i> ); &nbsp;// auto-stops and auto-joins</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::jthread <i>jt</i>( [](std::stop_token <i>st</i>, <i>args...</i>) { ... }, <i>args...</i> );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>unsigned int <i>n</i> = std::thread::hardware_concurrency();</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::thread`** *(1)* — starts a new OS thread immediately. It is move-only and **not** RAII-safe: if `t.joinable()` is still `true` when `t` is destroyed, C++ calls `std::terminate()`.
- **`std::jthread`** *(2)* — drop-in RAII replacement for `std::thread`. Its destructor calls `request_stop()` followed by `join()` if the thread is still joinable.
- **`std::stop_token`** *(3)* — if the callable accepts a `std::stop_token` as its first parameter, `std::jthread` automatically injects one linked to its internal `std::stop_source`.
- **`hardware_concurrency()`** *(4)* — returns a hint for the number of concurrent hardware threads (cores/hyperthreads), or `0` if unknown.

---

## Explanation

### Launching and passing arguments

When you construct a `std::thread` or `std::jthread`, all arguments are **copied or moved** into internal thread storage before the new thread starts. This prevents dangling references to stack variables that might vanish before the thread runs — even if the thread function's parameter is a reference `T&`.

To genuinely pass a reference to an existing variable, wrap it in `std::ref(x)` (or `std::cref(x)` for `const T&`), and make sure `x` outlives the thread.

### Why forgetting `join()` calls `std::terminate()`

A `std::thread` object represents ownership of a running OS thread. When it leaves scope while still `joinable()`, the language cannot safely guess what you wanted:
- Implicitly detaching would leave the thread touching destroyed stack variables (undefined behavior).
- Implicitly joining could unexpectedly stall a destructor if the worker doesn't know it should stop.

So C++11 chose the loud failure mode: `~thread()` calls `std::terminate()` and aborts the process. An early `return` or thrown exception before `t.join()` is all it takes to trigger it.

### How `std::jthread` solves both problems

C++20's `std::jthread` pairs automatic joining with **cooperative cancellation**:
1. Its destructor calls `request_stop()` so the worker knows it should exit.
2. Then it calls `join()`, waiting cleanly for the worker to finish.

For a deeper dive into `std::stop_source`, `std::stop_callback`, and cancellation patterns, see [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens).

---

## Examples

### 1. Launching `std::thread` and passing arguments with `std::ref`

Arguments are copied by default; use `std::ref` when the worker needs to write back into a caller-owned variable.

<CppRun>

```cpp
#include <fmt/core.h>
#include <functional>
#include <numeric>
#include <thread>
#include <vector>

void sum_range(const std::vector<int>& data, int& out_sum) {
    out_sum = std::accumulate(data.begin(), data.end(), 0);
}

int main() {
    std::vector<int> values{10, 20, 30, 40};
    int total = 0;

    // std::cref and std::ref avoid copying the vector and allow writing to total
    std::thread worker(sum_range, std::cref(values), std::ref(total));

    // Must join before reading total or letting worker leave scope
    worker.join();

    fmt::print("Sum computed on worker thread: {}\n", total);
}
```

</CppRun>

Output:

```text
Sum computed on worker thread: 100
```

### 2. Why `std::jthread` beats `std::thread` on early returns and exceptions

Even when an exception unwinds the stack, `std::jthread` joins cleanly instead of terminating the program.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>
#include <thread>

void run_work(int& result) {
    try {
        std::jthread worker([&result] {
            result = 42;
        });

        throw std::runtime_error("something went wrong on main thread");
        // With std::thread, skipping join() here would call std::terminate()!
        // std::jthread automatically joins during stack unwinding.
    } catch (const std::exception& e) {
        fmt::print("Caught safely: {}\n", e.what());
    }
}

int main() {
    int result = 0;
    run_work(result);
    fmt::print("Worker finished cleanly, result = {}\n", result);
}
```

</CppRun>

Output:

```text
Caught safely: something went wrong on main thread
Worker finished cleanly, result = 42
```

### 3. Cooperative cancellation with `std::jthread` and `std::stop_token`

Pass `std::stop_token` as the first parameter to let the main thread signal a clean shutdown.

<CppRun>

```cpp
#include <chrono>
#include <fmt/core.h>
#include <thread>

using namespace std::chrono_literals;

int main() {
    int ticks = 0;

    {
        std::jthread poller([&ticks](std::stop_token st) {
            while (!st.stop_requested()) {
                ++ticks;
                std::this_thread::sleep_for(5ms);
            }
        });

        std::this_thread::sleep_for(25ms);
        // Leaving this scope calls poller.request_stop() and poller.join()
    }

    fmt::print("Poller stopped cleanly after {}+ ticks\n", ticks > 0 ? 1 : 0);
}
```

</CppRun>

Output:

```text
Poller stopped cleanly after 1+ ticks
```

---

## Notes & gotchas

- **Prefer `std::jthread` in C++20 and newer:** There is almost never a reason to reach for raw `std::thread` when `std::jthread` is available.
- **Avoid `detach()` unless you control shutdown:** Detached threads keep running in the background after the handle is gone, which makes it dangerously easy to access destroyed globals or local state at program exit.
- **Threads are move-only:** You cannot copy a `std::thread` or `std::jthread`, but you can store them in a `std::vector<std::jthread>` using `emplace_back` or `std::move`.
- **Return values are ignored:** `std::thread` discards anything returned by your callable. If you want a return value (or exception propagation), use [`std::future` and `std::async`](/languages/cpp/stdlib/concurrency/03-futures-and-async).

---

## See also

- [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens) — full guide to `stop_source`, `stop_token`, and `stop_callback`
- [Mutexes and condition variables](/languages/cpp/stdlib/concurrency/02-mutexes-and-condition-variables) — sharing mutable state safely across threads
- [Futures and `std::async`](/languages/cpp/stdlib/concurrency/03-futures-and-async) — returning values and exceptions from background work
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — why RAII wrappers prevent leaks and crashes

## Official reference

- [cppreference: `std::thread`](https://cppreference.com/cpp/thread/thread)
- [cppreference: `std::jthread`](https://cppreference.com/cpp/thread/jthread)
- [cppreference: `std::stop_token`](https://cppreference.com/cpp/thread/stop_token)
- [cppreference: `std::this_thread`](https://cppreference.com/cpp/thread#Functions_managing_the_current_thread)
