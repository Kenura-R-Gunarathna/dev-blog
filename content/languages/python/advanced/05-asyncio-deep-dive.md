---
title: "asyncio Deep Dive"
date: 2026-12-02
description: "The event loop, coroutines vs tasks, gather vs TaskGroup, cancellation and timeouts, async iterators and context managers, and to_thread for blocking code."
tags: [python, advanced, asyncio]
lang: python
topic: advanced
---

# asyncio Deep Dive

`asyncio` runs many I/O-bound operations **concurrently on a single thread**. An **event loop** owns a queue of ready callbacks; coroutines run until they hit an `await` on something not yet ready, then *yield control* back to the loop, which resumes whichever coroutine's I/O has completed. Nothing runs in parallel — the win is that waiting on the network costs nothing. For CPU-bound work see [Concurrency: GIL, threads & processes](./06-concurrency-gil-threads-processes).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>asyncio.run(main())</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>task = asyncio.create_task(coro())</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>async with asyncio.TaskGroup() as tg: tg.create_task(coro())</code><span class="syntax-num">(3)</span><span class="std-badge">since 3.11</span></div>
  <div class="syntax-row"><code>async with asyncio.timeout(seconds): ...</code><span class="syntax-num">(4)</span><span class="std-badge">since 3.11</span></div>
  <div class="syntax-row"><code>await asyncio.to_thread(blocking_fn, *args)</code><span class="syntax-num">(5)</span><span class="std-badge">since 3.9</span></div>
  <div class="syntax-row"><code>async for x in aiter_obj: ...</code> / <code>async with acm as r: ...</code><span class="syntax-num">(6)</span></div>
</div>

1. Creates a fresh event loop, runs `main()` to completion, then closes the loop. Call it **once**, at the program's entry point.
2. Schedules a coroutine to run **concurrently** as a `Task`; returns immediately.
3. **Structured concurrency**: the block waits for all child tasks; if one fails, the rest are cancelled and errors are raised as an `ExceptionGroup`.
4. Cancels the enclosed work and raises `TimeoutError` if it takes longer than `seconds`.
5. Runs a blocking function in the default thread pool without freezing the loop.
6. Async iteration (`__aiter__`/`__anext__`) and async context managers (`__aenter__`/`__aexit__`).

---

## Explanation

- A **coroutine** (`async def f(): ...; f()`) is just a paused computation. Awaiting it runs it *inline* — sequentially.
- A **Task** wraps a coroutine and registers it with the loop so it makes progress while you do other things. Concurrency only happens with tasks (`create_task`, `gather`, `TaskGroup`).
- **Cancellation** is cooperative: `task.cancel()` raises `CancelledError` *inside* the task at its next `await`. `finally` blocks and `async with` exits still run.
- **Blocking calls** (`time.sleep`, `requests.get`, heavy CPU loops) freeze *every* task, because the loop can't regain control until the function returns.

| | `asyncio.gather` | `asyncio.TaskGroup` |
| --- | --- | --- |
| On first error | raises it, **others keep running** (orphaned) | cancels siblings, waits, raises `ExceptionGroup` |
| Partial results | `return_exceptions=True` | collect per-task with `try` inside each |
| Recommended | legacy / simple fan-out | **default for new code** |

---

## Examples

### 1. Coroutines run sequentially, tasks run concurrently

```python
import asyncio, time

async def fetch(name: str, delay: float) -> str:
    await asyncio.sleep(delay)          # stands in for network I/O
    return f"{name} done"

async def main():
    t0 = time.perf_counter()
    await fetch("a", 0.2); await fetch("b", 0.2)
    print(f"sequential: {time.perf_counter() - t0:.1f}s")

    t0 = time.perf_counter()
    ta = asyncio.create_task(fetch("a", 0.2))
    tb = asyncio.create_task(fetch("b", 0.2))
    print(await ta, await tb, f"concurrent: {time.perf_counter() - t0:.1f}s")

asyncio.run(main())
```

Output:

```text
sequential: 0.4s
a done b done concurrent: 0.2s
```

### 2. `TaskGroup` vs `gather` on failure

```python
import asyncio

async def job(n: int) -> int:
    try:
        await asyncio.sleep(n * 0.1)
        if n == 2:
            raise ValueError(f"job {n} failed")
        return n
    except asyncio.CancelledError:
        print(f"  job {n} cancelled")
        raise                                   # always re-raise CancelledError

async def main():
    print("gather(return_exceptions=True):")
    print(" ", await asyncio.gather(*(job(n) for n in (1, 2, 3)), return_exceptions=True))

    print("TaskGroup:")
    try:
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(job(n)) for n in (1, 2, 3)]
    except* ValueError as eg:
        print("  caught:", [str(e) for e in eg.exceptions])
    print("  first task result:", tasks[0].result())

asyncio.run(main())
```

Output:

```text
gather(return_exceptions=True):
  [1, ValueError('job 2 failed'), 3]
TaskGroup:
  job 3 cancelled
  caught: ['job 2 failed']
  first task result: 1
```

`except*` <span class="std-badge">since 3.11</span> matches inside an `ExceptionGroup` — see [Exceptions](../basics/05-exceptions-and-testing).

### 3. Timeouts and cleanup

```python
import asyncio

async def slow_query():
    try:
        await asyncio.sleep(10)
    finally:
        print("connection released")     # runs on cancellation too

async def main():
    try:
        async with asyncio.timeout(0.1):
            await slow_query()
    except TimeoutError:
        print("query timed out")

    # wait_for is the older single-awaitable form
    try:
        await asyncio.wait_for(asyncio.sleep(10), timeout=0.1)
    except TimeoutError:
        print("wait_for timed out")

asyncio.run(main())
```

Output:

```text
connection released
query timed out
wait_for timed out
```

Since 3.11, `asyncio.TimeoutError` is an alias of the built-in `TimeoutError`.

### 4. Async iterators, generators and context managers

```python
import asyncio
from contextlib import asynccontextmanager

async def ticker(n: int):                    # async generator
    for i in range(n):
        await asyncio.sleep(0.01)
        yield i

@asynccontextmanager
async def session(name: str):
    print(f"open {name}")
    try:
        yield name.upper()
    finally:
        print(f"close {name}")

async def main():
    async with session("db") as s:
        squares = [i * i async for i in ticker(4)]   # async comprehension
        print(s, squares)

asyncio.run(main())
```

Output:

```text
open db
DB [0, 1, 4, 9]
close db
```

### 5. Keeping blocking code off the loop

```python
import asyncio, time

def blocking_io(n: int) -> str:
    time.sleep(0.2)                         # e.g. a sync DB driver or requests.get
    return f"result {n}"

async def heartbeat():
    for _ in range(3):
        print("tick")
        await asyncio.sleep(0.05)

async def main():
    t0 = time.perf_counter()
    async with asyncio.TaskGroup() as tg:
        tg.create_task(heartbeat())
        results = [tg.create_task(asyncio.to_thread(blocking_io, n)) for n in range(3)]
    print([r.result() for r in results], f"{time.perf_counter() - t0:.1f}s")

asyncio.run(main())
```

Output:

```text
tick
tick
tick
['result 0', 'result 1', 'result 2'] 0.2s
```

Had `blocking_io` been called directly, the heartbeat would stall and the total would be 0.6s.

### 6. Bounding concurrency with a semaphore

```python
import asyncio

async def download(url: str, limit: asyncio.Semaphore, active: list[int]) -> None:
    async with limit:
        active[0] += 1
        active[1] = max(active[1], active[0])
        await asyncio.sleep(0.05)
        active[0] -= 1

async def main():
    limit, active = asyncio.Semaphore(3), [0, 0]
    async with asyncio.TaskGroup() as tg:
        for i in range(10):
            tg.create_task(download(f"https://example.com/{i}", limit, active))
    print("peak concurrency:", active[1])

asyncio.run(main())
```

Output:

```text
peak concurrency: 3
```

---

## Pitfalls

- **Fire-and-forget tasks can vanish.** The loop keeps only weak references to tasks; keep a reference (a set, or a `TaskGroup`) or the task may be garbage-collected mid-flight.
- **Swallowing `CancelledError`** (`except Exception` is fine, but bare `except:` or `except BaseException:` without re-raise) breaks timeouts and `TaskGroup` shutdown.
- **Calling `asyncio.run` inside a running loop** (e.g. Jupyter) raises `RuntimeError`; just `await` there.
- **Forgetting `await`.** `fetch("a")` without `await` creates a coroutine that never runs — Python warns `coroutine ... was never awaited`.
- **CPU-heavy code still blocks.** `to_thread` helps only when the function releases the GIL (I/O, many C extensions). For pure-Python CPU work use a `ProcessPoolExecutor` via `loop.run_in_executor`.

---

## See also

- [Concurrency: GIL, threads & processes](./06-concurrency-gil-threads-processes)
- [Iterators, generators & itertools](./10-iterators-generators-and-itertools-advanced) — the generator machinery coroutines grew out of
- [Python docs: asyncio](https://docs.python.org/3/library/asyncio.html) · [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html)

---

Next: [Concurrency: GIL, threads & processes →](./06-concurrency-gil-threads-processes)
