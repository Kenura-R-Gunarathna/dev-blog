---
title: "C++20 sync primitives and C++26 safe reclamation"
date: 2026-11-24
description: "Coordinating threads with C++20 std::counting_semaphore, std::latch, and std::barrier, plus C++26 lock-free Safe Reclamation with <rcu> and <hazard_pointer>."
tags: [cpp, stdlib, concurrency, cpp20, cpp26, rcu, hazard-pointer]
lang: cpp
topic: stdlib
---

# C++20 sync primitives and C++26 safe reclamation <span class="std-badge">since C++20</span>

Modern C++ continues to replace hand-rolled concurrency patterns with fast, standard primitives: C++20 added **`<semaphore>`**, **`<latch>`**, and **`<barrier>`** for thread coordination, and C++26 adds **`<rcu>`** and **`<hazard_pointer>`** to solve the hardest problem in lock-free programming — safely freeing memory while readers may still be looking at it.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::counting_semaphore&lt;<i>Max</i>&gt; <i>sem</i>( <i>initial</i> ); &nbsp;// sem.acquire(); sem.release();</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::latch <i>gate</i>( <i>count</i> ); &nbsp;// gate.count_down(); gate.wait();</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::barrier <i>phase</i>( <i>count</i>, <i>on_complete</i> ); &nbsp;// phase.arrive_and_wait();</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::scoped_lock <i>guard</i>( std::rcu_default_domain() ); &nbsp;// std::rcu_retire(ptr);</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++26</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>hp</i> = std::make_hazard_pointer(); auto* <i>p</i> = <i>hp</i>.protect( <i>atomic_ptr</i> );</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++26</span></span>
  </div>
</div>

- **`std::counting_semaphore<Max>`** *(1)* — permit counter that limits how many threads can enter a resource at once (and `std::binary_semaphore` is an alias for `counting_semaphore<1>`).
- **`std::latch`** *(2)* — single-use countdown gate; once the counter reaches `0`, all waiting threads proceed.
- **`std::barrier`** *(3)* — reusable multi-phase gate; when all participants arrive, an optional `noexcept` completion function runs once before the next phase begins.
- **`<rcu>` (Read-Copy-Update)** *(4)* — readers enter a lightweight read-side critical section (`std::rcu_default_domain()`); writers swap pointers and call `std::rcu_retire(old_ptr)` so deletion waits until every in-flight reader has exited.
- **`<hazard_pointer>`** *(5)* — readers publish the exact pointer they are dereferencing via `hp.protect(atomic_ptr)`; writers retire old nodes with `old_ptr->retire()`, deferring `delete` while any thread's hazard pointer still points to it.

---

## Explanation

### C++20 coordination primitives

| Primitive | Reusable? | Best for |
|---|---|---|
| `std::counting_semaphore` | Yes | Throttling concurrent workers (e.g. max $N$ DB connections) or signaling |
| `std::latch` | No (one-shot) | Waiting for $N$ workers to finish initialization or a single batch of work |
| `std::barrier` | Yes (multi-phase) | Iterative simulations, map-reduce stages, frame-by-frame pipelines |

For a full walkthrough of all three C++20 primitives with extra patterns, see [Thread synchronization: latch, barrier, and semaphore](/languages/cpp/modern-cpp/21-concurrency-sync).

### C++26 Safe Reclamation (`<rcu>` and `<hazard_pointer>`) <span class="std-badge">since C++26</span>

Suppose a lock-free config pointer `std::atomic<Config*> current` is read millions of times per second and updated once a minute:
1. Reader loads `Config* p = current.load(acquire)` and starts reading `p->timeout`.
2. Writer allocates a new `Config`, swaps `current.store(new_cfg, release)`, and immediately calls `delete old_cfg`.
3. **Boom — use-after-free!** The reader was still dereferencing `old_cfg`.

C++26 standardizes two classic lock-free reclamation techniques to solve this cleanly:

- **RCU (`<rcu>`)** — Readers simply lock `std::rcu_default_domain()` (virtually zero-cost, no atomic RMW on the fast path). Writers publish the new pointer and call `old_cfg->retire()` (or `std::rcu_retire(old_cfg)`). RCU defers destruction until a *grace period* passes in which all pre-existing readers have left their read-side critical sections. Best for **read-mostly** data where readers never block.
- **Hazard Pointers (`<hazard_pointer>`)** — Each reader acquires a `std::hazard_pointer` and calls `hp.protect(current)` to announce *"I am actively using this specific pointer."* Writers call `old_cfg->retire()`, and the library only deletes `old_cfg` once no hazard pointer protects it. Bounds memory reclamation tightly even if one reader stalls.

---

## Examples

### 1. Throttling concurrency with `std::counting_semaphore` and `std::latch`

Limit active workers to 2 at a time while the main thread waits on a `std::latch` for all 4 jobs to complete.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <latch>
#include <semaphore>
#include <thread>
#include <vector>

int main() {
    constexpr int total_jobs = 4;
    std::counting_semaphore<2> permits(2);  // at most 2 concurrent workers
    std::latch all_done(total_jobs);
    std::atomic<int> completed{0};

    std::vector<std::jthread> pool;
    for (int i = 0; i < total_jobs; ++i) {
        pool.emplace_back([&] {
            permits.acquire();              // take a permit
            completed.fetch_add(1, std::memory_order::relaxed);
            permits.release();              // return the permit
            all_done.count_down();          // signal job finished
        });
    }

    all_done.wait();
    fmt::print("All {} jobs completed with max concurrency 2\n", completed.load());
}
```

</CppRun>

Output:

```text
All 4 jobs completed with max concurrency 2
```

### 2. Multi-phase pipeline with `std::barrier`

Workers synchronize across two phases, with the completion callback running once between phases.

<CppRun>

```cpp
#include <barrier>
#include <fmt/core.h>
#include <thread>
#include <vector>

int main() {
    int phase_num = 0;
    auto on_phase_done = [&phase_num]() noexcept {
        ++phase_num;
    };

    std::barrier sync(3, on_phase_done);
    std::vector<int> values{1, 2, 3};

    {
        std::vector<std::jthread> workers;
        for (size_t i = 0; i < 3; ++i) {
            workers.emplace_back([&, i] {
                values[i] *= 10;          // Phase 1
                sync.arrive_and_wait();
                values[i] += phase_num;   // Phase 2 sees phase_num == 1
                sync.arrive_and_wait();
            });
        }
    }

    fmt::print("Final values: {}, {}, {} (phases: {})\n",
               values[0], values[1], values[2], phase_num);
}
```

</CppRun>

Output:

```text
Final values: 11, 21, 31 (phases: 2)
```

### 3. Lock-free reads with C++26 `<rcu>` <span class="std-badge">since C++26</span>

> Preview example — requires a C++26 standard library with `<rcu>` support.

```cpp
#include <atomic>
#include <mutex>
#include <rcu>

struct Config : std::rcu_obj_base<Config> {
    int max_connections;
};

std::atomic<Config*> g_config{new Config{.max_connections = 64}};

// Lock-free reader: no mutex contention, safe against concurrent updates
int read_limit() {
    std::scoped_lock rcu_read_guard(std::rcu_default_domain());
    Config* cfg = g_config.load(std::memory_order::acquire);
    return cfg->max_connections;
}

// Writer: swaps in a new Config and retires the old one safely
void update_limit(int new_limit) {
    Config* next = new Config{.max_connections = new_limit};
    Config* prev = g_config.exchange(next, std::memory_order::acq_rel);
    prev->retire();  // deleted automatically once all active readers exit
}
```

### 4. Per-pointer protection with C++26 `<hazard_pointer>` <span class="std-badge">since C++26</span>

> Preview example — requires a C++26 standard library with `<hazard_pointer>` support.

```cpp
#include <atomic>
#include <hazard_pointer>

struct Config : std::hazard_pointer_obj_base<Config> {
    int max_connections;
};

std::atomic<Config*> g_config{new Config{.max_connections = 64}};

// Reader: protects the exact pointer it loads before dereferencing
int read_limit() {
    std::hazard_pointer hp = std::make_hazard_pointer();
    Config* cfg = hp.protect(g_config);
    return cfg->max_connections;  // safe until hp is reset or destroyed
}

// Writer: retires the replaced object; reclamation waits for any matching hp
void update_limit(int new_limit) {
    Config* next = new Config{.max_connections = new_limit};
    Config* prev = g_config.exchange(next, std::memory_order::acq_rel);
    prev->retire();
}
```

---

## Notes & gotchas

- **`std::barrier`'s completion function must be `noexcept`:** Calling a throwing completion callback would leave waiting threads stranded, so the standard requires it to be `noexcept`.
- **Semaphores don't have thread ownership:** Unlike a `std::mutex` (which must be unlocked by the same thread that locked it), one thread can call `sem.acquire()` and a completely different thread can call `sem.release()`.
- **Don't block inside an RCU read-side critical section:** Holding `std::scoped_lock(std::rcu_default_domain())` while sleeping or doing slow I/O delays the grace period and prevents retired objects from being freed.
- **RCU vs. Hazard Pointers:** Choose `<rcu>` when readers are short and read-heavy (minimal reader overhead). Choose `<hazard_pointer>` when you need bounded memory usage even if a reader gets preempted for a long time.

---

## See also

- [Thread synchronization: latch, barrier, and semaphore](/languages/cpp/modern-cpp/21-concurrency-sync) — deeper dive into C++20 synchronization patterns
- [Atomics and memory ordering](/languages/cpp/stdlib/concurrency/04-atomics-and-memory-order) — the atomic operations powering lock-free reads and writes
- [Mutexes and condition variables](/languages/cpp/stdlib/concurrency/02-mutexes-and-condition-variables) — classic blocking synchronization

## Official reference

- [cppreference: `std::counting_semaphore`](https://cppreference.com/cpp/thread/counting_semaphore)
- [cppreference: `std::latch`](https://cppreference.com/cpp/thread/latch)
- [cppreference: `std::barrier`](https://cppreference.com/cpp/thread/barrier)
- [cppreference: Concurrency support library — Safe reclamation (C++26)](https://cppreference.com/cpp/thread#Safe_reclamation)
