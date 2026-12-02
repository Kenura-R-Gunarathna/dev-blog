---
title: "NumPy Indexing & Slicing"
date: 2026-12-02
description: "Basic and strided slicing, boolean masks, fancy indexing, and the difference between views and copies in NumPy."
tags: [python, numpy, indexing, basics]
lang: python
topic: numpy
---

# NumPy Indexing & Slicing

Indexing is how you pull rows (samples), columns (features) and subsets (one class, outliers) out of an array without loops.

---

## Basic indexing and slices

Syntax per axis is `start:stop:step`, separated by commas: `X[rows, cols]`.

```python
import numpy as np

X = np.arange(20).reshape(5, 4)
print(X[0])          # first row          -> [0 1 2 3]
print(X[:, 1])       # second column      -> [ 1  5  9 13 17]
print(X[1:3, :2])    # rows 1-2, cols 0-1
print(X[::2])        # every second row
print(X[-1, -1])     # last element       -> 19
```

### Strided slicing in practice

The Boston file alternates two line types. `raw[::2]` takes rows 0, 2, 4, ... and `raw[1::2]` takes rows 1, 3, 5, ...:

```python
first_half  = raw.values[::2, :]     # 11 values per record
second_half = raw.values[1::2, :2]   # last 2 features
target      = raw.values[1::2, 2]    # MEDV column
```

---

## Boolean masks

A comparison returns a `bool` array of the same shape; using it as an index keeps the `True` positions.

```python
from sklearn.datasets import load_iris

iris = load_iris()
X, y = iris.data, iris.target

setosa = X[y == 0]                     # all setosa rows
print(setosa.shape)                    # (50, 4)

long_petals = X[X[:, 2] > 4.95]        # petal length above a tree split threshold
print(len(long_petals))

# combine with & | ~ (and parentheses!)
mask = (X[:, 2] > 2.45) & (X[:, 3] <= 1.55)
print(np.bincount(y[mask]))            # class counts inside that region
```

`(X[:, 2] > 2.45) & (X[:, 3] <= 1.55)` reproduces the region of the iris decision tree that routes most versicolor samples; `np.bincount` counts how many of each class land there.

### Masks for counting

```python
y_test  = np.array([0, 1, 2, 2, 1])
y_pred  = np.array([0, 1, 1, 2, 1])
accuracy = (y_pred == y_test).mean()   # True counts as 1
print(accuracy)                        # 0.8
```

This is exactly how the logistic-regression notebook printed test accuracy: `(y_pred == y_test).mean()`.

---

## Fancy (integer-array) indexing

```python
idx = np.array([0, 250, 499])
z = np.linspace(-8, 8, 500)
print(z[idx])                          # pick specific positions

order = np.argsort(X[:, 2])            # indices that sort by petal length
X_sorted = X[order]
```

`np.argsort` + fancy indexing is the standard way to sort several arrays consistently (e.g. sort `x` and `y_pred` together before drawing a line plot).

---

## Views vs copies

| Operation | Returns |
|---|---|
| Basic slice `a[1:3]`, `a[::2]`, `a.T`, `reshape` (usually) | **view** — shares memory |
| Boolean mask `a[a > 0]`, fancy index `a[[0, 2]]` | **copy** |
| `a.copy()` | copy |

```python
a = np.arange(5)
v = a[1:4]
v[0] = 99
print(a)            # [ 0 99  2  3  4]  -- the original changed!

c = a[a > 2]
c[0] = -1
print(a)            # unchanged: masks copy
```

Check with `np.shares_memory(a, v)`.

---

## Pitfalls

- **`and` / `or` on arrays raise** "truth value is ambiguous" — use `&`, `|`, `~` with parentheses around each comparison.
- **Modifying a slice modifies the source.** Call `.copy()` before editing a sub-array you want to keep separate.
- **Dropping a dimension:** `X[:, 1]` is shape `(n,)`; use `X[:, [1]]` or `X[:, 1:2]` to keep `(n, 1)` for scikit-learn.

## See also

- [Arrays & dtypes](./01-arrays-and-dtypes)
- [Broadcasting & vectorisation](./03-broadcasting-and-vectorisation)
- [pandas selection & filtering](/languages/python/pandas/03-selection-and-filtering)
