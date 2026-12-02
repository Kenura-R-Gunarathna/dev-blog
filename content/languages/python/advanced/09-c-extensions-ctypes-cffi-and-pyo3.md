---
title: "C Extensions: ctypes, cffi & PyO3"
date: 2026-12-02
description: "Call native code from Python with ctypes and cffi, write a Rust extension module with PyO3 and maturin, and pick the right approach."
tags: [python, advanced, ffi]
lang: python
topic: advanced
---

# C Extensions: ctypes, cffi & PyO3

When profiling (see [Performance & profiling](./08-performance-and-profiling)) shows a CPU-bound kernel that pure Python can't speed up — or you need an existing native library — you cross the **foreign function interface**. There are two directions: **call into** an existing shared library from Python (`ctypes`, `cffi`), or **build** a native module that imports like any other (`PyO3` for Rust, Cython, or the raw C API).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>lib = ctypes.CDLL("libfoo.so"); lib.f.argtypes = [...]; lib.f.restype = ...</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>ffi = cffi.FFI(); ffi.cdef("C declarations"); lib = ffi.dlopen("libfoo.so")</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>#[pyfunction] fn f(...) -&gt; PyResult&lt;T&gt;</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>maturin develop --release</code> · <code>maturin build --release</code><span class="syntax-num">(4)</span></div>
</div>

1. Stdlib. Load a shared library and **declare** each function's argument and return types by hand.
2. Third-party (`uv add cffi`). Declare functions by pasting C headers; cffi parses them.
3. PyO3 attribute that exposes a Rust function to Python, with automatic argument conversion.
4. Build a PyO3 crate and install it into the active venv, or produce a wheel for distribution.

---

## Explanation

| | `ctypes` | `cffi` | PyO3 + maturin | Cython |
| --- | --- | --- | --- | --- |
| Install | stdlib | `cffi` | Rust toolchain + `maturin` | `cython` + C compiler |
| Declare API | Python objects | C header text | Rust code | `.pyx` with C types |
| Call overhead | high (~µs) | lower (API mode) | low | low |
| Type safety | none — wrong types crash | header-checked | Rust compiler | partial |
| Best for | quick calls into an OS / vendor library | wrapping a C library cleanly | writing new fast code safely | speeding up existing Python code |

Rules of thumb:

- **Calling an existing C library a few times?** `ctypes` — zero dependencies.
- **Wrapping a large C API properly?** `cffi` (or PyO3 with `bindgen` if you also want Rust logic).
- **Writing a new hot kernel?** PyO3. You get memory safety, `cargo` dependencies, easy GIL release, and `maturin` builds wheels for every platform. Popular projects (Pydantic-core, Polars, Ruff, orjson) use it.
- **Every crossing has a cost.** Pass whole arrays/buffers, not one element per call.

---

## Examples

### 1. `ctypes`: calling the system math library

```python
import ctypes, ctypes.util

libm = ctypes.CDLL(ctypes.util.find_library("m"))
libm.cbrt.argtypes = [ctypes.c_double]
libm.cbrt.restype = ctypes.c_double
print(libm.cbrt(27.0))
```

Output:

```text
3.0
```

### 2. `ctypes`: arrays, structs, and in-place mutation

A small C library, compiled with `cc -O2 -shared -fPIC -o libvecmath.dylib vecmath.c` (use `.so` on Linux):

```c
// vecmath.c
#include <stddef.h>

double dot(const double *a, const double *b, size_t n) {
    double s = 0.0;
    for (size_t i = 0; i < n; i++) s += a[i] * b[i];
    return s;
}

typedef struct { double x, y; } Point;
double norm2(Point p) { return p.x * p.x + p.y * p.y; }

void scale(double *xs, size_t n, double k) {
    for (size_t i = 0; i < n; i++) xs[i] *= k;
}
```

```python
# norun — needs libvecmath built next to this file
import ctypes
from pathlib import Path

lib = ctypes.CDLL(str(Path(__file__).with_name("libvecmath.dylib")))

# Declare signatures — without them ctypes assumes int and corrupts doubles.
lib.dot.argtypes = [ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double), ctypes.c_size_t]
lib.dot.restype = ctypes.c_double

class Point(ctypes.Structure):
    _fields_ = [("x", ctypes.c_double), ("y", ctypes.c_double)]

lib.norm2.argtypes = [Point]
lib.norm2.restype = ctypes.c_double
lib.scale.argtypes = [ctypes.POINTER(ctypes.c_double), ctypes.c_size_t, ctypes.c_double]
lib.scale.restype = None

Arr3 = ctypes.c_double * 3
a, b = Arr3(1, 2, 3), Arr3(4, 5, 6)
print("dot:", lib.dot(a, b, 3))
print("norm2:", lib.norm2(Point(3, 4)))
lib.scale(a, 3, 10.0)            # C mutates our buffer in place
print("scaled:", list(a))
```

Output:

```text
dot: 32.0
norm2: 25.0
scaled: [10.0, 20.0, 30.0]
```

### 3. `cffi`: the same library from C declarations

```python
# norun — uv run --with cffi use_cffi.py
from cffi import FFI
from pathlib import Path

ffi = FFI()
ffi.cdef("""
    typedef struct { double x, y; } Point;
    double dot(const double *a, const double *b, size_t n);
    double norm2(Point p);
    void scale(double *xs, size_t n, double k);
""")                                    # paste the header
lib = ffi.dlopen(str(Path(__file__).with_name("libvecmath.dylib")))

a = ffi.new("double[]", [1, 2, 3])      # owned by Python, freed with `a`
b = ffi.new("double[]", [4, 5, 6])
print("dot:", lib.dot(a, b, 3))
print("norm2:", lib.norm2({"x": 3, "y": 4}))
lib.scale(a, 3, 10.0)
print("scaled:", list(a))
```

Output:

```text
dot: 32.0
norm2: 25.0
scaled: [10.0, 20.0, 30.0]
```

This is cffi's **ABI mode** (`dlopen`). Its **API mode** (`ffi.set_source(...)` + `ffi.compile()`) generates a compiled C module, which is faster and catches declaration mistakes at build time.

### 4. PyO3 + maturin: a Rust extension module

Scaffold with `uvx maturin new --bindings pyo3 fastmath`, or write the three files yourself:

```toml
# Cargo.toml
[package]
name = "fastmath"
version = "0.1.0"
edition = "2021"

[lib]
name = "fastmath"
crate-type = ["cdylib"]

[dependencies]
pyo3 = "0.30"
```

```toml
# pyproject.toml
[build-system]
requires = ["maturin>=1.7,<2"]
build-backend = "maturin"

[project]
name = "fastmath"
version = "0.1.0"
requires-python = ">=3.9"

[tool.maturin]
features = ["pyo3/extension-module"]
```

```rust
// src/lib.rs
use pyo3::exceptions::PyValueError;
use pyo3::prelude::*;

/// Dot product of two equal-length lists of floats.
#[pyfunction]
fn dot(a: Vec<f64>, b: Vec<f64>) -> PyResult<f64> {
    if a.len() != b.len() {
        return Err(PyValueError::new_err("length mismatch"));
    }
    Ok(a.iter().zip(&b).map(|(x, y)| x * y).sum())
}

/// Count primes below n, releasing the GIL while computing.
#[pyfunction]
fn count_primes(py: Python<'_>, n: u64) -> u64 {
    py.detach(|| {
        (2..n).filter(|&k| (2..).take_while(|d| d * d <= k).all(|d| k % d != 0)).count() as u64
    })
}

#[pyclass]
struct Counter {
    #[pyo3(get)]
    count: u64,
}

#[pymethods]
impl Counter {
    #[new]
    fn new() -> Self { Counter { count: 0 } }
    fn incr(&mut self, by: u64) { self.count += by; }
}

#[pymodule]
fn fastmath(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(dot, m)?)?;
    m.add_function(wrap_pyfunction!(count_primes, m)?)?;
    m.add_class::<Counter>()?;
    Ok(())
}
```

`py.detach` releases the GIL (it was called `allow_threads` before PyO3 0.26). Build into the venv with `uv pip install maturin && maturin develop --release`, then:

```python
# norun — requires the fastmath module built above
import time, fastmath

print(fastmath.dot([1, 2, 3], [4, 5, 6]))
try:
    fastmath.dot([1], [1, 2])
except ValueError as e:
    print("ValueError:", e)

c = fastmath.Counter()
c.incr(5); c.incr(2)
print("count:", c.count)

def count_primes_py(n):
    return sum(all(k % d for d in range(2, int(k**0.5) + 1)) for k in range(2, n))

for fn in (count_primes_py, fastmath.count_primes):
    t0 = time.perf_counter()
    r = fn(200_000)
    print(f"{fn.__name__:<16} {r} in {time.perf_counter() - t0:.3f}s")
```

Output (Apple M-series, 3.13):

```text
32.0
ValueError: length mismatch
count: 7
count_primes_py  17984 in 0.276s
count_primes     17984 in 0.007s
```

Rust errors returned as `PyErr` become ordinary Python exceptions. To ship, `maturin build --release` produces a wheel, and the `PyO3/maturin-action` GitHub Action builds wheels for Linux, macOS, and Windows — see [Packaging & publishing](./11-packaging-and-publishing). The [Rust section](../../rust/index) covers the language side.

---

## Pitfalls

- **Missing `argtypes`/`restype` in ctypes** silently truncates to `int` — doubles come back as garbage and 64-bit pointers get cut in half. Always declare both.
- **Lifetime bugs.** A ctypes/cffi buffer passed to C must stay referenced in Python as long as C holds the pointer; otherwise it's freed under C's feet.
- **Segfaults kill the interpreter.** There's no exception for a bad pointer. Enable `faulthandler` (`python -X faulthandler`) to at least get a traceback.
- **Conversion cost dominates small calls.** `Vec<f64>` copies the whole list on every call; for big data accept a NumPy array (`numpy` crate) or a buffer and work in place.
- **ABI tags.** A wheel built for `cp313` won't import on 3.12. Use PyO3's `abi3-py39` feature to produce one wheel for all versions ≥ 3.9 (at a small speed cost).

---

## See also

- [Performance & profiling](./08-performance-and-profiling) — prove you need native code first
- [Concurrency: GIL, threads & processes](./06-concurrency-gil-threads-processes) — why releasing the GIL matters
- [ctypes docs](https://docs.python.org/3/library/ctypes.html) · [cffi docs](https://cffi.readthedocs.io/) · [PyO3 guide](https://pyo3.rs/) · [maturin](https://www.maturin.rs/)

---

Next: [Iterators, generators & itertools →](./10-iterators-generators-and-itertools-advanced)
