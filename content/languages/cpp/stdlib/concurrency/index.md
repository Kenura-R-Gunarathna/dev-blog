---
title: "Concurrency support library"
date: 2026-11-24
description: "Overview of the C++ Concurrency support library: threads, jthread, atomics and memory ordering, mutexes, condition variables, futures, C++20 sync primitives, and C++26 safe reclamation."
tags: [cpp, stdlib, concurrency, threads, atomics, mutex]
lang: cpp
topic: stdlib
---

# Concurrency support library <span class="std-badge">since C++11</span>

The C++ concurrency support library gives you portable, zero-overhead building blocks for multi-threaded programming — from OS threads and mutual exclusion to lock-free atomics, async tasks, C++20 coordination primitives, and C++26 safe memory reclamation.

---

## Library map

### 1. Threads `<thread>` <span class="std-badge">since C++11</span> & `<stop_token>` <span class="std-badge">since C++20</span>

Launch OS threads of execution, pass arguments safely, and request cooperative cancellation.

| Type | Standard | Purpose | Read more |
|---|---|---|---|
| `std::thread` | C++11 | Low-level thread handle (must `join()` or `detach()`) | [Threads and `jthread`](./01-threads-and-jthread) |
| `std::jthread` | C++20 | RAII thread that auto-requests stop and joins on destruction | [Threads and `jthread`](./01-threads-and-jthread) |
| `std::stop_token` / `std::stop_source` | C++20 | Cooperative cancellation channel paired with `std::jthread` | [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens) |
| `std::this_thread` | C++11 | Helpers for the current thread (`sleep_for`, `yield`, `get_id`) | [Threads and `jthread`](./01-threads-and-jthread) |

### 2. Mutual exclusion `<mutex>` <span class="std-badge">since C++11</span> & `<shared_mutex>` <span class="std-badge">since C++17</span>

Protect shared state against data races using RAII lock guards so locks are always released even if an exception is thrown.

| Type | Standard | Purpose | Read more |
|---|---|---|---|
| `std::mutex` | C++11 | Basic exclusive, non-recursive lock | [Mutexes & condition variables](./02-mutexes-and-condition-variables) |
| `std::scoped_lock` | C++17 | Deadlock-free RAII lock for one or more mutexes | [Mutexes & condition variables](./02-mutexes-and-condition-variables) |
| `std::unique_lock` | C++11 | Movable, deferred/unlockable RAII lock (required by `condition_variable`) | [Mutexes & condition variables](./02-mutexes-and-condition-variables) |
| `std::shared_mutex` | C++17 | Readers-writer lock (many concurrent readers or one writer) | [Mutexes & condition variables](./02-mutexes-and-condition-variables) |
| `std::call_once` / `std::once_flag` | C++11 | Guarantees a callable runs exactly once across all threads | [Mutexes & condition variables](./02-mutexes-and-condition-variables) |

### 3. Condition variables `<condition_variable>` <span class="std-badge">since C++11</span>

Block one or more threads until another thread modifies shared state and notifies them.

- **`std::condition_variable`** — waits on a `std::unique_lock<std::mutex>` with a predicate to guard against spurious wakeups.
- **`std::condition_variable_any`** — works with any lock type, and in C++20 accepts a `std::stop_token` so waiting threads wake immediately on cancellation.

### 4. Futures and async tasks `<future>` <span class="std-badge">since C++11</span>

Return values — and propagate exceptions — cleanly from a worker thread back to a caller.

| Type / Function | Purpose | Read more |
|---|---|---|
| `std::async` | Run a callable asynchronously (or lazily with `launch::deferred`) | [Futures and `std::async`](./03-futures-and-async) |
| `std::future<T>` / `std::shared_future<T>` | Read-end of a one-shot asynchronous result | [Futures and `std::async`](./03-futures-and-async) |
| `std::promise<T>` | Write-end that explicitly fulfills a `std::future<T>` with a value or exception | [Futures and `std::async`](./03-futures-and-async) |
| `std::packaged_task<R(Args...)>` | Wraps a callable so invoking it stores its result in an associated `std::future` | [Futures and `std::async`](./03-futures-and-async) |

### 5. Atomic operations `<atomic>` <span class="std-badge">since C++11</span>

Data-race-free reads, writes, and read-modify-write operations without OS-level locks.

| Type | Standard | Purpose | Read more |
|---|---|---|---|
| `std::atomic<T>` | C++11 | Atomic wrapper for trivially copyable types (`fetch_add`, `compare_exchange_weak`) | [Atomics & memory order](./04-atomics-and-memory-order) |
| `std::atomic_flag` | C++11 | Minimal boolean flag guaranteed lock-free on every platform | [Atomics & memory order](./04-atomics-and-memory-order) |
| `std::atomic_ref<T>` | C++20 | Apply atomic operations to an existing non-atomic object | [Atomics & memory order](./04-atomics-and-memory-order) |
| `std::memory_order` | C++11 | Controls visibility and reordering (`relaxed`, `acquire`/`release`, `seq_cst`) | [Atomics & memory order](./04-atomics-and-memory-order) |

### 6. Synchronization primitives `<semaphore>`, `<latch>`, `<barrier>` <span class="std-badge">since C++20</span>

Lightweight, atomic-backed coordination primitives that replace common `mutex` + `condition_variable` patterns.

- **`std::counting_semaphore<Max>`** / **`std::binary_semaphore`** (`<semaphore>`) — permit counters for throttling concurrency or signaling between threads.
- **`std::latch`** (`<latch>`) — single-use countdown gate.
- **`std::barrier`** (`<barrier>`) — reusable multi-phase rendezvous with an optional completion callback.

### 7. Safe Reclamation `<rcu>`, `<hazard_pointer>` <span class="std-badge">since C++26</span>

Standardized lock-free memory reclamation so reader threads can traverse shared pointers without locks and without risking use-after-free when writers swap and retire old nodes.

- **`<rcu>`** — Read-Copy-Update (`std::rcu_domain`, `std::rcu_obj_base`, `std::rcu_synchronize`, `std::rcu_retire`).
- **`<hazard_pointer>`** — per-thread pointer protection (`std::hazard_pointer`, `std::make_hazard_pointer`, `std::hazard_pointer_obj_base`).

---

## Posts in this section

1. [Threads and `std::jthread`](./01-threads-and-jthread) — launching `std::thread`, passing arguments safely, avoiding `std::terminate`, and C++20 `std::jthread` + `std::stop_token`
2. [Mutexes and condition variables](./02-mutexes-and-condition-variables) — `std::mutex`, `std::scoped_lock`, `std::unique_lock`, `std::shared_mutex`, and producer-consumer with `std::condition_variable`
3. [Futures and `std::async`](./03-futures-and-async) — `std::async` launch policies, `std::future`, `std::promise`, `std::packaged_task`, and cross-thread exception transport
4. [Atomics and memory ordering](./04-atomics-and-memory-order) — `std::atomic<T>`, `compare_exchange_weak`, `std::atomic_flag`, `std::atomic_ref<T>`, and a practical guide to `std::memory_order`
5. [C++20 sync primitives and C++26 safe reclamation](./05-sync-and-safe-reclamation) — `std::counting_semaphore`, `std::latch`, `std::barrier`, plus C++26 `<rcu>` and `<hazard_pointer>`

---

## Official reference

- [cppreference: Concurrency support library](https://cppreference.com/cpp/thread)
- [cppreference: Atomic operations library](https://cppreference.com/cpp/atomic)
- [cppreference: Memory model](https://cppreference.com/cpp/language/memory_model)
