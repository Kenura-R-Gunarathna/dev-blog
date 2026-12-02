---
title: "Tokio: Async Rust Basics"
date: 2026-12-02
description: "The foundations of async Rust with Tokio for beginners: what a Future is, async fn and .await, runtimes and flavors, spawning tasks and their 'static + Send requirements, join! and select! with cancellation, timers, the four tokio::sync channels, async vs std Mutex, spawn_blocking, and the most common mistakes."
tags: [rust, tokio, async, futures, concurrency, basics]
lang: rust
topic: async
---

# Tokio: Async Rust Basics

Async Rust lets one thread juggle thousands of waiting operations (sockets, timers) without a thread per operation. The language gives you `async`/`.await` and the `Future` trait; a **runtime** such as Tokio actually runs futures.

---

## 1. What a Future Is

A `Future` is a value representing work that **may not be finished yet**.

```rust
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
// Poll::Ready(value) — done. Poll::Pending — not yet; I'll wake you via cx's Waker.
```

Key facts:

- **Futures are lazy.** Calling an `async fn` does nothing except build a future. Nothing runs until it's `.await`ed or spawned.
- The runtime calls `poll`; when it returns `Pending`, the future has arranged for a *waker* to be called when progress is possible (e.g. a socket became readable).
- `Pin` guarantees a future isn't moved in memory after polling starts (async blocks can hold references into themselves). You rarely deal with it directly; `Box::pin(fut)` or `tokio::pin!(fut)` cover most needs.

---

## 2. `async fn` and `.await`

```rust
async fn fetch_price(symbol: &str) -> f64 {
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;   // yields, doesn't block
    if symbol == "BTCUSDT" { 97_000.0 } else { 0.0 }
}

async fn run() {
    let fut = fetch_price("BTCUSDT");   // nothing happens yet
    let price = fut.await;               // runs until done, yielding while it waits
    println!("{price}");
}
```

`.await` means "suspend *this* task here until the inner future is ready; let the thread do other work meanwhile". It does not create parallelism by itself — awaiting two things in sequence takes the sum of their times.

---

## 3. Runtimes

```rust
#[tokio::main]                    // multi-threaded runtime (needs feature "rt-multi-thread")
async fn main() { run().await; }

#[tokio::main(flavor = "current_thread")]   // single thread: simpler, no Send needed for spawn_local-style work
async fn main() { run().await; }
```

`#[tokio::main]` is shorthand for building a runtime yourself — which you need when `main` must stay synchronous (e.g. a GUI owns the main thread):

```rust
fn main() {
    let rt = tokio::runtime::Runtime::new().unwrap();   // multi-thread
    rt.block_on(run());                                  // run a future to completion on this thread
    // or: rt.spawn(run()); and keep `rt` alive; dropping it cancels its tasks
}
```

| Flavor | Threads | Good for |
|---|---|---|
| `multi_thread` (default) | worker pool, work-stealing | servers, many concurrent tasks |
| `current_thread` | the calling thread | tests, CLI tools, embedding |

`#[tokio::test]` gives each test its own current-thread runtime.

---

## 4. Tasks: `tokio::spawn`

A **task** is a future handed to the runtime to run concurrently, like a lightweight thread.

```rust
let handle: tokio::task::JoinHandle<u64> = tokio::spawn(async move {
    expensive_io().await
});
// ... do other things ...
let result = handle.await.unwrap();   // Err if the task panicked or was aborted
handle.abort();                        // (on another handle) cancel at its next .await
```

Requirements for `tokio::spawn` on the multi-thread runtime:

- **`'static`**: the future can't borrow local variables — it may outlive the current function. Move owned data in (`async move`, clone an `Arc`, clone a `String`).
- **`Send`**: it may hop between threads, so everything held across an `.await` must be `Send` (no `Rc`, no `std::sync::MutexGuard`).

```rust
let name = String::from("BTCUSDT");
let shared = std::sync::Arc::new(config);
for _ in 0..4 {
    let name = name.clone();
    let shared = shared.clone();
    tokio::spawn(async move { work(&name, &shared).await });
}
```

Dropping a `JoinHandle` does **not** cancel the task — it keeps running detached.

---

## 5. Concurrency Inside One Task: `join!` and `select!`

```rust
// Run both, wait for both (total time = the slower one)
let (a, b) = tokio::join!(fetch_price("BTCUSDT"), fetch_price("ETHUSDT"));

// Same, but stop at the first error
let (klines, depth) = tokio::try_join!(fetch_klines(), fetch_depth())?;
```

`select!` waits for the **first** of several branches; the others are **dropped (cancelled)**:

```rust
tokio::select! {
    msg = ws.next() => handle(msg),
    _ = tokio::time::sleep(Duration::from_secs(30)) => println!("idle timeout"),
    _ = shutdown_rx.recv() => return,
}
```

Cancellation safety matters: a dropped branch loses whatever it was in the middle of. `mpsc::Receiver::recv` and socket `next()` are safe to cancel; a half-finished "read exact N bytes" generally isn't. Use `select!` in a loop with care.

---

## 6. Time

```rust
use tokio::time::{interval, sleep, timeout, Duration};

sleep(Duration::from_secs(2)).await;                           // non-blocking wait

match timeout(Duration::from_secs(5), fetch_klines()).await {  // Result<T, Elapsed>
    Ok(v) => println!("got {v:?}"),
    Err(_) => println!("timed out"),
}

let mut tick = interval(Duration::from_secs(5));   // first tick fires immediately
loop {
    tick.tick().await;
    poll_open_interest().await;
}
```

`interval` keeps a steady cadence even if the work takes time; `sleep` in a loop drifts by the work's duration.

---

## 7. Channels (`tokio::sync`)

| Channel | Shape | Typical use |
|---|---|---|
| `mpsc` | many senders → one receiver, buffered | work queues, events into a loop |
| `oneshot` | one value, once | reply to a request |
| `broadcast` | many senders → every receiver gets every message | fan-out notifications |
| `watch` | one latest value, receivers see the newest | config/state that changes |

```rust
use tokio::sync::{mpsc, oneshot, watch};

let (tx, mut rx) = mpsc::channel::<String>(100);     // bounded: send().await waits when full
tokio::spawn(async move { tx.send("hello".into()).await.unwrap(); });
while let Some(msg) = rx.recv().await { println!("{msg}"); }   // None when all senders dropped

let (reply_tx, reply_rx) = oneshot::channel::<u64>();
tokio::spawn(async move { let _ = reply_tx.send(42); });
let answer = reply_rx.await.unwrap();

let (cfg_tx, mut cfg_rx) = watch::channel("1m".to_string());
cfg_tx.send("5m".into()).unwrap();
cfg_rx.changed().await.unwrap();
println!("now {}", *cfg_rx.borrow());
```

To talk to **non-async** code (a GUI thread), `mpsc` has `blocking_send`/`blocking_recv`/`try_recv`, or use `crossbeam-channel`, which works on both sides — see [Bridging Async and UI Threads](./02-bridging-async-and-ui-threads).

---

## 8. Mutex: Tokio's or std's?

Rule of thumb:

- **`std::sync::Mutex`** when the lock is held briefly and **never across an `.await`**. It's faster.
- **`tokio::sync::Mutex`** only when you must hold the lock across an `.await` (e.g. a shared connection you write to).

```rust
let counter = Arc::new(std::sync::Mutex::new(0));
{
    let mut g = counter.lock().unwrap();
    *g += 1;
}                                   // guard dropped BEFORE awaiting
do_io().await;
```

Often a channel to a single owner task is simpler than any mutex.

---

## 9. Blocking and CPU-Heavy Work

Async tasks must yield regularly. Anything that blocks the thread (file I/O with `std::fs`, a heavy computation, a synchronous library) stalls every other task on that worker.

```rust
let decoded = tokio::task::spawn_blocking(move || {
    zstd::stream::decode_all(&bytes[..])     // CPU-heavy, synchronous
}).await??;                                    // JoinError, then the decode error
```

`spawn_blocking` runs the closure on a separate pool meant for blocking work.

---

## Common Mistakes

| Mistake | Symptom | Fix |
|---|---|---|
| `std::thread::sleep` in async code | Everything freezes | `tokio::time::sleep(..).await` |
| Holding a `std::sync::MutexGuard` across `.await` | "future is not Send" error, or deadlocks | Drop the guard first, or use `tokio::sync::Mutex` |
| Calling an async fn without `.await` | Nothing happens (warning: unused future) | `.await` it or spawn it |
| Borrowing locals in `tokio::spawn` | "borrowed value does not live long enough" | `async move` with owned clones |
| No timeout on network calls | Task hangs forever | Wrap in `tokio::time::timeout` |
| Creating a runtime inside a runtime | Panic: "Cannot start a runtime from within a runtime" | Use the existing one (`tokio::spawn`) |

---

## Where This Shows Up in FlowLens

- The native chart builds a `Runtime` by hand on a background thread because eframe owns `main` — [Bridging Async Tasks and a UI Thread](./02-bridging-async-and-ui-threads).
- `timeout` around every WebSocket read, `spawn` for gap backfills, a polling loop for open interest — [A Resilient Reconnecting WebSocket Pipeline](./01-resilient-websocket-pipeline).
- Dropping a whole runtime to cancel all tasks on a symbol switch — [The Live Data Pipeline](/projects/flowlens-chart/02-live-data-pipeline).

## Next

- [A Resilient Reconnecting WebSocket Pipeline](./01-resilient-websocket-pipeline)
