---
title: "pandas Selection & Filtering"
date: 2026-12-02
description: "Selecting columns and rows with [], loc and iloc, filtering with boolean masks and query, and splitting numeric from categorical columns with select_dtypes."
tags: [python, pandas, selection, filtering]
lang: python
topic: pandas
---

# pandas Selection & Filtering

Three accessors cover almost everything:

| Accessor | Selects by | Example |
|---|---|---|
| `df["col"]`, `df[["a", "b"]]` | column name(s) | features / target |
| `df.loc[rows, cols]` | **labels** and boolean masks | `df.loc[df.mpg > 30, "weight"]` |
| `df.iloc[rows, cols]` | **integer positions** | `df.iloc[:5, :3]` |

---

## Features and target

```python
from sklearn.datasets import load_iris
import pandas as pd

iris = load_iris(as_frame=True)
df = iris.frame                               # 4 features + "target"

X = df.drop(columns=["target"])               # everything except the target
y = df["target"]                              # Series
```

`df.drop(columns=[target])` / `df[target]` is the pattern used in every regression notebook (`MEDV` for Boston, `mpg` for Auto MPG).

---

## `loc` and `iloc`

```python
df.loc[0, "petal length (cm)"]               # single value by label
df.loc[10:14, ["sepal length (cm)", "target"]]   # label slices INCLUDE the end
df.iloc[10:15, [0, 4]]                         # position slices EXCLUDE the end
df.iloc[-1]                                    # last row as a Series
```

### Selecting the best row

```python
results = pd.DataFrame({
    "alpha (α)": [0.01, 0.02, 0.05, 0.1],
    "Ridge MSE": [24.2913, 24.2916, 24.2922, 24.2933],
    "Lasso MSE": [24.3335, 24.3943, 24.7328, 25.6567],
})
best = results.loc[results["Lasso MSE"].idxmin()]
print(best["alpha (α)"], best["Lasso MSE"])
```

```text
0.01 24.3335
```

`idxmin()` returns the **index label** of the minimum, and `loc` fetches that row — this is how optimum `alpha` values were read from the tuning tables.

---

## Boolean filtering

```python
setosa = df[df["target"] == 0]
big = df[(df["petal length (cm)"] > 4.95) & (df["petal width (cm)"] > 1.7)]
not_setosa = df[~df["target"].isin([0])]
```

### `query` for readable filters

```python
df.query("`petal length (cm)` > 2.45 and `petal width (cm)` <= 1.55")
```

Backticks quote column names containing spaces.

### Filtering a correlation matrix

The Auto MPG notebook kept only strong pairs before plotting:

```python
high_pos = df_positive[df_positive["Correlation"] > 0.8]
high_neg = df_negative[df_negative["Correlation"] < -0.8]
```

---

## `select_dtypes`: numeric vs categorical

```python
num_cols = df_auto.select_dtypes(include="number").columns
cat_cols = df_auto.select_dtypes(exclude="number").columns
print(len(num_cols), len(cat_cols))   # 16 numeric, 10 categorical in the automobile data
```

This split drives everything downstream: impute numeric columns with mean/median, categorical ones with the mode, scale numerics, one-hot encode categoricals (often inside a `ColumnTransformer`).

---

## Sorting and top-k

```python
coefs.abs().sort_values(ascending=False).head(3)     # most influential features
df.nlargest(5, "price")                              # 5 most expensive cars
res.sort_values(["CV mean acc", "CV std"], ascending=[False, True]).head(10)
```

The last line ranked grid-search results by mean accuracy, breaking ties by the smallest fold-to-fold standard deviation.

### Reordering rows by another column

```python
order = comparison["OLS"].abs().sort_values().index
comparison = comparison.loc[order]       # rows sorted by |OLS coefficient|
```

---

## Pitfalls

- **`loc` slices are inclusive**, `iloc` slices are exclusive — `df.loc[0:4]` has 5 rows, so does `df.iloc[0:5]`.
- **Use `&`, `|`, `~`** with parentheses, never `and`/`or`.
- **`SettingWithCopyWarning` / copy-on-write**: assign with `df.loc[mask, col] = value`, and call `.copy()` when you intend to modify a filtered subset independently.
- **Filtering then aligning**: a filtered frame keeps its old index labels; reset it if later code assumes `0..n-1`.

## See also

- [Cleaning & missing data](./04-cleaning-and-missing-data)
- [NumPy indexing & slicing](/languages/python/numpy/02-indexing-and-slicing)
