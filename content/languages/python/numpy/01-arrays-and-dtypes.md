---
title: "NumPy Arrays & dtypes"
date: 2026-12-02
description: "Creating NumPy arrays, understanding shape, ndim and dtype, reshaping, and generating ranges with arange and linspace."
tags: [python, numpy, arrays, basics]
lang: python
topic: numpy
---

# NumPy Arrays & dtypes

An `ndarray` is a grid of values that all share **one dtype** (e.g. `float64`) and have a **shape** (a tuple of lengths per axis). Machine-learning code treats a dataset as a 2-D array `X` of shape `(n_samples, n_features)` and a 1-D target `y` of shape `(n_samples,)`.

---

## Creating arrays

```python
import numpy as np

a = np.array([1, 2, 3])                 # from a list -> int64
b = np.array([[1.0, 2.0], [3.0, 4.0]])  # 2-D -> float64
z = np.zeros((3, 4))                     # 3x4 of 0.0
o = np.ones(5, dtype=np.int32)           # explicit dtype
e = np.eye(3)                            # identity matrix
r = np.arange(0, 10, 2)                  # [0 2 4 6 8] (stop excluded)
l = np.linspace(-8, 8, 500)              # 500 evenly spaced points, both ends included

print(b.shape, b.ndim, b.dtype, b.size, b.itemsize)
```

```text
(2, 2) 2 float64 4 8
```

`arange` takes a **step**; `linspace` takes a **count**. Use `linspace` for plotting smooth curves, because floating-point steps in `arange` can produce an off-by-one length.

### Example: points for a sigmoid curve

```python
z = np.linspace(-8, 8, 500)
sigma = 1 / (1 + np.exp(-z))     # element-wise, no loop
print(sigma[[0, 250, -1]].round(4))
```

```text
[0.0003 0.5008 0.9997]
```

---

## dtypes

| dtype | Meaning | Typical use |
|---|---|---|
| `float64` | 64-bit float (default) | features, targets, weights |
| `float32` | 32-bit float | neural-network tensors (half the memory) |
| `int64` | 64-bit integer | counts, labels |
| `bool` | True/False | masks |
| `object` | Python objects | mixed data (slow, avoid) |

```python
x = np.array([1, 2, 3])
print(x.dtype)                 # int64
print((x / 2).dtype)           # float64 -- true division upcasts
xf = x.astype(np.float32)      # explicit conversion (copies)
print(xf.dtype, xf.nbytes)     # float32 12
```

Mixing types upcasts to the "widest" one: `int` + `float` gives `float`. Mixing numbers and strings gives a string or object array — a sign that a CSV column was not parsed as numeric.

---

## Reshaping

```python
X = np.arange(10).reshape((5, 2))   # 5 samples, 2 features
print(X)
print(X.reshape(-1))                # flatten: -1 means "infer"
print(X.T.shape)                    # transpose -> (2, 5)
col = np.arange(5).reshape(-1, 1)   # column vector (5, 1) for a single-feature X
```

```text
[[0 1]
 [2 3]
 [4 5]
 [6 7]
 [8 9]]
[0 1 2 3 4 5 6 7 8 9]
(2, 5)
```

This exact array was the toy example used to explain `train_test_split`: `X, y = np.arange(10).reshape((5, 2)), range(5)`.

scikit-learn requires `X` to be **2-D**. A single feature stored as shape `(n,)` must become `(n, 1)` with `reshape(-1, 1)`. Keras `model.predict` returns shape `(n, 1)` for one output neuron, so `.flatten()` turns it back to `(n,)` before plotting against `y_test`.

---

## Stacking

```python
a = np.array([[1, 2], [3, 4]])
b = np.array([[5], [6]])
print(np.hstack([a, b]))       # side by side -> (2, 3)
print(np.vstack([a, a]).shape) # on top -> (4, 2)
print(np.concatenate([a, a], axis=1).shape)  # (2, 4)
```

The Boston Housing raw file (CMU StatLib) stores each record over **two lines**: 11 values then 3 values. Even rows hold the first 11 columns, odd rows hold the last 2 features plus the target. `hstack` glues them back together:

```python
import pandas as pd

raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston",
                  sep=r"\s+", skiprows=22, header=None)
data = np.hstack([raw.values[::2, :], raw.values[1::2, :2]])
target = raw.values[1::2, 2]
print(data.shape, target.shape)
```

```text
(506, 13) (506,)
```

---

## Pitfalls

- **Shape `(n,)` vs `(n, 1)`** — they broadcast very differently (`(n,) - (n, 1)` gives an `(n, n)` matrix). Check `.shape` whenever a result looks too big.
- **Integer arrays truncate on assignment** — `a = np.array([1, 2]); a[0] = 0.9` stores `0`.
- **`arange` with float steps** can include or miss the end point; prefer `linspace`.
- **`object` dtype** kills performance and breaks maths; convert with `astype(float)` after cleaning.

## See also

- [Indexing & slicing](./02-indexing-and-slicing)
- [Broadcasting & vectorisation](./03-broadcasting-and-vectorisation)
- [pandas Series & DataFrames](/languages/python/pandas/01-series-and-dataframes)
