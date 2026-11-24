---
title: "Thread synchronization: latch, barrier, and semaphore"
date: 2026-11-24
description: "Replacing hand-rolled mutex and condition_variable boilerplate with C++20 std::latch, std::barrier, and std::counting_semaphore."
tags: [cpp, modern-cpp, concurrency, cpp20]
lang: cpp
topic: modern-cpp
---

# Thread synchronization: `latch`, `barrier`, and `semaphore` <span class="std-badge">since C++20</span>

C++20 adds three dedicated thread-coordination primitives — `std::latch` (`<latch>`), `std::barrier` (`<barrier>`), and `std::counting_semaphore` (`<semaphore>`). They replace error-prone `std::mutex` + `std::condition_variable` wait loops with concise, fast, atomic-backed synchronization.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::latch <i>done</i>( <i>expected</i> ); &nbsp;// done.count_down(); done.wait();</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::barrier <i>sync</i>( <i>expected</i>, <i>on_completion</i> ); &nbsp;// sync.arrive_and_wait();</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::counting_semaphore&lt;<i>Max</i>&gt; <i>sem</i>( <i>initial</i> ); &nbsp;// sem.acquire(); sem.release();</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::binary_semaphore <i>sig</i>( 0 ); &nbsp;// alias for counting_semaphore&lt;1&gt;</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`std::latch`** *(1)* — a single-use downward counter. Threads call `count_down()` (or `arrive_and_wait()`), and waiters unblock once the counter hits `0`.
- **`std::barrier`** *(2)* — a reusable, multi-phase synchronization point. Once all `expected` threads call `arrive_and_wait()`, the optional `noexcept` `on_completion` callback runs on one thread before releasing everyone into the next phase.
- **`std::counting_semaphore<Max>`** *(3)* — a non-owning permit counter bounded by compile-time capacity `Max`. `acquire()` decrements (blocking at `0`); `release()` increments and wakes a waiter.
- **`std::binary_semaphore`** *(4)* — a 0-or-1 semaphore ideal for lightweight producer-to-consumer signaling.

---

## Explanation

In C++11 through C++17, the standard library only gave you `std::mutex` and `std::condition_variable`. Waiting for N workers to start, running threads in lockstep across phases, or capping concurrent access to a pool meant hand-rolling a mutex, a counter, and a condition-variable loop — and hoping you didn't miss a spurious wakeup or race condition.

C++20's primitives use lightweight atomic counters paired with OS wait facilities (`futex` on Linux, `ulock` on macOS, `WaitOnAddress` on Windows), avoiding mutex contention on the fast path.

Choosing the right primitive:

| Primitive | Reusable? | Thread ownership? | Best for |
| --- | --- | --- | --- |
| `std::mutex` | Yes | Strict (same thread locks & unlocks) | Protecting shared data from races |
| `std::latch` | No (single-use) | None | Waiting for N workers to finish a one-off step |
| `std::barrier` | Yes (cyclic) | None | Multi-phase lockstep work with a per-phase callback |
| `std::counting_semaphore` | Yes | None | Limiting concurrent access to a resource pool |
| `std::binary_semaphore` | Yes | None | Lightweight producer-to-consumer signaling (0 or 1) |

---

## Examples

### 1. One-shot countdown: manual mutex + CV vs `std::latch`

In C++11, waiting for four workers required a custom `ManualLatch` wrapping a `std::mutex` and `std::condition_variable`. In C++20, `std::latch` does the same job in one line:

<CppRun>

```cpp
#include <atomic>
#include <condition_variable>
#include <iostream>
#include <latch>
#include <mutex>
#include <thread>
#include <vector>

// Old C++11 way: manual mutex + condition_variable + counter
class ManualLatch {
    std::mutex mtx_;
    std::condition_variable cv_;
    int count_;
public:
    explicit ManualLatch(int count) : count_(count) {}

    void count_down() {
        std::unique_lock lock(mtx_);
        if (--count_ <= 0) cv_.notify_all();
    }

    void wait() {
        std::unique_lock lock(mtx_);
        cv_.wait(lock, [this] { return count_ <= 0; });
    }
};

int run_old(int num_workers) {
    ManualLatch latch(num_workers);
    std::atomic<int> sum{0};
    std::vector<std::thread> workers;

    for (int i = 1; i <= num_workers; ++i) {
        workers.emplace_back([i, &latch, &sum] {
            sum.fetch_add(i * 10, std::memory_order_relaxed);
            latch.count_down();
        });
    }

    latch.wait();
    for (auto& t : workers) t.join();
    return sum.load();
}

// C++20 way: std::latch + std::jthread (auto-joins on destruction)
int run_cpp20(int num_workers) {
    std::latch latch(num_workers);
    std::atomic<int> sum{0};
    std::vector<std::jthread> workers;

    for (int i = 1; i <= num_workers; ++i) {
        workers.emplace_back([i, &latch, &sum] {
            sum.fetch_add(i * 10, std::memory_order_relaxed);
            latch.count_down();
        });
    }

    latch.wait();
    return sum.load();
}

int main() {
    std::cout << "Old Mutex+CV sum: " << run_old(4) << "\n";
    std::cout << "C++20 latch sum:  " << run_cpp20(4) << "\n";
}
```

</CppRun>

Output:

```text
Old Mutex+CV sum: 100
C++20 latch sum:  100
```

### 2. Multi-phase lockstep: `std::barrier`

Every participating thread calls `arrive_and_wait()` at the end of each phase. Once all threads arrive, `on_phase_complete` runs on a single thread before releasing everyone into the next phase:

<CppRun>

```cpp
#include <barrier>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

int main() {
    constexpr int num_threads = 4;
    constexpr int num_phases  = 3;

    std::vector<int> phase_totals(num_phases, 0);
    int current_phase = 0;

    // Runs on exactly ONE thread at the end of each phase,
    // before any thread moves on to the next phase.
    auto on_phase_complete = [&]() noexcept {
        std::cout << "Phase " << current_phase
                  << " complete -> total = " << phase_totals[current_phase] << "\n";
        ++current_phase;
    };

    std::barrier sync_point(num_threads, on_phase_complete);
    std::mutex total_mtx;

    {
        std::vector<std::jthread> workers;
        for (int id = 1; id <= num_threads; ++id) {
            workers.emplace_back([&, id] {
                for (int phase = 0; phase < num_phases; ++phase) {
                    {
                        std::lock_guard lock(total_mtx);
                        phase_totals[phase] += id;
                    }
                    sync_point.arrive_and_wait();
                }
            });
        }
    }
}
```

</CppRun>

Output:

```text
Phase 0 complete -> total = 10
Phase 1 complete -> total = 10
Phase 2 complete -> total = 10
```

### 3. Bounding concurrency: `std::counting_semaphore`

Unlike a `std::mutex`, a semaphore has no thread ownership — any thread can call `acquire()` and any thread can call `release()`, making it ideal for capping concurrent access to a resource pool:

<CppRun>

```cpp
#include <atomic>
#include <chrono>
#include <iostream>
#include <semaphore>
#include <thread>
#include <vector>

int main() {
    constexpr int num_tasks      = 8;
    constexpr int max_concurrent = 3;

    // Template arg = compile-time max capacity; constructor arg = initial permits
    std::counting_semaphore<16> sem(max_concurrent);
    std::atomic<int> active{0};
    std::atomic<int> peak{0};

    {
        std::vector<std::jthread> workers;
        for (int i = 0; i < num_tasks; ++i) {
            workers.emplace_back([&] {
                sem.acquire();

                int current = ++active;
                int prev = peak.load();
                while (current > prev && !peak.compare_exchange_weak(prev, current)) {}

                std::this_thread::sleep_for(std::chrono::milliseconds(5));

                --active;
                sem.release();
            });
        }
    }

    std::cout << "Tasks completed:  " << num_tasks << "\n";
    std::cout << "Concurrency cap:  " << max_concurrent << "\n";
    std::cout << "Peak concurrent:  " << peak.load() << "\n";
    std::cout << "Within limit:     " << std::boolalpha << (peak.load() <= max_concurrent) << "\n";
}
```

</CppRun>

Output:

```text
Tasks completed:  8
Concurrency cap:  3
Peak concurrent:  3
Within limit:     true
```

---

## Notes & gotchas

- **`std::latch` cannot be reset:** Once its counter reaches `0`, every subsequent `wait()` returns immediately. Use `std::barrier` when threads must synchronize across multiple rounds.
- **Exiting a `std::barrier` early:** If a worker finishes before the final phase, call `sync_point.arrive_and_drop()` instead of simply returning — otherwise the remaining threads will deadlock waiting for the missing participant.
- **`std::barrier` completion callbacks must be `noexcept`:** The completion function passed to `std::barrier` cannot throw exceptions.
- **Non-copyable and non-movable:** None of `std::latch`, `std::barrier`, or `std::counting_semaphore` can be copied or moved — pass them by reference (`&`) to worker threads.

---

## See also

- [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens) — auto-joining threads and cooperative cancellation in C++20
- [Database engine ownership pattern](/languages/cpp/modern-cpp/16-db-engine-ownership) — combining `std::lock_guard` with RAII ownership
- [Smart pointers and RAII](/languages/cpp/modern-cpp/12-smart-pointers-and-raii) — scope-based resource cleanup

## Official reference

- [cppreference: Standard library header `<latch>`](https://en.cppreference.com/w/cpp/header/latch)
- [cppreference: Standard library header `<barrier>`](https://en.cppreference.com/w/cpp/header/barrier)
- [cppreference: Standard library header `<semaphore>`](https://en.cppreference.com/w/cpp/header/semaphore)
- [cppreference: `std::latch`](https://en.cppreference.com/w/cpp/thread/latch)
- [cppreference: `std::barrier`](https://en.cppreference.com/w/cpp/thread/barrier)
- [cppreference: `std::counting_semaphore`](https://en.cppreference.com/w/cpp/thread/counting_semaphore)
