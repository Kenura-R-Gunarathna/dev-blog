---
title: "Futures and std::async"
date: 2026-11-24
description: "Returning values and propagating exceptions across threads using std::async, std::future, std::promise, and std::packaged_task."
tags: [cpp, stdlib, concurrency, future, async]
lang: cpp
topic: stdlib
---

# Futures and `std::async` <span class="std-badge">since C++11</span>

Unlike `std::thread` — which discards return values and terminates the process on uncaught exceptions — `<future>` gives you a one-shot channel that carries **either a return value or an exception** from a background task back to the caller.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>fut</i> = std::async( std::launch::async, <i>callable</i>, <i>args...</i> );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>fut</i> = std::async( std::launch::deferred, <i>callable</i>, <i>args...</i> );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::promise&lt;<i>T</i>&gt; <i>p</i>; auto <i>fut</i> = <i>p</i>.get_future(); &nbsp;// p.set_value(v) or p.set_exception(e)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::packaged_task&lt;<i>R</i>(<i>Args...</i>)&gt; <i>task</i>( <i>callable</i> ); auto <i>fut</i> = <i>task</i>.get_future();</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::launch::async`** *(1)* — forces `std::async` to run `callable` on a new thread immediately.
- **`std::launch::deferred`** *(2)* — lazy evaluation: runs `callable` synchronously on the caller's thread only when `fut.get()` or `fut.wait()` is called.
- **`std::promise<T>`** *(3)* — the manual write-end of a shared state. You hand the `promise` to a worker thread and keep its `std::future<T>` to read the result later.
- **`std::packaged_task<R(Args...)>`** *(4)* — wraps any callable so that invoking `task(args...)` automatically stores its return value (or thrown exception) into its associated `std::future<R>`.

---

## Explanation

### The shared state model

Every future/provider pair (`async`, `promise`, `packaged_task`) shares an internal heap-allocated **shared state** holding:
1. A readiness flag + condition variable so `fut.get()` / `fut.wait()` can block until the result is ready.
2. Either the result value of type `T` **or** a `std::exception_ptr`.

When `fut.get()` is called:
- If the provider produced a value, `get()` moves and returns it (a `std::future` is single-use; call `.share()` to get a copyable `std::shared_future` if multiple threads need the result).
- If the provider threw an exception, **`fut.get()` rethrows that exact exception on the calling thread**. You handle cross-thread failures with ordinary `try` / `catch`.

### `std::launch::async` vs `std::launch::deferred`

If you call `std::async(fn)` **without** a launch policy, the default is `std::launch::async | std::launch::deferred`, which lets the runtime choose. That ambiguity can surprise you:
- With `deferred`, the task might never run if you forget to call `.get()`, and `wait_for(0s)` returns `std::future_status::deferred` forever.
- Be explicit: pass **`std::launch::async`** when you actually want parallel execution.

---

## Examples

### 1. Parallel work with `std::async` (`launch::async` vs `launch::deferred`)

Compare eager parallel execution against lazy deferred execution.

<CppRun>

```cpp
#include <fmt/core.h>
#include <future>
#include <numeric>
#include <vector>

int sum_slice(const std::vector<int>& v, size_t begin, size_t end) {
    return std::accumulate(v.begin() + begin, v.begin() + end, 0);
}

int main() {
    std::vector<int> data{1, 2, 3, 4, 5, 6, 7, 8};

    // Runs concurrently on a separate thread
    auto f1 = std::async(std::launch::async, sum_slice, std::cref(data), 0, 4);

    // Deferred: runs lazily on this thread when f2.get() is called
    auto f2 = std::async(std::launch::deferred, sum_slice, std::cref(data), 4, 8);

    int total = f1.get() + f2.get();
    fmt::print("Total sum = {}\n", total);
}
```

</CppRun>

Output:

```text
Total sum = 36
```

### 2. Automatic exception transport across threads

If the background task throws, `std::async` captures the exception and rethrows it when `fut.get()` is called on the main thread.

<CppRun>

```cpp
#include <fmt/core.h>
#include <future>
#include <stdexcept>

int divide_async(int a, int b) {
    if (b == 0) {
        throw std::invalid_argument("division by zero");
    }
    return a / b;
}

int main() {
    auto fut = std::async(std::launch::async, divide_async, 10, 0);

    try {
        int result = fut.get();
        fmt::print("Result: {}\n", result);
    } catch (const std::invalid_argument& e) {
        fmt::print("Caught from worker thread: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
Caught from worker thread: division by zero
```

### 3. Manual fulfillment with `std::promise` and task queues with `std::packaged_task`

Use `std::promise` when a worker computes a value partway through a longer job, and `std::packaged_task` when building your own thread pool or job queue.

<CppRun>

```cpp
#include <fmt/core.h>
#include <future>
#include <string>
#include <thread>

int main() {
    // 1. std::promise: explicit value delivery
    std::promise<std::string> prom;
    std::future<std::string> f_msg = prom.get_future();

    std::jthread t1([p = std::move(prom)]() mutable {
        p.set_value("hello from promise");
    });

    // 2. std::packaged_task: wrap a callable and run it anywhere
    std::packaged_task<int(int, int)> task([](int x, int y) { return x * y; });
    std::future<int> f_prod = task.get_future();

    std::jthread t2(std::move(task), 6, 7);

    fmt::print("promise: {}\n", f_msg.get());
    fmt::print("packaged_task: {}\n", f_prod.get());
}
```

</CppRun>

Output:

```text
promise: hello from promise
packaged_task: 42
```

---

## Notes & gotchas

- **Temporary futures from `std::async` block immediately!** A `std::future` returned by `std::async(std::launch::async, ...)` has a special destructor that blocks until the async task finishes. Writing `std::async(std::launch::async, work);` without storing the returned future in a variable makes it run **synchronously** — the temporary future is destroyed at the semicolon!
- **Calling `fut.get()` twice is undefined behavior (throws `std::future_error`):** `std::future::get()` consumes the value. If multiple consumers need the same result, call `auto sf = fut.share();` to obtain a `std::shared_future<T>`.
- **Broken promise:** If a `std::promise` is destroyed without calling `set_value()` or `set_exception()`, `fut.get()` throws `std::future_error` (`std::future_errc::broken_promise`) instead of hanging forever.
- **No built-in thread pool guarantee:** Standard `std::async` may spawn a fresh OS thread per call on some platforms (notably libstdc++ on Linux). For high-throughput workloads, use a dedicated thread pool built on `std::packaged_task` or a task library.

---

## See also

- [Threads and `std::jthread`](/languages/cpp/stdlib/concurrency/01-threads-and-jthread) — lower-level thread management and cancellation
- [try, catch, and throw](/languages/cpp/basics/exceptions/01-try-catch-and-throw) — how C++ exception handling works
- [Move semantics](/languages/cpp/modern-cpp/17-move-semantics) — why `std::promise` and `std::packaged_task` must be moved into threads

## Official reference

- [cppreference: `std::async`](https://cppreference.com/cpp/thread/async)
- [cppreference: `std::future`](https://cppreference.com/cpp/thread/future)
- [cppreference: `std::promise`](https://cppreference.com/cpp/thread/promise)
- [cppreference: `std::packaged_task`](https://cppreference.com/cpp/thread/packaged_task)
