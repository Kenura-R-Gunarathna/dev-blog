---
title: "Shared State: Mutex, RwLock & Atomics"
date: 2026-12-02
description: "Sharing mutable data between threads safely: Arc with Mutex and RwLock, lock guards and scope, poisoning, deadlock avoidance, atomics and memory ordering basics, OnceLock for lazy globals, and when to prefer message passing."
tags: [rust, basics, concurrency, mutex, atomics, arc]
lang: rust
topic: fundamentals
---

# Shared State: `Mutex`, `RwLock` & Atomics

When several threads must see and change the **same** value, wrap it so that access is synchronised, and share the wrapper with `Arc`.

---

## 1. `Arc<Mutex<T>>`

```rust
use std::sync::{Arc, Mutex};
use std::thread;

let total = Arc::new(Mutex::new(0.0_f64));
let mut handles = Vec::new();

for chunk in volumes.chunks(1000) {
    let total = Arc::clone(&total);
    let chunk = chunk.to_vec();
    handles.push(thread::spawn(move || {
        let sum: f64 = chunk.iter().sum();
        *total.lock().unwrap() += sum;       // lock → mutate → guard dropped at end of statement
    }));
}
for h in handles { h.join().unwrap(); }
println!("{}", *total.lock().unwrap());
```

- `Arc` = shared ownership across threads; `Mutex` = one thread at a time inside.
- `lock()` returns a **guard** (`MutexGuard<T>`) that derefs to `&mut T`. The lock is released when the guard is dropped — there's no `unlock()` to forget.
- The data lives *inside* the mutex. You can't touch it without locking. (Contrast C++, where the mutex and the data it protects are separate objects tied together only by convention.)

### Keep guards short

```rust
// ❌ holds the lock during slow work
let mut book = shared_book.lock().unwrap();
let snapshot = book.build_snapshot();         // fine
expensive_render(&snapshot);                   // other threads wait for no reason
// guard dropped here

// ✅ scope the lock
let snapshot = {
    let book = shared_book.lock().unwrap();
    book.build_snapshot()
};                                             // guard dropped here
expensive_render(&snapshot);
```

---

## 2. `RwLock<T>`: Many Readers, One Writer

```rust
use std::sync::{Arc, RwLock};

let visible_time_range = Arc::new(RwLock::new((0i64, 0i64)));

// writer (the UI, once per frame)
*visible_time_range.write().unwrap() = (start_ms, end_ms);

// readers (polled from elsewhere)
let (start, end) = *visible_time_range.read().unwrap();
```

Use `RwLock` when reads are frequent and writes rare. For short critical sections a `Mutex` is often just as fast.

### Read-and-clear slots

`Option::take()` under a write lock gives "consume once" semantics — perfect for one-shot events passed between threads:

```rust
let last_clicked: Arc<RwLock<Option<String>>> = Arc::new(RwLock::new(None));

// producer
*last_clicked.write().unwrap() = Some(region_json);

// consumer: read it and leave None behind
let event = last_clicked.write().ok().and_then(|mut slot| slot.take()).unwrap_or_default();
```

---

## 3. Poisoning

If a thread **panics while holding a lock**, the lock becomes *poisoned*: later `lock()` calls return `Err(PoisonError)`, because the data might be half-updated.

```rust
match m.lock() {
    Ok(guard) => use_it(&guard),
    Err(poisoned) => {
        let guard = poisoned.into_inner();      // recover the data anyway, if you know it's ok
        use_it(&guard);
    }
}
```

Choices in practice:

- `.unwrap()` — treat poisoning as fatal (common, and honest).
- `.ok()` / `if let Ok(..)` — skip the operation (FlowLens's locale lookup does this: a failed lock just falls back to embedded English).
- `into_inner()` — recover.

---

## 4. Deadlocks

The compiler prevents data races, **not** deadlocks. Classic causes:

- Two locks taken in different orders by different threads → always acquire in one global order.
- Locking the same `Mutex` twice in one thread (std's `Mutex` is not re-entrant) → it blocks forever.
- Holding a lock while sending on a bounded channel or calling unknown code (callbacks).

```rust
let a = m.lock().unwrap();
let b = m.lock().unwrap();   // same thread, same mutex: deadlock (or panic on some platforms)
```

---

## 5. Atomics

For a single number or flag, a lock is overkill. Atomic types do lock-free read-modify-write:

```rust
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;

let drawing_count = Arc::new(AtomicUsize::new(0));

drawing_count.store(3, Ordering::Relaxed);                 // UI publishes a value
let n = drawing_count.load(Ordering::Relaxed);              // JS reads it
drawing_count.fetch_add(1, Ordering::Relaxed);              // atomic increment

let running = AtomicBool::new(true);
running.store(false, Ordering::Release);                    // signal another thread to stop
while running.load(Ordering::Acquire) { /* work */ }
```

**Ordering in one paragraph:** `Relaxed` guarantees the atomic itself is consistent but nothing about *other* memory — fine for counters and statistics. When an atomic **publishes** other data ("the buffer is ready"), write with `Release` and read with `Acquire` so that everything written before the store is visible after the load. `SeqCst` is the strongest and simplest to reason about; use it when unsure.

Also available: `AtomicI64`, `AtomicU64`, `AtomicPtr`, and `compare_exchange` for lock-free algorithms.

---

## 6. Lazy Globals: `OnceLock` and `LazyLock`

```rust
use std::sync::{OnceLock, RwLock};
use std::collections::HashMap;

static LOCALE: OnceLock<RwLock<HashMap<String, String>>> = OnceLock::new();

fn locale() -> &'static RwLock<HashMap<String, String>> {
    LOCALE.get_or_init(|| RwLock::new(HashMap::new()))   // initialised once, thread-safely
}

// Rust 1.80+: initialiser written at the declaration
static TIMEFRAMES: std::sync::LazyLock<Vec<&'static str>> =
    std::sync::LazyLock::new(|| vec!["1m", "5m", "15m", "30m", "1h"]);
```

These replace most uses of the `lazy_static!` and `once_cell` crates.

---

## 7. Shared State or Messages?

| Prefer **message passing** when | Prefer **shared state** when |
|---|---|
| One owner naturally processes events in order (a UI, a game loop) | Many readers need the latest value of something small |
| You want no locks in hot code | The data is a cache or config read everywhere |
| Producers and consumers run at different speeds | You need to read state *back out* of a component |

FlowLens combines both deliberately: **all** changes flow into the chart over a channel (so its state has no locks), and only four small values flow **out** through `Arc<RwLock<..>>` / `Arc<AtomicUsize>` — see [Architecture §6](/projects/flowlens-chart/01-architecture-and-data-flow).

> [!NOTE]
> In async code, a `std::sync::Mutex` guard must not be held across `.await`. Use a short synchronous scope, or `tokio::sync::Mutex` if the lock genuinely spans an await — see [Async Rust Basics](../../tokio/00-async-basics).

## Common Mistakes

- `Rc<RefCell<T>>` in threaded code — the compiler rejects it; use `Arc<Mutex<T>>`.
- Holding a guard across slow work or across `.await`.
- `Mutex<Vec<T>>` contended by many threads where a channel would remove the contention.
- Using `Relaxed` to publish data to another thread.

## Next

- Back to the [Rust section overview](../../) — or apply it all in the [library guides](../../egui/).
