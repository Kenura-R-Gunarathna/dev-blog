---
title: "NumPy Random Numbers & Performance"
date: 2026-12-02
description: "Reproducible randomness with default_rng, shuffling and manual train/test splits, plus memory layout, dtype choice and vectorisation tips for fast NumPy code."
tags: [python, numpy, random, performance, advanced]
lang: python
topic: numpy
---

# NumPy Random Numbers & Performance

Randomness drives train/test splits, weight initialisation, bootstrap samples and synthetic data. Performance matters once arrays reach millions of elements. Both come down to a few habits.

---

## The modern random API

```python
import numpy as np

rng = np.random.default_rng(42)          # seeded Generator -> reproducible

rng.random(3)                            # uniform [0, 1)
rng.normal(loc=0, scale=1, size=(2, 3))  # Gaussian
rng.integers(0, 10, size=5)              # ints in [0, 10)
rng.choice(["setosa", "versicolor", "virginica"], size=4)
rng.permutation(10)                      # shuffled 0..9
```

Prefer `default_rng(seed)` over the legacy global `np.random.seed(...)`: each generator is independent, so one library cannot change another's stream.

---

## A manual train/test split

This is what `train_test_split(..., shuffle=True, random_state=42)` does conceptually:

```python
def split(X, y, test_size=0.2, seed=42):
    rng = np.random.default_rng(seed)
    idx = rng.permutation(len(X))
    n_test = int(round(test_size * len(X)))
    test, train = idx[:n_test], idx[n_test:]
    return X[train], X[test], y[train], y[test]

from sklearn.datasets import load_diabetes
X, y = load_diabetes(return_X_y=True)
X_tr, X_te, y_tr, y_te = split(X, y)
print(X_tr.shape, X_te.shape)
```

```text
(354, 10) (88, 10)
```

(scikit-learn rounds the test size up, giving 353 / 89 for the same data, which is what the DNN regression used.)

## Bootstrap samples

Random forests train each tree on a sample drawn **with replacement**. About $1 - 1/e \approx 63.2\%$ of the unique rows end up in each bootstrap sample:

```python
n = 105
rng = np.random.default_rng(0)
boot = rng.integers(0, n, size=n)          # indices with replacement
print(len(np.unique(boot)) / n)            # close to 0.632
oob = np.setdiff1d(np.arange(n), boot)     # out-of-bag rows
```

## Synthetic data for experiments

```python
x = rng.uniform(0, 10, 200)
y = 3 * x + 5 + rng.normal(0, 2, 200)      # linear signal + noise
```

---

## Performance habits

### 1. Vectorise, then measure

```python
import timeit
z = np.linspace(-8, 8, 1_000_000)
loop = timeit.timeit(lambda: [1 / (1 + np.exp(-v)) for v in z[:10_000]], number=1)
vec  = timeit.timeit(lambda: 1 / (1 + np.exp(-z)), number=1)
```

The vectorised version handles 100 times more data in a fraction of the time. In Jupyter use `%timeit`.

### 2. Choose the dtype deliberately

```python
X64 = np.zeros((1_000_000, 10))
X32 = X64.astype(np.float32)
print(X64.nbytes / 1e6, X32.nbytes / 1e6)   # 80.0 MB vs 40.0 MB
```

Neural networks train in `float32`; Keras converts `float64` input automatically, but converting once yourself avoids repeated copies.

### 3. Work in place when memory is tight

```python
X -= X.mean(axis=0)            # no temporary array for the result
np.multiply(X, 2, out=X)       # explicit output buffer
```

### 4. Memory layout

Arrays are row-major (C order) by default, so iterating or reducing over rows of a row-major matrix is cache-friendly. `X.T` is a view in Fortran order; call `np.ascontiguousarray(X.T)` if a hot loop or C extension needs contiguous rows. Check with `X.flags["C_CONTIGUOUS"]`.

### 5. Avoid growing arrays in loops

```python
# slow: O(n^2) copying
out = np.array([])
for v in range(1000):
    out = np.append(out, v)
# fast: preallocate or collect in a list, convert once
out = np.empty(1000)
for i in range(1000):
    out[i] = i
```

---

## Pitfalls

- **Unseeded randomness** makes results (split, CV folds, forest) unreproducible — always pass a seed when reporting numbers.
- **Reusing one seed for everything** correlates "independent" draws; spawn child generators with `rng.spawn(n)` when needed.
- **`np.append` in a loop** is quadratic.
- **float32 precision** (about 7 digits) is fine for training, not for accumulating large sums — reduce in float64.

## See also

- [Arrays & dtypes](./01-arrays-and-dtypes)
- [pandas time series & performance](/languages/python/pandas/07-time-series-and-performance)
- [scikit-learn](/languages/python/scikit-learn/)
