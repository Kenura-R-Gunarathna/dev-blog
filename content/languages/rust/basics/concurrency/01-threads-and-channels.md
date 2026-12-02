---
title: "Threads & Channels"
date: 2026-12-02
description: "Fearless concurrency basics: spawning OS threads, move closures and JoinHandle, scoped threads, message passing with std::sync::mpsc and crossbeam-channel, and the Send and Sync traits that make data races compile errors."
tags: [rust, basics, concurrency, threads, channels]
lang: rust
topic: fundamentals
---

# Threads & Channels

Rust's ownership rules extend to threads: the compiler checks that whatever you share between threads is safe to share. A data race is a **compile error**, not a bug you find in production. That's what "fearless concurrency" means.

Two styles, often combined:

1. **Message passing** — threads own their data and send values to each other (this page).
2. **Shared state** — several threads access the same data behind a lock or atomics ([next page](./02-shared-state-mutex-and-atomics)).

---

## 1. Spawning Threads

```rust
use std::thread;
use std::time::Duration;

fn main() {
    let handle = thread::spawn(|| {
        for i in 0..3 {
            println!("worker {i}");
            thread::sleep(Duration::from_millis(10));
        }
        42                                 // the thread's return value
    });

    println!("main keeps going");
    let result = handle.join().unwrap();   // wait; Err if the thread panicked
    println!("worker returned {result}");
}
```

- `spawn` takes a closure and returns a `JoinHandle<T>`.
- If `main` returns, the process exits and other threads are killed — `join` if you need them to finish.
- A panic in a thread doesn't crash the program; it shows up as `Err` from `join()`.

### `move`: give the thread its data

The thread may outlive the function that spawned it, so it can't borrow locals:

```rust
let symbol = String::from("BTCUSDT");
let h = thread::spawn(move || {           // symbol is moved into the thread
    println!("streaming {symbol}");
});
// println!("{symbol}");                  // error: value moved
```

### Scoped threads: borrowing is allowed

When threads are guaranteed to finish before a scope ends, they *can* borrow:

```rust
let candles = load_candles();
let (left, right) = candles.split_at(candles.len() / 2);

let (a, b) = thread::scope(|s| {
    let h1 = s.spawn(|| left.iter().map(|c| c.base_volume).sum::<f64>());
    let h2 = s.spawn(|| right.iter().map(|c| c.base_volume).sum::<f64>());
    (h1.join().unwrap(), h2.join().unwrap())
});                                        // all scoped threads joined here
println!("{}", a + b);                     // candles still usable
```

---

## 2. Channels: `std::sync::mpsc`

**m**ulti-**p**roducer, **s**ingle-**c**onsumer:

```rust
use std::sync::mpsc;

let (tx, rx) = mpsc::channel::<(String, String)>();

let tx2 = tx.clone();                       // more producers: clone the sender
thread::spawn(move || { tx2.send(("ETHUSDT".into(), "5m".into())).unwrap(); });

// consumer
while let Ok((symbol, tf)) = rx.recv() {    // blocks; Err once ALL senders are dropped
    println!("switch to {symbol} {tf}");
}
```

| Receiver method | Behaviour |
|---|---|
| `recv()` | Block until a value arrives (or all senders are gone → `Err`) |
| `try_recv()` | Return immediately: `Ok(v)`, `Err(Empty)` or `Err(Disconnected)` |
| `recv_timeout(d)` | Block up to `d` |
| `iter()` / `try_iter()` | Loop over values |

- `send` **moves** the value into the channel — after sending you no longer own it. No sharing, no race.
- `mpsc::channel()` is unbounded; `mpsc::sync_channel(n)` is bounded (send blocks when full — natural back-pressure).

The "channel closes when the last sender is dropped" rule gives clean shutdown for free: FlowLens's supervisor thread loops on `changes.recv()`, and when the UI closes (dropping its sender), the loop simply ends.

### Draining and coalescing

Keep only the newest of a burst of requests:

```rust
while let Ok(mut requested) = changes.recv() {
    while let Ok(newer) = changes.try_recv() {   // drain whatever else is queued
        requested = newer;
    }
    restart_pipeline(requested);
}
```

---

## 3. `crossbeam-channel`

A popular crate with faster channels and more features: multi-consumer (`Receiver` is `Clone`), `select!` over several channels, bounded/unbounded, and it works the same on native and wasm.

```rust
use crossbeam_channel::{unbounded, Receiver, Sender};

let (tx, rx): (Sender<MarketEvent>, Receiver<MarketEvent>) = unbounded();

// producer: a network thread, a Tokio task, or a JS callback in the browser
tx.send(MarketEvent::LiveCandleTick(candle)).ok();

// consumer: the UI, once per frame, never blocking
while let Ok(event) = rx.try_recv() { /* apply */ }
```

This is FlowLens's backbone: every data source talks to the UI only through one `Sender<MarketEvent>`. See [Bridging Async Tasks and a UI Thread](../../tokio/02-bridging-async-and-ui-threads).

---

## 4. `Send` and `Sync`

Two marker traits the compiler implements automatically and checks at every thread boundary:

| Trait | Means | Not implemented by |
|---|---|---|
| `Send` | Ownership can **move** to another thread | `Rc<T>`, raw pointers, some GUI handles |
| `Sync` | `&T` can be **shared** between threads (i.e. `&T: Send`) | `Cell`, `RefCell`, `Rc` |

```rust
use std::rc::Rc;
let shared = Rc::new(5);
thread::spawn(move || println!("{shared}"));
```

```text
error[E0277]: `Rc<i32>` cannot be sent between threads safely
   = help: within `{closure}`, the trait `Send` is not implemented for `Rc<i32>`
note: required by a bound in `spawn`
```

`thread::spawn` requires `F: Send + 'static` — the closure and everything it captures must be sendable and must not borrow short-lived data. Swap `Rc` for `Arc`, `RefCell` for `Mutex`, and it compiles.

Trait objects must say it explicitly when they cross threads: `Box<dyn Fn() + Send>`, or as a supertrait: `trait CustomDrawingAlgorithm: Send + Sync { ... }`.

---

## 5. Threads vs Async

| | OS threads | async tasks (Tokio) |
|---|---|---|
| Best for | CPU-bound work, a few long-lived workers, blocking APIs | Many concurrent I/O waits (sockets, HTTP, timers) |
| Cost each | ~MBs of stack, OS scheduling | ~KBs, cooperative scheduling |
| Blocking calls | Fine | Must not block (use `spawn_blocking`) |

FlowLens uses both: a plain thread runs the supervisor (it just blocks on `recv()`), and a Tokio runtime inside it runs all the network I/O. See [Async Rust Basics](../../tokio/00-async-basics).

## Common Mistakes

- Forgetting `move` on the thread closure (E0373: closure may outlive the current function).
- Never dropping a cloned `Sender`, so `recv()` waits forever after the real producers finish.
- Unbounded channels where the producer can outrun the consumer for long periods (memory grows).
- Calling `.join()` on the UI thread and freezing the UI.

## Next

- [Shared State: Mutex, RwLock & Atomics](./02-shared-state-mutex-and-atomics)
