---
title: "pandas Reshape, Merge & Encode"
date: 2026-12-02
description: "Combining frames with concat and merge, pivoting long experiment results into heatmap matrices, melting wide tables, and one-hot encoding categories with get_dummies."
tags: [python, pandas, reshape, one-hot-encoding]
lang: python
topic: pandas
---

# pandas Reshape, Merge & Encode

Data rarely arrives in the shape a model or plot needs. This page covers the four reshaping moves used most in ML work.

---

## `concat`: stack frames

```python
from ucimlrepo import fetch_ucirepo
import pandas as pd

auto = fetch_ucirepo(id=9)
df = pd.concat([auto.data.features, auto.data.targets, auto.data.ids], axis=1)
print(df.shape)     # (398, 9): 7 features + mpg + car_name
```

`axis=1` places frames side by side, aligned on the index; `axis=0` (default) stacks rows. Add `ignore_index=True` to renumber rows.

```python
summary = pd.concat([ols_results, lasso_results], ignore_index=True)
```

---

## `merge`: SQL-style joins

```python
coef_ols   = pd.DataFrame({"feature": ["RM", "LSTAT", "INDUS"], "OLS":   [3.145, -3.612, 0.278]})
coef_lasso = pd.DataFrame({"feature": ["RM", "LSTAT", "INDUS"], "Lasso": [3.193, -3.608, 0.000]})

cmp = coef_ols.merge(coef_lasso, on="feature", how="inner")
cmp["Shrinkage %"] = ((1 - cmp["Lasso"].abs() / cmp["OLS"].abs()) * 100).round(2)
print(cmp)
```

```text
  feature    OLS  Lasso  Shrinkage %
0      RM  3.145  3.193        -1.53
1   LSTAT -3.612 -3.608         0.11
2   INDUS  0.278  0.000       100.00
```

`how` can be `inner`, `left`, `right` or `outer`; `validate="one_to_one"` guards against accidental row explosions. When both frames share the index, `a.join(b)` is shorter.

---

## `pivot`: long to wide

Hyperparameter loops naturally produce **long** tables — one row per `(alpha, l1_ratio)`. Heatmaps need **wide** matrices:

```python
records = []
for a in [0.01, 0.1, 1.0]:
    for r in [0.1, 0.5, 1.0]:
        records.append({"alpha": a, "l1_ratio": r, "MSE": mse_for(a, r)})   # your metric
long = pd.DataFrame(records)

grid = long.pivot(index="alpha", columns="l1_ratio", values="MSE")
```

The Elastic Net study built a 9 × 5 grid this way, and the Auto MPG grid search pivoted `cv_results_`:

```python
cv = pd.DataFrame(grid_search.cv_results_)
cv["rmse"] = (-cv["mean_test_score"]) ** 0.5
heat = cv.pivot(index="param_alpha", columns="param_l1_ratio", values="rmse")
```

`pivot` fails on duplicate index/column pairs; `pivot_table(..., aggfunc="mean")` aggregates them instead.

## `melt`: wide to long

```python
wide = pd.DataFrame({"test_size": [0.1, 0.2], "MSE (Train)": [22.738, 21.641], "MSE (Test)": [14.996, 24.291]})
long = wide.melt(id_vars="test_size", var_name="split", value_name="MSE")
```

Long format is what seaborn wants for `hue=`-coloured line plots.

### `stack` / `unstack`

`stack()` moves columns into the index (wide to long Series); `unstack()` does the reverse. Useful after a multi-key `groupby`:

```python
res.groupby(["penalty", "solver"])["CV mean acc"].max().unstack()
```

---

## `get_dummies`: one-hot encoding

```python
cat_cols = df_new.select_dtypes(exclude="number").columns.tolist()
df_encoded = pd.get_dummies(df_new, columns=cat_cols, dtype=int)

encoded = [c for c in df_encoded.columns if c not in df_new.columns]
print(len(encoded))       # 60 new 0/1 columns from 10 categorical ones
print(encoded[:4])        # ['make_alfa-romero', 'make_audi', 'make_bmw', 'make_chevrolet']
```

- New columns are named `column_value`.
- `dtype=int` gives 0/1 instead of `True`/`False`.
- `drop_first=True` drops one level per feature (avoids perfect collinearity in unregularised linear models).
- `dummy_na=True` adds an indicator for missing values.

### `get_dummies` vs `OneHotEncoder`

`get_dummies` is convenient for exploration but learns nothing: a test set missing a category yields a different column set. For models use scikit-learn's `OneHotEncoder(handle_unknown="ignore")` inside a `ColumnTransformer`, which remembers the training categories.

### Ordinal mapping

When categories *do* have an order, map them to numbers instead:

```python
df["num-of-cylinders"] = df["num-of-cylinders"].map(
    dict(two=2, three=3, four=4, five=5, six=6, eight=8, twelve=12)
)
```

---

## Pitfalls

- **`concat(axis=1)` with mismatched indexes** silently produces `NaN` rows — reset indexes first if they should align by position.
- **High-cardinality one-hot** (22 makes) widens the matrix quickly; consider grouping rare categories.
- **Encoding before splitting** with `get_dummies` can create train/test column mismatches; reindex with `X_test.reindex(columns=X_train.columns, fill_value=0)` or use `OneHotEncoder`.

## See also

- [One-hot encoding concepts](/topics/machine-learning/data-preparation/03-one-hot-encoding)
- [Matplotlib heatmaps](/languages/python/matplotlib/05-heatmaps-and-saving-figures)
- [scikit-learn](/languages/python/scikit-learn/)
