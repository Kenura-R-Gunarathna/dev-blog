---
title: "Mutexes and condition variables"
date: 2026-11-24
description: "Protecting shared data with std::mutex, std::scoped_lock, std::unique_lock, and std::shared_mutex, plus producer-consumer coordination with std::condition_variable."
tags: [cpp, stdlib, concurrency, mutex, condition_variable]
lang: cpp
topic: stdlib
---

# Mutexes and condition variables <span class="std-badge">since C++11</span>

When multiple threads read and write the same data without synchronization, the result is a **data race** — undefined behavior in C++. Mutexes (`<mutex>`, `<shared_mutex>`) serialize access to shared state, and condition variables (`<condition_variable>`) let threads sleep efficiently until that state changes.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::scoped_lock <i>lock</i>( <i>mtx1</i>, <i>mtx2...</i> );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::unique_lock&lt;std::mutex&gt; <i>lock</i>( <i>mtx</i> );</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::shared_lock&lt;std::shared_mutex&gt; <i>rlock</i>( <i>smtx</i> );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code><i>cv</i>.wait( <i>unique_lock</i>, <i>predicate</i> ); &nbsp;// woken by cv.notify_one() / cv.notify_all()</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::scoped_lock`** *(1)* — default RAII lock guard. Locks one or more mutexes simultaneously using a deadlock-avoidance algorithm, and unlocks them all when `lock` leaves scope.
- **`std::unique_lock`** *(2)* — flexible, movable RAII lock that supports manual `.unlock()`, deferred locking, and is required by `std::condition_variable::wait()`.
- **`std::shared_lock`** *(3)* — acquires a `std::shared_mutex` in **shared (reader)** mode so many readers can run concurrently while writers use `std::unique_lock` / `std::scoped_lock` for exclusive access.
- **`cv.wait(lock, predicate)`** *(4)* — atomically unlocks `lock` and sleeps until notified **and** `predicate()` returns `true`, re-acquiring `lock` before returning.

---

## Explanation

### Never call `.lock()` and `.unlock()` directly

Always wrap mutexes in an RAII lock object (`std::scoped_lock`, `std::unique_lock`, or `std::shared_lock`). If an exception is thrown or a branch returns early, the lock's destructor automatically unlocks the mutex — preventing permanent deadlocks.

### Choosing the right lock

| Need | Mutex | Lock wrapper |
|---|---|---|
| Single mutex, simple critical section | `std::mutex` | `std::scoped_lock` |
| Multiple mutexes at once (e.g. bank transfer) | 2+ `std::mutex` | `std::scoped_lock(m1, m2)` |
| Need to unlock early or wait on a `condition_variable` | `std::mutex` | `std::unique_lock` |
| Read-heavy shared data (many readers, rare writers) | `std::shared_mutex` | `std::shared_lock` (read), `std::unique_lock` (write) |

### Why you MUST pass a predicate to `cv.wait()`

Two realities of OS thread scheduling make predicate-less `cv.wait(lock)` almost always a bug:
1. **Spurious wakeups:** The OS is allowed to wake a sleeping thread from `cv.wait()` even when nobody called `notify_one()` or `notify_all()`.
2. **Lost wakeups:** If the producer called `notify_one()` *before* the consumer entered `wait()`, the notification is gone — only checking the shared state (the predicate) tells the consumer the work is already there.

Calling `cv.wait(lock, predicate)` is equivalent to:

```cpp
while (!predicate()) {
    cv.wait(lock);
}
```

It checks the condition *before* sleeping and re-checks it after every wakeup, eliminating both spurious and lost wakeups in one line.

---

## Examples

### 1. Deadlock-free multi-mutex locking with `std::scoped_lock`

Locking two accounts in opposite orders (`A` then `B` vs. `B` then `A`) with separate locks causes classic AB-BA deadlock. `std::scoped_lock(from.mtx, to.mtx)` acquires both atomically without deadlock.

<CppRun>

```cpp
#include <fmt/core.h>
#include <mutex>
#include <thread>

struct Account {
    std::mutex mtx;
    int balance;
};

void transfer(Account& from, Account& to, int amount) {
    // Deadlock-free regardless of argument order
    std::scoped_lock lock(from.mtx, to.mtx);
    from.balance -= amount;
    to.balance += amount;
}

int main() {
    Account alice{.balance = 1000};
    Account bob{.balance = 1000};

    {
        std::jthread t1([&] {
            for (int i = 0; i < 100; ++i) transfer(alice, bob, 5);
        });
        std::jthread t2([&] {
            for (int i = 0; i < 100; ++i) transfer(bob, alice, 3);
        });
    }

    fmt::print("Alice: {}, Bob: {}, Total: {}\n",
               alice.balance, bob.balance, alice.balance + bob.balance);
}
```

</CppRun>

Output:

```text
Alice: 800, Bob: 1200, Total: 2000
```

### 2. Readers-writer lock with `std::shared_mutex`

Multiple reader threads can hold `std::shared_lock` simultaneously, while a writer acquires exclusive ownership with `std::unique_lock`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <mutex>
#include <shared_mutex>
#include <string>
#include <thread>
#include <unordered_map>

class ConfigCache {
    mutable std::shared_mutex mtx_;
    std::unordered_map<std::string, std::string> entries_;

public:
    void set(const std::string& key, std::string value) {
        std::unique_lock lock(mtx_);  // exclusive writer lock
        entries_[key] = std::move(value);
    }

    std::string get(const std::string& key) const {
        std::shared_lock lock(mtx_);  // shared reader lock
        auto it = entries_.find(key);
        return it != entries_.end() ? it->second : "<missing>";
    }
};

int main() {
    ConfigCache cache;
    cache.set("mode", "fast");

    std::string r1, r2;
    {
        std::jthread reader1([&] { r1 = cache.get("mode"); });
        std::jthread reader2([&] { r2 = cache.get("mode"); });
    }

    fmt::print("reader1={}, reader2={}\n", r1, r2);
}
```

</CppRun>

Output:

```text
reader1=fast, reader2=fast
```

### 3. Producer-consumer queue with `std::condition_variable`

The consumer sleeps until either the queue is non-empty or the producer signals `done`. Notice the predicate passed to `cv.wait()`.

<CppRun>

```cpp
#include <condition_variable>
#include <fmt/core.h>
#include <mutex>
#include <queue>
#include <thread>

int main() {
    std::mutex mtx;
    std::condition_variable cv;
    std::queue<int> jobs;
    bool done = false;
    int processed_sum = 0;

    std::jthread consumer([&] {
        while (true) {
            std::unique_lock lock(mtx);
            cv.wait(lock, [&] { return !jobs.empty() || done; });

            if (jobs.empty() && done) break;

            int item = jobs.front();
            jobs.pop();
            lock.unlock();  // do work outside the lock

            processed_sum += item;
        }
    });

    // Producer pushes 5 jobs
    for (int i = 1; i <= 5; ++i) {
        {
            std::scoped_lock lock(mtx);
            jobs.push(i * 10);
        }
        cv.notify_one();
    }

    {
        std::scoped_lock lock(mtx);
        done = true;
    }
    cv.notify_all();

    consumer.join();
    fmt::print("Consumer processed sum: {}\n", processed_sum);
}
```

</CppRun>

Output:

```text
Consumer processed sum: 150
```

---

## Notes & gotchas

- **Always modify the condition variable's state under the mutex:** Even if `done` were a `std::atomic<bool>`, modifying it without locking `mtx` can still cause a lost wakeup between the consumer's predicate check and its sleep.
- **Unlock before calling `notify_one()` / `notify_all()`:** Notifying while still holding the lock forces the woken thread to immediately block again trying to acquire the mutex you haven't released yet.
- **`std::shared_mutex` isn't always faster than `std::mutex`:** It carries extra internal synchronization overhead. Benchmark before choosing it — it wins when reads vastly outnumber writes and critical sections are non-trivial.
- **Avoid `std::recursive_mutex`:** Needing to re-lock the same mutex on the same thread usually signals unclear ownership boundaries. Split the logic into a public locking method and a private unlocked helper instead.

---

## See also

- [Threads and `std::jthread`](/languages/cpp/stdlib/concurrency/01-threads-and-jthread) — launching and joining worker threads
- [C++20 sync primitives and C++26 safe reclamation](/languages/cpp/stdlib/concurrency/05-sync-and-safe-reclamation) — simpler alternatives (`std::latch`, `std::barrier`, `std::counting_semaphore`)
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — how scoped locks guarantee exception safety

## Official reference

- [cppreference: `std::mutex`](https://cppreference.com/cpp/thread/mutex)
- [cppreference: `std::scoped_lock`](https://cppreference.com/cpp/thread/scoped_lock)
- [cppreference: `std::unique_lock`](https://cppreference.com/cpp/thread/unique_lock)
- [cppreference: `std::shared_mutex`](https://cppreference.com/cpp/thread/shared_mutex)
- [cppreference: `std::condition_variable`](https://cppreference.com/cpp/thread/condition_variable)
