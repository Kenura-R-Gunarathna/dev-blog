---
title: "pandas Series & DataFrames"
date: 2026-12-02
description: "Building Series and DataFrames from lists, dicts and NumPy arrays, working with the index and dtypes, adding and dropping columns, and converting back to NumPy for scikit-learn."
tags: [python, pandas, dataframe, basics]
lang: python
topic: pandas
---

# pandas Series & DataFrames

A **`Series`** is a 1-D array with an index (row labels). A **`DataFrame`** is a dictionary of Series that share one index. Column operations are vectorised NumPy operations underneath, but aligned by label.

---

## Series

```python
import pandas as pd

coefs = pd.Series([-0.92, 0.55, 0.08], index=["CRIM", "ZN", "INDUS"], name="ridge")
print(coefs)
print(coefs["ZN"], coefs.idxmax(), coefs.abs().sort_values())
```

```text
CRIM    -0.92
ZN       0.55
INDUS    0.08
Name: ridge, dtype: float64
0.55 ZN ...
```

The regularisation notebooks wrapped `model.coef_` like this — `pd.Series(ridge_model.coef_, index=X.columns)` — so every coefficient carries its feature name for printing and plotting.

### Alignment by label

```python
a = pd.Series([1, 2, 3], index=["x", "y", "z"])
b = pd.Series([10, 20], index=["y", "z"])
print(a + b)     # x -> NaN, y -> 12, z -> 23
```

Arithmetic matches labels, not positions; non-matching labels become `NaN`.

---

## DataFrame construction

```python
import numpy as np
from sklearn.datasets import load_iris

iris = load_iris()
df = pd.DataFrame(iris.data, columns=iris.feature_names)        # from a 2-D array
df["species"] = [iris.target_names[i] for i in iris.target]    # add a column
print(df.shape)          # (150, 5)
print(df.columns.tolist())
```

Other constructors:

```python
pd.DataFrame({"alpha": [0.01, 0.1], "mse": [24.29, 24.29]})        # dict of columns
pd.DataFrame([{"alpha": 0.01, "mse": 24.29}, {"alpha": 0.1, "mse": 24.29}])  # list of row dicts
```

The list-of-dicts form is the natural way to record experiments in a loop: append one dict per run, then build the DataFrame once.

```python
rows = []
for a in [0.01, 0.02, 0.05]:
    rows.append({"alpha": a, "mse": round(24.29 + a, 4)})   # placeholder metric
results = pd.DataFrame(rows)
```

### From a dict of dicts

The linear-regression notebook evaluated each `test_size` with a function returning a dict, then transposed:

```python
results = {s: evaluate(s) for s in [0.1, 0.2, 0.3]}       # evaluate returns a dict of metrics
df_all = pd.DataFrame(results).T.rename_axis("test_size").reset_index()
```

`.T` makes each split a row; `rename_axis` + `reset_index` turns the index into a normal column.

---

## Index basics

```python
df = df.set_index("species", drop=False)   # use a column as the index
df = df.reset_index(drop=True)             # back to 0..n-1
df.index.name                              # name shown above the index
```

Most ML work keeps a default `RangeIndex`. `train_test_split` on a DataFrame preserves the original row labels in the split pieces, which helps trace which samples ended up in the test set.

---

## Columns and dtypes

```python
df.dtypes                      # one dtype per column
df = df.rename(columns={"petal length (cm)": "petal_length"})
df = df.drop(columns=["species"])          # drop returns a new frame
df["ratio"] = df["petal_length"] / df["petal width (cm)"]
df = df.astype({"ratio": "float32"})
```

Since pandas 3, text columns default to a dedicated string dtype (displayed as `str` in `info()`), rather than generic `object`.

---

## Back to NumPy

```python
X = df.drop(columns=["ratio"]).to_numpy()   # ndarray, shape (150, 4)
y = iris.target
```

scikit-learn accepts DataFrames directly and remembers `feature_names_in_`, so converting is optional. Keras prefers plain float arrays: `df.to_numpy(dtype="float32")`.

---

## Pitfalls

- **Chained assignment** like `df[df.a > 0]["b"] = 1` may not modify `df`. Use `df.loc[df.a > 0, "b"] = 1`.
- **Methods return new objects** — `df.drop(...)` does nothing unless you assign the result.
- **Index misalignment** after filtering: adding a Series with a different index introduces `NaN`. Use `.to_numpy()` or `reset_index(drop=True)` when you want positional maths.

## See also

- [Loading & inspecting](./02-loading-and-inspecting)
- [NumPy arrays & dtypes](/languages/python/numpy/01-arrays-and-dtypes)
