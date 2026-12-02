---
title: "Performance & Profiling"
date: 2026-12-02
description: "Measure with timeit, cProfile, snakeviz, py-spy and line_profiler, then speed up with better algorithms, built-ins, caching, NumPy vectorisation, or native code."
tags: [python, advanced, performance]
lang: python
topic: advanced
---

# Performance & Profiling

The rule is **measure, then optimise the hot spot**. Most Python programs spend 90 % of their time in a few lines, and the biggest wins nearly always come from a better algorithm or from moving a loop into C (built-ins, NumPy) — not from micro-tweaks. This page walks the toolchain from "how long does this snippet take?" to "which line of my production service is burning CPU?".

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>python -m timeit -s "setup" "stmt"</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>python -m cProfile -o out.prof app.py</code> · <code>snakeviz out.prof</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>py-spy top --pid 1234</code> · <code>py-spy record -o flame.svg -- python app.py</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>kernprof -l -v script.py</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>@functools.cache</code> · <code>@functools.lru_cache(maxsize=n)</code><span class="syntax-num">(5)</span></div>
</div>

1. Micro-benchmark a statement; runs it many times and reports the best loop.
2. Deterministic function-level profiler (stdlib) → interactive icicle chart in the browser (`uv tool install snakeviz`).
3. Sampling profiler written in Rust — attaches to a **running** process with negligible overhead, no code changes (`uv tool install py-spy`; may need `sudo` on macOS).
4. Line-by-line timings for functions decorated with `@profile` (`uv add --dev line_profiler`).
5. Memoise pure functions.

---

## Explanation

| Tool | Granularity | Overhead | Use when |
| --- | --- | --- | --- |
| `timeit` | one statement | — | comparing two implementations |
| `cProfile` | function | 1.5–2× | finding which function is hot |
| `py-spy` | function/line (sampled) | ~0 | production, or hung processes (`py-spy dump`) |
| `line_profiler` | line | high | drilling into one hot function |
| `tracemalloc` / `memray` | allocation | medium | memory, see [Memory management](./07-memory-management-and-gc) |

**Optimisation ladder** — stop at the first rung that's fast enough:

1. **Algorithm & data structure** — `set` membership is O(1), `list` is O(n). This dwarfs everything below.
2. **Do less** — cache (`functools.cache`), hoist work out of loops, stream instead of loading everything.
3. **Push loops into C** — built-ins (`sum`, `max`, `sorted`, `str.join`), comprehensions, `itertools`, `collections.Counter`.
4. **Vectorise** — NumPy / Polars operate on whole arrays in native code.
5. **Upgrade Python** — 3.11 was ~25 % faster than 3.10; 3.13 ships an experimental JIT (`--enable-experimental-jit` build).
6. **Native code** — Cython, or Rust via PyO3 ([C extensions & PyO3](./09-c-extensions-ctypes-cffi-and-pyo3)).

---

## Examples

### 1. `timeit`: list vs set membership

```python
import timeit

setup = "items = list(range(10_000)); s = set(items)"
for stmt in ("9_999 in items", "9_999 in s"):
    t = min(timeit.repeat(stmt, setup, number=1_000, repeat=5))
    print(f"{stmt:<16} {t / 1_000 * 1e6:8.2f} µs per lookup")
```

Output (Apple M-series, 3.13 — numbers vary):

```text
9_999 in items      40.33 µs per lookup
9_999 in s           0.02 µs per lookup
```

Use `min` of several repeats — the minimum is the run least disturbed by other processes.

### 2. `cProfile` to find the hot function

```python
import cProfile, pstats

def slow_unique(words):
    seen = []
    for w in words:
        if w not in seen:          # O(n) list scan inside a loop -> O(n²)
            seen.append(w)
    return seen

def tokenize(n):
    return [f"w{i % 2000}" for i in range(n)]

def main():
    words = tokenize(50_000)
    return len(slow_unique(words))

with cProfile.Profile() as prof:
    main()
pstats.Stats(prof).sort_stats("cumulative").print_stats(4)
```

Output (paths shortened):

```text
         2006 function calls in 0.273 seconds

   Ordered by: cumulative time
   List reduced from 7 to 4 due to restriction <4>

   ncalls  tottime  percall  cumtime  percall filename:lineno(function)
        1    0.000    0.000    0.273    0.273 main.py:13(main)
        1    0.268    0.268    0.268    0.268 main.py:3(slow_unique)
        1    0.005    0.005    0.005    0.005 main.py:10(tokenize)
     2000    0.000    0.000    0.000    0.000 {method 'append' of 'list' objects}
```

`slow_unique` dominates. Replacing it with `list(dict.fromkeys(words))` (order-preserving, O(n)) makes it ~200× faster. For a visual view: `python -m cProfile -o out.prof main.py && snakeviz out.prof`.

### 3. `line_profiler` for a single function

`kernprof` injects `profile` into builtins, so the decorator needs no import.

```python
# norun — run with: kernprof -l -v report.py
@profile
def report(rows):
    total = sum(r["amount"] for r in rows)
    names = sorted({r["name"] for r in rows})
    lines = [f"{n}: {total}" for n in names]
    return "\n".join(lines)

rows = [{"amount": i, "name": f"n{i % 500}"} for i in range(200_000)]
report(rows)
```

```text
Line #      Hits         Time  Per Hit   % Time  Line Contents
==============================================================
     2                                           @profile
     3                                           def report(rows):
     4         1      36092.0  36092.0     81.9      total = sum(r["amount"] for r in rows)
     5         1       7940.0   7940.0     18.0      names = sorted({r["name"] for r in rows})
     6         1         55.0     55.0      0.1      lines = [f"{n}: {total}" for n in names]
     7         1          7.0      7.0      0.0      return "\n".join(lines)
```

Times are in µs. The generator inside `sum` is the hot line — `sum(map(itemgetter("amount"), rows))` or a columnar layout would be the next step.

### 4. Built-ins and comprehensions beat manual loops

```python
import timeit

nums = list(range(1_000_000))

def manual():
    out = 0
    for n in nums:
        if n % 3 == 0:
            out += n * n
    return out

def builtin():
    return sum(n * n for n in nums if n % 3 == 0)

def sliced():
    return sum(n * n for n in nums[::3])        # skip the test entirely

assert manual() == builtin() == sliced()
for fn in (manual, builtin, sliced):
    print(f"{fn.__name__:<8} {min(timeit.repeat(fn, number=5, repeat=3)) / 5 * 1e3:6.1f} ms")
```

Output (numbers vary):

```text
manual     40.4 ms
builtin    38.9 ms
sliced     13.2 ms
```

The generator expression barely beats the loop — the real win came from **doing less work** (rung 2).

### 5. `functools.cache` turns exponential into linear

```python
from functools import cache
import time

def fib_slow(n): return n if n < 2 else fib_slow(n - 1) + fib_slow(n - 2)

@cache
def fib(n): return n if n < 2 else fib(n - 1) + fib(n - 2)

t0 = time.perf_counter(); fib_slow(30); slow = time.perf_counter() - t0
t0 = time.perf_counter(); fib(30);      fast = time.perf_counter() - t0
print(f"uncached {slow:.3f}s, cached {fast * 1e6:.0f} µs, {fib.cache_info()}")
```

Output (numbers vary):

```text
uncached 0.094s, cached 21 µs, CacheInfo(hits=28, misses=31, maxsize=None, currsize=31)
```

### 6. NumPy vectorisation

```python
# norun — needs numpy: uv run --with numpy main.py
import numpy as np, time

xs = list(range(2_000_000))
t0 = time.perf_counter(); py = sum(x * x for x in xs); t_py = time.perf_counter() - t0

arr = np.arange(2_000_000, dtype=np.int64)
t0 = time.perf_counter(); vec = int((arr * arr).sum()); t_np = time.perf_counter() - t0

assert py == vec
print(f"pure Python {t_py * 1e3:.0f} ms, NumPy {t_np * 1e3:.1f} ms ({t_py / t_np:.0f}x)")
```

```text
pure Python 77 ms, NumPy 4.5 ms (17x)
```

One `arr * arr` runs a tight C loop over contiguous memory instead of two million interpreted iterations with boxed ints.

### When to drop to native code

Reach for Cython, Rust (PyO3), or C only when the profile shows a **pure-Python, CPU-bound inner loop** that can't be vectorised (custom parsers, graph walks, simulations with branching). Expect 10–100× on those loops. Moving the whole program is rarely worth it — wrap just the kernel. See [C extensions, ctypes, cffi & PyO3](./09-c-extensions-ctypes-cffi-and-pyo3).

---

## Pitfalls

- **Profiling the wrong thing.** Benchmarks on tiny inputs or a cold cache mislead. Profile with realistic data, ideally in production with `py-spy`.
- **cProfile overhead skews small functions.** Functions called millions of times look worse than they are; confirm with `timeit` or a sampler.
- **`@cache` on unbounded inputs is a memory leak.** Use `lru_cache(maxsize=...)` and only cache pure functions with hashable arguments.
- **Premature micro-optimisation** — local-variable aliasing tricks save nanoseconds and cost readability. Fix O(n²) first.
- **Watch for silent overflow.** NumPy integers are fixed-width: the sum of squares up to 5 million overflows `int64` without an error, while Python ints never overflow.
- **NumPy element-by-element loops are slower than lists.** Indexing `arr[i]` in a Python loop boxes each element; vectorise or don't use NumPy.

---

## See also

- [Memory management & GC](./07-memory-management-and-gc)
- [Concurrency: GIL, threads & processes](./06-concurrency-gil-threads-processes) — parallelism after single-core optimisation
- [Collections (basics)](../basics/02-strings-and-collections) — choosing `list`/`set`/`dict`
- [py-spy](https://github.com/benfred/py-spy) · [snakeviz](https://jiffyclub.github.io/snakeviz/) · [line_profiler](https://github.com/pyutils/line_profiler)

---

Next: [C extensions, ctypes, cffi & PyO3 →](./09-c-extensions-ctypes-cffi-and-pyo3)
