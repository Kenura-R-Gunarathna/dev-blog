---
title: "NumPy: Getting Started & Installation"
date: 2026-12-02
description: "What NumPy is, how to install it with uv or pixi, how to verify the install, and a learning path from arrays to fast linear algebra."
tags: [python, numpy, data-science, machine-learning]
lang: python
topic: numpy
---

# NumPy: Getting Started & Installation

**NumPy** is the array library that everything else in the Python data stack is built on. pandas columns, scikit-learn feature matrices, Matplotlib plot data and TensorFlow tensors all start out as (or convert to) a NumPy `ndarray`: a fixed-type, contiguous block of memory with a shape.

| Property | Value |
|---|---|
| **Core object** | `numpy.ndarray` (N-dimensional, homogeneous dtype) |
| **Why it is fast** | Loops run in compiled C over contiguous memory, not in the Python interpreter |
| **Import convention** | `import numpy as np` |
| **Used by** | pandas, scikit-learn, Matplotlib, seaborn, TensorFlow |

---

## Install

::: code-group

```bash [uv]
uv init ml-notes && cd ml-notes
uv add numpy
```

```bash [pixi (conda-forge)]
pixi init ml-notes && cd ml-notes
pixi add numpy
```

```bash [pip]
python -m pip install numpy
```

:::

The coursework environment was a pixi workspace with `numpy`, `pandas`, `matplotlib`, `scikit-learn` and `jupyterlab` from conda-forge. For a single command that reproduces it:

```bash
pixi add numpy pandas matplotlib scikit-learn jupyterlab
# or
uv add numpy pandas matplotlib scikit-learn jupyterlab
```

## Verify

```python
import numpy as np

print(np.__version__)
a = np.arange(6).reshape(2, 3)
print(a, a.dtype, a.shape)
print(a @ a.T)          # matrix product works -> BLAS is linked
```

```text
[[0 1 2]
 [3 4 5]] int64 (2, 3)
[[ 5 14]
 [14 50]]
```

---

## Learning path

| # | Page | You learn |
|---|---|---|
| 1 | [Arrays & dtypes](./01-arrays-and-dtypes) | Creating arrays, shapes, `dtype`, `reshape`, `linspace` |
| 2 | [Indexing & slicing](./02-indexing-and-slicing) | Strided slices, boolean masks, fancy indexing, views vs copies |
| 3 | [Broadcasting & vectorisation](./03-broadcasting-and-vectorisation) | Ufuncs, axis reductions, broadcasting rules, replacing loops |
| 4 | [Linear algebra & polyfit](./04-linear-algebra-and-polyfit) | `@`, `solve`, `lstsq`, OLS closed form, `polyfit`/`polyval` |
| 5 | [Random numbers & performance](./05-random-and-performance) | `default_rng`, reproducible shuffles, memory layout, speed tips |

## Where it appeared in the coursework

- **Reshaping raw data** — the Boston Housing file stores each record over two lines; `np.hstack` of even and odd rows rebuilt the 506 × 13 feature matrix.
- **Theory plots** — `np.linspace` + `np.exp` drew the sigmoid and the cross-entropy loss as a function of $z$.
- **Curve fitting** — `np.polyfit` / `np.polyval` compared linear and quadratic fits (with RMSE) for strongly correlated Auto MPG column pairs.
- **Metrics** — `np.sqrt(mse)` for RMSE, `.mean()` / `.std()` over cross-validation folds.

## See also

- [pandas](/languages/python/pandas/) — labelled tables built on NumPy arrays
- [Matplotlib](/languages/python/matplotlib/) — plotting NumPy data
- [scikit-learn](/languages/python/scikit-learn/) — models that consume `ndarray` features
- [Machine learning concepts](/topics/machine-learning/)
- [Course hub](/projects/ml-neural-computation-coursework/)
