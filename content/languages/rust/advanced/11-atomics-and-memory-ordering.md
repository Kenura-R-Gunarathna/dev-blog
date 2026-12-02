---
title: "Atomics & Memory Ordering"
date: 2026-12-02
description: "What Relaxed, Acquire, Release, AcqRel and SeqCst actually guarantee, shown with litmus tests; fences; a working spinlock; and exhaustively testing lock-free code with loom."
tags: [rust, advanced, concurrency]
lang: rust
topic: advanced
---

# Atomics & Memory Ordering

[Shared state with Mutex and atomics](/languages/rust/basics/concurrency/02-shared-state-mutex-and-atomics) shows that `AtomicUsize::fetch_add` is a data-race-free counter. The `Ordering` argument answers a different question: **what can other threads conclude about *other* memory when they observe this atomic?** Compilers and CPUs reorder loads and stores freely as long as a single thread can't tell; orderings are how you tell them where a second thread is watching.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>a.load(Ordering::Acquire)</code> / <code>a.store(v, Ordering::Release)</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>a.fetch_add(1, Ordering::Relaxed)</code> / <code>a.swap(v, Ordering::AcqRel)</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>a.compare_exchange(cur, new, success_ord, failure_ord)</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>std::sync::atomic::fence(Ordering::Acquire)</code><span class="syntax-num">(4)</span></div>
</div>

1. **Load / store** — a load can be `Relaxed`, `Acquire` or `SeqCst`; a store `Relaxed`, `Release` or `SeqCst`.
2. **Read-modify-write** — atomic as a whole; may use any ordering.
3. **CAS** — writes `new` only if the value is `cur`; the failure ordering applies to the load when it fails. `compare_exchange_weak` may fail spuriously and is preferred in loops.
4. **Fence** — applies an ordering to surrounding `Relaxed` operations without attaching it to one atomic.

---

## Explanation

| Ordering | Guarantees | Typical use |
|---|---|---|
| `Relaxed` | Atomicity, and a single modification order *per variable*. Nothing about other memory. | Counters, statistics, IDs, flags that guard no data |
| `Release` (store) | Every write *before* it in this thread is visible to a thread that `Acquire`-loads this value | Publishing data, unlocking |
| `Acquire` (load) | Sees everything the matching `Release` thread wrote before its store | Consuming published data, locking |
| `AcqRel` (RMW) | Both of the above on one operation | `swap`/`fetch_*` that both consumes and publishes |
| `SeqCst` | Acquire/Release **plus** one global total order of all `SeqCst` operations | Algorithms where two threads each write one flag and read the other's |

```mermaid
flowchart LR
    subgraph T1["Thread 1"]
        W["DATA = 42 (any ordering)"] --> R["READY.store true, Release"]
    end
    subgraph T2["Thread 2"]
        A["READY.load, Acquire sees true"] --> D["DATA read: guaranteed 42"]
    end
    R -- "synchronizes-with" --> A
```

A release store **synchronizes-with** an acquire load that reads its value; that creates a *happens-before* edge. Everything before the store happens-before everything after the load. Without that edge, there is no guarantee at all, even on x86, because the *compiler* may reorder too.

---

## Examples

### 1. Relaxed is enough for an independent counter

```rust
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::thread;

static HITS: AtomicUsize = AtomicUsize::new(0);

fn main() {
    thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| for _ in 0..1000 { HITS.fetch_add(1, Relaxed); });
        }
    });
    println!("{}", HITS.load(Relaxed));
}
```

```text
4000
```

Always 4000: each `fetch_add` is atomic regardless of ordering, and `thread::scope`'s join provides the happens-before for the final read.

The [FlowLens chart](/projects/flowlens-chart/01-architecture-and-data-flow) uses the same reasoning for its `Arc<AtomicUsize>` read-back handles: the UI thread updates `range_vp_drawing_count` and JavaScript polls it to decide whether to show a "Clear VP" button. The number *is* the data; no other memory is published through it, so `Relaxed` on both sides is correct. In simplified form:

```rust
// app (UI thread), after drawings change
self.range_vp_drawing_count.store(self.vp_drawings.len(), Ordering::Relaxed);
// controller (called from JS)
pub fn has_vp_drawings(&self) -> bool { self.range_vp_drawing_count.load(Ordering::Relaxed) > 0 }
```

### 2. Litmus: message passing needs Release/Acquire

```rust
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::*};
use std::thread;

static DATA: AtomicU64 = AtomicU64::new(0);
static READY: AtomicBool = AtomicBool::new(false);

fn main() {
    thread::scope(|s| {
        s.spawn(|| {
            DATA.store(42, Relaxed);
            READY.store(true, Release);            // publish
        });
        s.spawn(|| {
            while !READY.load(Acquire) {           // consume
                std::hint::spin_loop();
            }
            println!("data = {}", DATA.load(Relaxed));
        });
    });
}
```

```text
data = 42
```

| `READY` store / load | Possible to print `data = 0`? |
|---|---|
| `Release` / `Acquire` | **No** |
| `Relaxed` / `Relaxed` | **Yes** (observed in practice on ARM; allowed by the model everywhere) |
| `SeqCst` / `SeqCst` | No (but stronger than needed) |

### 3. Litmus: store buffering needs SeqCst

```rust
// X = Y = 0 initially
// Thread 1:  X.store(1, ORD);  r1 = Y.load(ORD);
// Thread 2:  Y.store(1, ORD);  r2 = X.load(ORD);
```

| `ORD` | Outcomes allowed for `(r1, r2)` |
|---|---|
| `Relaxed` | (0,1), (1,0), (1,1), **(0,0)** |
| `Release` stores / `Acquire` loads | (0,1), (1,0), (1,1), **(0,0)** |
| `SeqCst` | (0,1), (1,0), (1,1) |

`(0, 0)` means *both* threads missed the other's write. Acquire/Release can't prevent it because each load reads a different variable from the store before it, so no synchronizes-with edge forms; on x86 the store buffer produces this outcome for real. `SeqCst` forbids it by putting all four operations in one total order. This pattern (each side raises its own flag, then checks the other's) appears in Dekker-style mutual exclusion and in some "sleep unless there is work" protocols, and is the main legitimate reason for `SeqCst`.

### 4. A spinlock

```rust
use std::cell::UnsafeCell;
use std::ops::{Deref, DerefMut};
use std::sync::atomic::{AtomicBool, Ordering};

pub struct SpinLock<T> {
    locked: AtomicBool,
    value: UnsafeCell<T>,
}

// SAFETY: access to `value` is serialised by `locked`, so sharing the lock
// between threads is fine as long as T itself may be sent between threads.
unsafe impl<T: Send> Sync for SpinLock<T> {}

impl<T> SpinLock<T> {
    pub const fn new(value: T) -> Self {
        Self { locked: AtomicBool::new(false), value: UnsafeCell::new(value) }
    }

    pub fn lock(&self) -> Guard<'_, T> {
        // Acquire on success: see everything the previous holder wrote before unlocking
        while self.locked
            .compare_exchange_weak(false, true, Ordering::Acquire, Ordering::Relaxed)
            .is_err()
        {
            // spin on a plain load to avoid hammering the cache line with writes
            while self.locked.load(Ordering::Relaxed) {
                std::hint::spin_loop();
            }
        }
        Guard { lock: self }
    }
}

pub struct Guard<'a, T> { lock: &'a SpinLock<T> }

impl<T> Deref for Guard<'_, T> {
    type Target = T;
    // SAFETY: the guard's existence proves we hold the lock exclusively
    fn deref(&self) -> &T { unsafe { &*self.lock.value.get() } }
}
impl<T> DerefMut for Guard<'_, T> {
    // SAFETY: as above, and &mut self guarantees a unique borrow of the guard
    fn deref_mut(&mut self) -> &mut T { unsafe { &mut *self.lock.value.get() } }
}
impl<T> Drop for Guard<'_, T> {
    // Release: publish our writes to the next thread that acquires the lock
    fn drop(&mut self) { self.lock.locked.store(false, Ordering::Release); }
}

fn main() {
    let lock = SpinLock::new(Vec::new());
    std::thread::scope(|s| {
        for t in 0..4 {
            let lock = &lock;
            s.spawn(move || for i in 0..1000 { lock.lock().push(t * 1000 + i); });
        }
    });
    println!("{}", lock.lock().len());
}
```

```text
4000
```

Change the CAS success ordering to `Relaxed` and it still *usually* prints 4000 on x86, which is exactly why ordering bugs are dangerous; the next section shows how to find them deterministically. In production, prefer `std::sync::Mutex`: it spins briefly and then parks the thread instead of burning CPU.

### 5. Fences

```rust
use std::sync::atomic::{fence, AtomicBool, Ordering};

fn consume(ready: &AtomicBool, data: &u64) -> Option<u64> {
    if ready.load(Ordering::Relaxed) {   // cheap check, no ordering
        fence(Ordering::Acquire);        // upgrade only when we'll actually read
        Some(*data)
    } else {
        None
    }
}
```

An acquire fence after a relaxed load that observes a release store gives the same happens-before edge as an acquire load. Fences are useful when one check gates many reads, or when the flag is read in a loop and the ordering is only needed once.

### 6. Testing with loom

`loom` runs a test under every legal interleaving and every reordering the memory model permits:

```rust
#[cfg(loom)]
use loom::{sync::atomic::{AtomicBool, AtomicU64, Ordering::*}, thread};

#[cfg(loom)]
#[test]
fn message_passing() {
    loom::model(|| {
        let data = loom::sync::Arc::new(AtomicU64::new(0));
        let ready = loom::sync::Arc::new(AtomicBool::new(false));
        let (d, r) = (data.clone(), ready.clone());
        let t = thread::spawn(move || {
            d.store(42, Relaxed);
            r.store(true, Relaxed);   // BUG: should be Release
        });
        if ready.load(Acquire) {
            assert_eq!(data.load(Relaxed), 42);
        }
        t.join().unwrap();
    });
}
```

```bash
RUSTFLAGS="--cfg loom" cargo test --release --test message_passing
```

```text
---- message_passing stdout ----
thread 'message_passing' (31375576) panicked at tests/message_passing.rs:16:13:
assertion `left == right` failed
  left: 0
 right: 42
```

Fix the store to `Release` and loom explores every schedule without a failure. Code under test must use `loom`'s types under `cfg(loom)` (a small `sync` shim module re-exporting either `std` or `loom` types is the usual pattern), add loom only for that cfg (`[target.'cfg(loom)'.dev-dependencies] loom = "0.7"`), and declare the cfg in `Cargo.toml`: `[lints.rust] unexpected_cfgs = { level = "warn", check-cfg = ['cfg(loom)'] }`. (The number after the thread name is a thread ID and differs per run.)

---

## Pitfalls

- **"x86 is strongly ordered, so Relaxed is fine."** The compiler reorders too, and ARM (Apple Silicon, phones, Graviton) is weakly ordered. Write to the Rust/C++ model, not to a CPU.
- **Acquire on the wrong side.** Release goes on the store that *publishes*, Acquire on the load that *consumes*; a Release load doesn't exist (it panics at runtime).
- **Load-then-store races.** `if a.load() == 0 { a.store(1) }` is two operations; another thread can slip between them. Use `compare_exchange` or `fetch_*`.
- **SeqCst as a cargo cult.** It isn't "more correct" for message passing; it is only necessary for store-buffering patterns. It is, however, a reasonable default while prototyping.
- **ABA in lock-free structures.** CAS succeeding doesn't mean nothing happened in between; use tagged pointers or epoch-based reclamation (`crossbeam-epoch`).

---

## See also

- [Threads & channels](/languages/rust/basics/concurrency/01-threads-and-channels) and [Shared state: Mutex & atomics](/languages/rust/basics/concurrency/02-shared-state-mutex-and-atomics)
- [Unsafe Rust](./05-unsafe-rust) — `UnsafeCell` and `unsafe impl Sync`
- [Async Internals](./07-async-internals-pin-and-futures) — wakers are built from these primitives
- [Bridging async and UI threads](/languages/rust/tokio/02-bridging-async-and-ui-threads)

---

Next: [no_std & Embedded Basics](./12-no-std-and-embedded-basics)
