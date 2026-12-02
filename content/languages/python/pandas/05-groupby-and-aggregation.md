---
title: "pandas GroupBy & Aggregation"
date: 2026-12-02
description: "Column statistics tables (mean, median, mode, variance, std, min, max), correlation matrices, groupby with agg, and summarising hyperparameter search results."
tags: [python, pandas, groupby, statistics]
lang: python
topic: pandas
---

# pandas GroupBy & Aggregation

Aggregation turns many rows into a few numbers: a column's mean, a class's average petal length, the best accuracy per solver. pandas does it column-wise by default and per group with `groupby`.

---

## Column statistics

Every reduction (`mean`, `median`, `var`, `std`, `min`, `max`, `sum`, `count`, `quantile`) works per column and returns a Series indexed by column name.

```python
numeric_df = df_mean[num_cols]          # mean-imputed automobile data

stats_summary = pd.DataFrame({
    "Mean": numeric_df.mean(),
    "Median": numeric_df.median(),
    "Mode": numeric_df.apply(lambda s: s.mode().iloc[0]),
    "Variance": numeric_df.var(),
    "Standard Deviation": numeric_df.std(),
    "Minimum": numeric_df.min(),
    "Maximum": numeric_df.max(),
})
print(stats_summary.round(3).head(4))
```

```text
                      Mean  Median    Mode  Variance  Standard Deviation  Minimum  Maximum
symboling            0.824     1.0    0.00     1.535               1.239     -2.0      3.0
normalized-losses  122.000   122.0  122.00  1008.631              31.759     65.0    256.0
wheel-base          98.806    97.0   94.50    35.930               5.994     86.6    120.9
length             174.075   173.2  157.30   152.822              12.362    141.1    208.1
```

`var()` and `std()` use the **sample** formula ($n-1$) by default; pass `ddof=0` for the population version.

### Which column varies most?

```python
stds = df_m.std()
print(stds.idxmax(), round(stds.max(), 2))       # weight 846.84
cv = (df_m.std() / df_m.mean()).sort_values()     # coefficient of variation: scale-free
```

Raw standard deviation depends on units (pounds dominate); the coefficient of variation compares relative spread.

### Skewness check

```python
skew_hint = (df_mean[num_cols].mean() > df_mean[num_cols].median())
print(skew_hint[skew_hint].index.tolist())   # price, curb-weight, engine-size, horsepower, ...
print(df_mean["price"].skew())
```

Mean above median signals a long right tail.

---

## Correlation matrix

```python
corr = df_m.corr()                       # Pearson by default
corr_s = df_m.corr(method="spearman")    # rank-based alternative
print(corr.loc["weight", "mpg"].round(3))   # -0.832
```

### Unique pairs from the upper triangle

```python
cols = corr.columns
pairs = []
for i in range(len(cols)):
    for j in range(i + 1, len(cols)):
        pairs.append({"Column 1": cols[i], "Column 2": cols[j], "Correlation": corr.iloc[i, j]})
pairs = pd.DataFrame(pairs)

positive = pairs[pairs.Correlation > 0].sort_values("Correlation", ascending=False)
negative = pairs[pairs.Correlation < 0].sort_values("Correlation")
print(len(positive), len(negative))   # 12 and 16 for Auto MPG
```

A vectorised alternative uses a NumPy mask and `stack()`:

```python
import numpy as np
mask = np.triu(np.ones(corr.shape, dtype=bool), k=1)
pairs = corr.where(mask).stack().rename("Correlation").reset_index()
```

---

## `groupby`

Split rows by a key, apply an aggregation to each group, combine the results.

```python
iris = load_iris(as_frame=True).frame
iris["species"] = iris["target"].map(dict(enumerate(load_iris().target_names)))

iris.groupby("species")["petal length (cm)"].mean()
iris.groupby("species").agg(["mean", "std"]).round(2)
iris.groupby("species").agg(
    petal_len=("petal length (cm)", "mean"),
    petal_wid=("petal width (cm)", "max"),
    n=("target", "size"),
)
```

Named aggregation (`new_name=(column, func)`) produces flat, readable column names.

### Grid-search summaries

The logistic-regression tuning produced 144 configurations. `groupby` answered "what is the best I can do with each penalty/solver?" and "how does C matter?":

```python
res = pd.DataFrame(grid_search.cv_results_)
res = res.rename(columns={"mean_test_score": "CV mean acc"})

print(res.groupby(["penalty", "solver"])["CV mean acc"].max().round(4))
print(res[res.penalty == "l2"].groupby("C")["CV mean acc"].max().round(4))
```

```text
C
0.01     0.875
0.1      0.925
1.0      0.958
10.0     0.967
100.0    0.967
```

### `transform` keeps the original shape

```python
iris["petal_len_centered"] = (
    iris["petal length (cm)"] - iris.groupby("species")["petal length (cm)"].transform("mean")
)
```

---

## `apply` for custom logic

```python
res["solver"] = res["params"].apply(lambda p: p.get("classifier__solver", "liblinear"))
res["scaler"] = res["param_scaler"].apply(lambda s: type(s).__name__)
```

`apply` runs Python per element/row — fine for small result tables, slow for millions of rows.

---

## Pitfalls

- **Sample vs population** std/var — pandas uses $n-1$, NumPy and `StandardScaler` use $n$.
- **`mean()` on mixed frames** raises on text columns in recent pandas; pass `numeric_only=True` or select numeric columns first.
- **Correlation of coded categories** (e.g. `origin` 1/2/3) depends on the arbitrary coding.
- **`groupby` drops NaN keys** by default; use `dropna=False` to keep them.

## See also

- [Correlation analysis concepts](/topics/machine-learning/data-preparation/04-correlation-analysis)
- [Reshape, merge & encode](./06-reshape-merge-and-encode)
