---
title: "Atomics and memory ordering"
date: 2026-11-24
description: "Lock-free programming with std::atomic<T>, compare_exchange_weak, std::atomic_flag, C++20 std::atomic_ref<T>, and a practical guide to std::memory_order."
tags: [cpp, stdlib, concurrency, atomics, memory-order]
lang: cpp
topic: stdlib
---

# Atomics and memory ordering <span class="std-badge">since C++11</span>

The `<atomic>` header provides indivisible, data-race-free operations on single values — letting you build lock-free counters, flags, and synchronization protocols without the overhead of a `std::mutex`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::atomic&lt;<i>T</i>&gt; <i>x</i>{ <i>init</i> }; &nbsp;// load(), store(), fetch_add(), compare_exchange_weak()</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::atomic_flag <i>flag</i> = ATOMIC_FLAG_INIT; &nbsp;// test_and_set(), clear(), test() (C++20)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::atomic_ref&lt;<i>T</i>&gt; <i>ref</i>( <i>non_atomic_obj</i> );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>x</i>.store( <i>val</i>, std::memory_order::release ); &nbsp;auto <i>v</i> = <i>x</i>.load( std::memory_order::acquire );</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::atomic<T>`** *(1)* — makes reads, writes, and read-modify-write operations on any trivially copyable `T` atomic. Check `std::atomic<T>::is_always_lock_free` <span class="std-badge">since C++17</span> to verify it doesn't fall back to an internal lock.
- **`std::atomic_flag`** *(2)* — the simplest atomic boolean. Unlike `std::atomic<bool>`, it is **guaranteed lock-free** on every C++ implementation. (Since C++20, default initialization `std::atomic_flag flag{};` initializes it to clear.)
- **`std::atomic_ref<T>`** *(3)* — applies atomic operations to an *existing* non-atomic object (such as elements in a `std::vector<int>`) during a parallel phase without permanently paying atomic overhead afterward.
- **`std::memory_order`** *(4)* — optional parameter on every atomic operation controlling how surrounding non-atomic memory reads and writes may be reordered by the compiler and CPU.

---

## Explanation

### Compare-and-swap (`compare_exchange_weak` vs `compare_exchange_strong`)

A CAS loop lets you perform arbitrary lock-free updates (like atomic max, multiply, or lock-free stack push):
1. Read the `expected` value.
2. Compute the `desired` new value.
3. Call `x.compare_exchange_weak(expected, desired)`. If `x == expected`, it atomically writes `desired` and returns `true`. Otherwise it updates `expected` to the current value of `x` and returns `false` so your `while` loop retries.

Use **`compare_exchange_weak`** inside loops (it can fail spuriously on LL/SC architectures like ARM, which avoids an extra inner loop in hardware). Use **`compare_exchange_strong`** only for a single, non-looping check.

### A human-friendly guide to `std::memory_order`

Compilers and CPUs constantly reorder independent loads and stores for speed. Single-threaded code never notices, but another thread observing those variables can see writes arrive "out of order." `std::memory_order` tells the compiler and CPU which reorderings are forbidden:

| Memory order | Mental model | What it guarantees | Typical use case |
|---|---|---|---|
| `relaxed` | "Just make *this* variable atomic" | Atomicity and modification order of this variable only — **no** ordering guarantees for other variables | Statistics counters, reference count increments |
| `release` (on store) / `acquire` (on load) | "Publish / subscribe handoff" | Every write **before** a `release` store is guaranteed visible **after** another thread reads that value with an `acquire` load | Producer writing a payload, then setting `ready.store(true, release)` |
| `acq_rel` | Both `acquire` and `release` | Read-modify-write acts as both an `acquire` load and a `release` store | Reference count decrements, spinlocks, CAS loops |
| `seq_cst` *(default)* | "One global timeline" | Everything `acq_rel` gives, **plus** all threads agree on a single total order of all `seq_cst` operations | Default choice — always start here unless profiling proves you need weaker ordering |

> **Rule of thumb:** Always start with the default (`seq_cst`). Drop to `acquire`/`release` for producer-consumer handoffs, and `relaxed` only for standalone counters where no other data depends on the value.

---

## Examples

### 1. Lock-free counter and `compare_exchange_weak` (atomic maximum)

Standard `fetch_add` handles addition, while `compare_exchange_weak` lets you build custom atomic operations like `atomic_max`.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <thread>
#include <vector>

void atomic_max(std::atomic<int>& target, int candidate) {
    int current = target.load(std::memory_order::relaxed);
    while (current < candidate &&
           !target.compare_exchange_weak(current, candidate,
                                         std::memory_order::relaxed)) {
        // current is automatically refreshed with the latest value on failure
    }
}

int main() {
    std::atomic<int> counter{0};
    std::atomic<int> peak{0};

    {
        std::vector<std::jthread> workers;
        for (int t = 1; t <= 4; ++t) {
            workers.emplace_back([&, t] {
                for (int i = 0; i < 1000; ++i) {
                    counter.fetch_add(1, std::memory_order::relaxed);
                }
                atomic_max(peak, t * 25);
            });
        }
    }

    fmt::print("counter = {}, peak = {}\n", counter.load(), peak.load());
}
```

</CppRun>

Output:

```text
counter = 4000, peak = 100
```

### 2. Acquire-release handoff between threads

The producer writes ordinary non-atomic data (`payload`), then publishes it with a `release` store. The consumer loops on an `acquire` load and is guaranteed to see the finished `payload`.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <string>
#include <thread>

int main() {
    std::string payload;
    std::atomic<bool> ready{false};

    std::jthread producer([&] {
        payload = "computed-result-99";
        // All writes above happen-before any acquire load that reads true
        ready.store(true, std::memory_order::release);
    });

    std::jthread consumer([&] {
        while (!ready.load(std::memory_order::acquire)) {
            std::this_thread::yield();
        }
        fmt::print("Consumer received: {}\n", payload);
    });
}
```

</CppRun>

Output:

```text
Consumer received: computed-result-99
```

### 3. C++20 `std::atomic_ref<T>` on plain data and `std::atomic_flag`

`std::atomic_ref` lets multiple threads safely update a plain `int` during a parallel phase, while `std::atomic_flag` guarantees a lock-free one-time latch.

<CppRun>

```cpp
#include <atomic>
#include <fmt/core.h>
#include <thread>
#include <vector>

int main() {
    int plain_sum = 0;                 // regular non-atomic int
    std::atomic_flag announced{};      // guaranteed lock-free

    {
        std::vector<std::jthread> workers;
        for (int i = 1; i <= 4; ++i) {
            workers.emplace_back([&, i] {
                std::atomic_ref<int> atomic_sum(plain_sum);
                atomic_sum.fetch_add(i * 10, std::memory_order::relaxed);

                if (!announced.test_and_set(std::memory_order::acq_rel)) {
                    // Only the very first thread enters this branch
                }
            });
        }
    } // all atomic_ref instances are gone; plain_sum is safe to read normally

    fmt::print("plain_sum = {}, announced = {}\n",
               plain_sum, announced.test() ? "true" : "false");
}
```

</CppRun>

Output:

```text
plain_sum = 100, announced = true
```

---

## Notes & gotchas

- **Don't mix non-atomic and `std::atomic_ref` accesses:** While any `std::atomic_ref<T>` refers to an object, **every** access to that object from any thread must go through `std::atomic_ref<T>`, or you have a data race.
- **Avoid false sharing:** Two unrelated `std::atomic<int>` variables sitting side-by-side in the same 64-byte CPU cache line will bounce between cores and tank performance. Separate hot atomics with `alignas(std::hardware_destructive_interference_size)` (or `alignas(64)`).
- **Large structs in `std::atomic<T>` use a hidden mutex:** If `sizeof(T)` exceeds what the CPU can update atomically (typically 8 or 16 bytes), `std::atomic<T>` still compiles, but silently locks an internal mutex pool. Verify with `static_assert(std::atomic<T>::is_always_lock_free)`.
- **C++20 `wait()` / `notify_one()` on atomics:** Since C++20, `std::atomic<T>` and `std::atomic_flag` have built-in `.wait(old_val)` and `.notify_one()` / `.notify_all()` methods, so you don't have to busy-spin in a `while` loop.

---

## See also

- [Mutexes and condition variables](/languages/cpp/stdlib/concurrency/02-mutexes-and-condition-variables) — when protecting multi-variable invariants is simpler and safer than atomics
- [C++20 sync primitives and C++26 safe reclamation](/languages/cpp/stdlib/concurrency/05-sync-and-safe-reclamation) — lock-free memory reclamation with `<rcu>` and `<hazard_pointer>`
- [Alignment and padding](/languages/cpp/basics/memory/04-alignment-and-padding) — cache lines and `alignas`

## Official reference

- [cppreference: `std::atomic`](https://cppreference.com/cpp/atomic/atomic)
- [cppreference: `std::atomic_flag`](https://cppreference.com/cpp/atomic/atomic_flag)
- [cppreference: `std::atomic_ref`](https://cppreference.com/cpp/atomic/atomic_ref)
- [cppreference: `std::memory_order`](https://cppreference.com/cpp/atomic/memory_order)
