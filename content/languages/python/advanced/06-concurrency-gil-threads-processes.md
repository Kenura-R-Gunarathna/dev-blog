---
title: "Concurrency: GIL, Threads & Processes"
date: 2026-12-02
description: "What the GIL actually locks, threads for I/O, processes and concurrent.futures for CPU work, shared memory, the 3.13 free-threaded build, and how to choose."
tags: [python, advanced, concurrency]
lang: python
topic: advanced
---

# Concurrency: GIL, Threads & Processes

CPython has three ways to do more than one thing at a time: **asyncio** (one thread, cooperative), **threads** (OS threads, preemptive, sharing memory), and **processes** (separate interpreters, separate memory). Which one helps depends on the **Global Interpreter Lock** and on whether your work is waiting (I/O-bound) or computing (CPU-bound).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>with ThreadPoolExecutor(max_workers=n) as pool: pool.map(fn, items)</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>with ProcessPoolExecutor() as pool: pool.submit(fn, arg).result()</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>for fut in as_completed(futures): fut.result()</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>shm = shared_memory.SharedMemory(create=True, size=n)</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>python3.13t -X gil=0 app.py</code><span class="syntax-num">(5)</span><span class="std-badge">since 3.13 (experimental)</span></div>
</div>

1. Thread pool — results in input order; good for I/O fan-out.
2. Process pool — function and arguments are **pickled** and sent to worker processes.
3. Yields futures as they finish (fastest first) from `concurrent.futures`.
4. A raw shared buffer that several processes can map without copying (`multiprocessing.shared_memory`).
5. Runs the free-threaded (no-GIL) build. Also `PYTHON_GIL=0`.

---

## Explanation

### What the GIL is

The GIL is a mutex inside CPython that lets **only one thread execute Python bytecode at a time**. It exists because reference counting (see [Memory management](./07-memory-management-and-gc)) isn't thread-safe without it. Consequences:

- **I/O releases the GIL.** `socket.recv`, `file.read`, `time.sleep`, and most C extensions doing heavy work (NumPy, hashlib, zlib) drop it, so threads *do* overlap for I/O and native code.
- **Pure-Python CPU loops don't overlap.** Two threads computing in Python take as long as one (or longer, due to switching).
- **The GIL does not make your code thread-safe.** A thread can be switched out between any two bytecodes, so `counter += 1` (load, add, store) can still race. Use `threading.Lock`.

### Free-threaded CPython <span class="std-badge">3.13 experimental · 3.14 supported</span>

PEP 703 adds a separate build (`python3.13t`) with the GIL disabled. Pure-Python threads then run truly in parallel. Costs: single-threaded code is slower (roughly 5–10 % in 3.14, more in 3.13), and C extensions must be rebuilt and declare support — otherwise the GIL is re-enabled at import with a warning. Check at runtime with `sys._is_gil_enabled()`.

### Choosing

| Workload | Best tool |
| --- | --- |
| Thousands of network calls, async libraries available | [`asyncio`](./05-asyncio-deep-dive) |
| Network/disk I/O with blocking libraries | `ThreadPoolExecutor` |
| CPU-bound pure Python | `ProcessPoolExecutor` (or free-threaded build) |
| CPU-bound numeric | NumPy / native code — already releases the GIL |
| Hot loop you own | [C/Rust extension](./09-c-extensions-ctypes-cffi-and-pyo3) releasing the GIL |

---

## Examples

### 1. Threads help I/O

```python
import time
from concurrent.futures import ThreadPoolExecutor

def fetch(i: int) -> str:
    time.sleep(0.2)            # blocking I/O releases the GIL
    return f"page{i}"

t0 = time.perf_counter()
pages = [fetch(i) for i in range(5)]
print(f"serial:   {time.perf_counter() - t0:.1f}s")

t0 = time.perf_counter()
with ThreadPoolExecutor(max_workers=5) as pool:
    pages = list(pool.map(fetch, range(5)))
print(f"threaded: {time.perf_counter() - t0:.1f}s", pages)
```

Output:

```text
serial:   1.0s
threaded: 0.2s ['page0', 'page1', 'page2', 'page3', 'page4']
```

### 2. Threads don't help CPU — processes do

```python
import time
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor

def burn(n: int) -> int:
    total = 0
    for i in range(n):
        total += i * i
    return total

def timed(label, executor_cls):
    t0 = time.perf_counter()
    with executor_cls(max_workers=4) as pool:
        list(pool.map(burn, [3_000_000] * 4))
    print(f"{label:<8} {time.perf_counter() - t0:.2f}s")

if __name__ == "__main__":          # required: workers re-import this module
    t0 = time.perf_counter()
    for _ in range(4): burn(3_000_000)
    print(f"serial   {time.perf_counter() - t0:.2f}s")
    timed("threads", ThreadPoolExecutor)
    timed("processes", ProcessPoolExecutor)
```

Output (Apple M-series, CPython 3.13 with GIL — numbers vary):

```text
serial   0.50s
threads  0.50s
processes 0.21s
```

### 3. Locks: the GIL doesn't protect your invariants

```python
import threading

class Account:
    def __init__(self) -> None:
        self.balance = 0
        self._lock = threading.Lock()

    def deposit(self, amount: int) -> None:
        with self._lock:                 # read-modify-write must be atomic
            current = self.balance
            self.balance = current + amount

acct = Account()
threads = [threading.Thread(target=lambda: [acct.deposit(1) for _ in range(10_000)])
           for _ in range(8)]
for t in threads: t.start()
for t in threads: t.join()
print(acct.balance)
```

Output:

```text
80000
```

Remove the lock and, especially on the free-threaded build, the total comes out short.

### 4. Collecting results as they finish

```python
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

def work(delay: float) -> float:
    time.sleep(delay)
    if delay == 0.2:
        raise RuntimeError("flaky")
    return delay

with ThreadPoolExecutor() as pool:
    futures = {pool.submit(work, d): d for d in (0.3, 0.1, 0.2)}
    for fut in as_completed(futures):
        try:
            print("done", fut.result())
        except RuntimeError as e:
            print("failed", futures[fut], e)
```

Output:

```text
done 0.1
failed 0.2 flaky
done 0.3
```

### 5. Shared memory between processes

Process pools pickle data both ways. For large buffers, map shared memory instead of copying:

```python
from multiprocessing import Process, shared_memory

def double_in_place(name: str, n: int) -> None:
    shm = shared_memory.SharedMemory(name=name)
    buf = shm.buf.cast("i")              # view as C ints
    for i in range(n):
        buf[i] *= 2
    buf.release(); shm.close()

if __name__ == "__main__":
    data = list(range(5))
    shm = shared_memory.SharedMemory(create=True, size=4 * len(data))
    view = shm.buf.cast("i")
    for i, v in enumerate(data):
        view[i] = v
    p = Process(target=double_in_place, args=(shm.name, len(data)))
    p.start(); p.join()
    print(view[:len(data)].tolist())   # buffer may be rounded up to a page
    view.release(); shm.close(); shm.unlink()   # unlink frees it system-wide
```

Output:

```text
[0, 2, 4, 6, 8]
```

With NumPy, `np.ndarray(shape, dtype, buffer=shm.buf)` gives a zero-copy array view.

### 6. Detecting the free-threaded build

```python
import sys, sysconfig

free_threaded_build = bool(sysconfig.get_config_var("Py_GIL_DISABLED"))
gil_on = sys._is_gil_enabled() if hasattr(sys, "_is_gil_enabled") else True
print(f"{sys.version_info[:2]} free-threaded build: {free_threaded_build}, GIL enabled: {gil_on}")
```

Output:

```text
(3, 13) free-threaded build: False, GIL enabled: True
```

Install the free-threaded variant with `uv python install 3.13t` and the same script prints `True` / `False`; example 2's thread timing then drops close to the process timing.

---

## Pitfalls

- **Missing `if __name__ == "__main__":`** On macOS and Windows, processes *spawn* and re-import your module — without the guard you fork-bomb or get a `RuntimeError`.
- **Unpicklable work.** Lambdas, local functions, open sockets, and locks can't be sent to a `ProcessPoolExecutor`. Use top-level functions and pass plain data.
- **Process start-up and pickling overhead.** Tiny tasks are slower in processes; batch them (`pool.map(fn, items, chunksize=…)`).
- **Thread pools are not unbounded.** `ThreadPoolExecutor` defaults to `min(32, cpu_count + 4)` workers; thousands of concurrent sockets belong in asyncio.
- **Forgetting `unlink()`** on shared memory leaks it until reboot on POSIX.

---

## See also

- [asyncio deep dive](./05-asyncio-deep-dive)
- [Performance & profiling](./08-performance-and-profiling) — measure before parallelising
- [Python docs: concurrent.futures](https://docs.python.org/3/library/concurrent.futures.html) · [Free-threading HOWTO](https://docs.python.org/3/howto/free-threading-python.html)

---

Next: [Memory management & GC →](./07-memory-management-and-gc)
