---
title: "Async Internals"
date: 2026-12-02
description: "How async Rust works underneath: the Future trait and poll, Wakers, the state machines async fn compiles to, Pin and Unpin, a hand-written future and executor, cancellation safety, and async fn in traits."
tags: [rust, advanced, async]
lang: rust
topic: advanced
---

# Async Internals: `Future`, `Pin` and Executors

[Tokio's async basics](/languages/rust/tokio/00-async-basics) show how to *use* `async`/`.await`. This page opens the box: a future is just a value with a `poll` method, `async fn` is sugar for a compiler-generated state machine, and an executor is a loop that calls `poll` when a `Waker` says progress is possible. Knowing this explains `Pin`, `Send` errors on futures, and why `select!` can lose data.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>trait Future { type Output; fn poll(self: Pin&lt;&amp;mut Self&gt;, cx: &amp;mut Context&lt;'_&gt;) -&gt; Poll&lt;Self::Output&gt;; }</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>enum Poll&lt;T&gt; { Ready(T), Pending }</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>let fut = std::pin::pin!(fut);</code><span class="syntax-num">(3) <span class="std-badge">since 1.68</span></span></div>
  <div class="syntax-row"><code>trait Store { async fn get(&amp;self, k: u64) -&gt; Option&lt;String&gt;; }</code><span class="syntax-num">(4) <span class="std-badge">since 1.75</span></span></div>
</div>

1. **`Future`** — `poll` either finishes with `Ready(value)` or returns `Pending` after arranging for `cx.waker()` to be woken later.
2. **`Poll`** — the result of one poll.
3. **Stack pinning** — pins a future in place so it can be polled through `Pin<&mut F>`.
4. **`async fn` in traits** — desugars to `fn get(&self, k: u64) -> impl Future<Output = Option<String>>`.

---

## Explanation

### The polling contract

```mermaid
sequenceDiagram
    participant E as Executor
    participant F as Future
    participant R as Reactor (IO, timer)
    E->>F: poll(cx)
    F->>R: register cx.waker()
    F-->>E: Pending
    R-->>E: waker.wake()
    E->>F: poll(cx)
    F-->>E: Ready(value)
```

- A future does **nothing** until polled; `async fn` bodies don't start when called.
- Returning `Pending` without arranging a wake-up means the task sleeps forever.
- After `Ready`, polling again is a logic error (may panic); `FusedFuture` exists for combinators that need it.

### `async fn` is a state machine

```rust
async fn fetch_and_store(db: &Db, id: u64) -> usize {
    let row = db.load(id).await;     // suspension point 1
    let n = row.len();
    db.save(row).await;              // suspension point 2
    n
}
```

compiles to (roughly) an enum with one variant per suspension point, holding every local that is alive across that `.await`:

| State | Holds |
|---|---|
| `Start` | `db`, `id` |
| `AwaitingLoad` | `db`, the `load` future |
| `AwaitingSave` | `n`, the `save` future |
| `Done` | nothing |

Its size is the size of the **largest** state, which is why huge stack arrays across an `.await` make futures huge (and why `Box::pin` of big sub-futures helps). And it is `Send` only if everything held across every `.await` is `Send`, which is the source of "future cannot be sent between threads safely" when a `MutexGuard` or `Rc` lives across an `.await`.

### Why `Pin`

A state may hold a reference to another field of the same state (e.g. `let buf = [0u8; 64]; reader.read(&mut buf).await` stores both `buf` and a future borrowing `buf`). Moving the future would leave that reference dangling. `Pin<P>` is a pointer wrapper that promises **the pointee will not move again** until dropped.

| | `Unpin` types | `!Unpin` types (async blocks, `PhantomPinned`) |
|---|---|---|
| Get `&mut T` from `Pin<&mut T>` | yes, `Pin::get_mut` / `DerefMut` | only via `unsafe` |
| Pin on the stack | `Pin::new(&mut x)` | `pin!(x)` |
| Pin on the heap | `Box::pin(x)` | `Box::pin(x)` |

Almost every type you write is `Unpin` automatically; only compiler-generated futures and types with `PhantomPinned` aren't.

---

## Examples

### 1. A manual future and a 20-line executor

```rust
use std::future::Future;
use std::pin::{pin, Pin};
use std::sync::Arc;
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};

/// Becomes ready after being polled `remaining` times.
struct Countdown { remaining: u32 }

impl Future for Countdown {
    type Output = &'static str;
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        if self.remaining == 0 {
            return Poll::Ready("liftoff");
        }
        println!("poll: {} left", self.remaining);
        self.remaining -= 1;        // Countdown: Unpin, so DerefMut works
        cx.waker().wake_by_ref();   // "poll me again"
        Poll::Pending
    }
}

/// Wakes the executor thread by unparking it.
struct ThreadWaker(Thread);
impl Wake for ThreadWaker {
    fn wake(self: Arc<Self>) { self.0.unpark(); }
}

fn block_on<F: Future>(fut: F) -> F::Output {
    let mut fut = pin!(fut);
    let waker = Waker::from(Arc::new(ThreadWaker(thread::current())));
    let mut cx = Context::from_waker(&waker);
    loop {
        match fut.as_mut().poll(&mut cx) {
            Poll::Ready(v) => return v,
            Poll::Pending => thread::park(), // sleep until woken
        }
    }
}

fn main() {
    let msg = block_on(async {
        let word = Countdown { remaining: 3 }.await;
        format!("{word}!")
    });
    println!("{msg}");
}
```

```text
poll: 3 left
poll: 2 left
poll: 1 left
liftoff!
```

The `async` block is polled four times; each poll forwards to `Countdown::poll`. A real reactor would register the waker with epoll/kqueue/IOCP instead of waking immediately.

### 2. A future that wraps another one (pin projection)

```rust
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

/// Measures how long the inner future took.
struct Timed<F> { inner: F, start: Option<Instant> }

impl<F: Future> Future for Timed<F> {
    type Output = (F::Output, Duration);
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output> {
        // SAFETY: we never move `inner` out of `self`, and Timed has no Drop impl
        // or Unpin impl that could break the pinning guarantee (structural pinning).
        let this = unsafe { self.get_unchecked_mut() };
        let start = *this.start.get_or_insert_with(Instant::now);
        let inner = unsafe { Pin::new_unchecked(&mut this.inner) };
        match inner.poll(cx) {
            Poll::Ready(v) => Poll::Ready((v, start.elapsed())),
            Poll::Pending => Poll::Pending,
        }
    }
}
```

In real code, let the `pin-project-lite` crate generate the projection safely:

```rust
pin_project_lite::pin_project! {
    struct Timed<F> { #[pin] inner: F, start: Option<Instant> }
}
// in poll: let this = self.project(); this.inner.poll(cx) ...
```

### 3. `Unpin` and `select!` in a loop

```rust
use tokio::time::{sleep, Duration};

#[tokio::main]
async fn main() {
    let deadline = sleep(Duration::from_millis(50));
    tokio::pin!(deadline);                 // Sleep is !Unpin; pin it once
    let mut ticks = 0;
    loop {
        tokio::select! {
            _ = &mut deadline => break,    // polls the same timer each iteration
            _ = sleep(Duration::from_millis(10)) => ticks += 1,
        }
    }
    println!("ticks before deadline: {ticks}");
}
```

```text
ticks before deadline: 4
```

(Usually 4 or 5 depending on timer granularity.) Without `pin!`, `&mut deadline` fails with "`PhantomPinned` cannot be unpinned … the trait `Unpin` is not implemented"; creating `sleep(50ms)` inside the loop would instead reset the deadline each time.

### 4. Cancellation safety

Dropping a future cancels it at its last `.await`. In `select!`, the losing branches are dropped. That is harmless for `sleep` or `mpsc::Receiver::recv` (no data is lost), but **not** for a future that has partially consumed input:

```rust
// BUG: if the shutdown branch wins mid-line, bytes already read into the future's
// internal state are lost.
loop {
    tokio::select! {
        line = read_one_line(&mut socket) => handle(line?),
        _ = shutdown.recv() => break,
    }
}
```

Fixes: keep the state outside the future (e.g. `tokio_util::codec::FramedRead` + `StreamExt::next`, which is cancel-safe), or create the future once, `pin!` it, and select on `&mut fut` so it survives across iterations. Tokio documents cancel safety for each method; `AsyncReadExt::read_exact` and `read_to_end` are **not** cancel-safe, `read` is.

### 5. `async fn` in traits

```rust
trait PriceFeed {
    async fn latest(&self, symbol: &str) -> f64;
}

struct Fixed;
impl PriceFeed for Fixed {
    async fn latest(&self, _symbol: &str) -> f64 { 64_000.0 }
}

async fn print_price(feed: &impl PriceFeed) {
    println!("{}", feed.latest("BTCUSDT").await);
}
```

Two limitations remain on stable:

- **Not dyn compatible.** `Box<dyn PriceFeed>` fails because the return type is an opaque `impl Future`. Use the `async-trait` crate (boxes every future) or write `fn latest(&self, s: &str) -> Pin<Box<dyn Future<Output = f64> + Send + '_>>` yourself.
- **No `Send` bound on the returned future**, so `tokio::spawn(async move { feed.latest("x").await })` with a generic `feed` errors. Declare the desugared form to require it:

```rust
trait PriceFeed: Send + Sync {
    fn latest(&self, symbol: &str) -> impl Future<Output = f64> + Send;
}
```

Implementors can still write `async fn latest(...)`. The `trait-variant` crate generates both versions from one definition.

---

## Pitfalls

- **Blocking inside `poll`/async code.** `std::thread::sleep` or heavy CPU work stalls every task on that executor thread; use `spawn_blocking` (see [Bridging Async and UI Threads](/languages/rust/tokio/02-bridging-async-and-ui-threads)).
- **Lost wake-ups.** A hand-written future must store the *latest* waker (`cx.waker().clone()`, or `will_wake` to skip the clone) on every `Pending`; tasks can migrate between threads.
- **Holding a `std::sync::MutexGuard` across `.await`.** Makes the future `!Send`, and can deadlock. Drop the guard in a block before awaiting.
- **`Pin` does not mean "heap".** `pin!` pins on the stack; `Pin<Box<T>>` on the heap. Both give the same guarantee.
- **`unsafe` pin projection is easy to get wrong.** Implementing `Drop` that moves a pinned field, or `impl Unpin` unconditionally, breaks soundness. Use `pin-project-lite`.

---

## See also

- [Tokio async basics](/languages/rust/tokio/00-async-basics) and [Resilient WebSocket pipeline](/languages/rust/tokio/01-resilient-websocket-pipeline)
- [Advanced Traits](./01-advanced-traits) — dyn compatibility rules
- [Advanced Lifetimes & Variance](./02-advanced-lifetimes-and-variance) — the self-referential struct problem that `Pin` solves
- [Atomics & Memory Ordering](./11-atomics-and-memory-ordering) — what wakers and channels are built on

---

Next: [Memory Layout & repr](./08-memory-layout-and-repr)
