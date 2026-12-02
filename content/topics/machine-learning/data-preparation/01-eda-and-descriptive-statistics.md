---
title: "EDA and descriptive statistics"
date: 2026-12-02
description: "Exploratory data analysis: understanding column types and computing mean, median, mode, variance, standard deviation, minimum and maximum, and what skew tells you."
tags: [machine-learning, data-preparation, eda, statistics]
lang: python
topic: machine-learning
---

# EDA and descriptive statistics

Exploratory data analysis (EDA) is the first conversation with a dataset: how big is it, what type is each column, where are the gaps, how is each variable distributed? Skipping it is how you end up training on placeholder strings or scaling a categorical code.

---

## Intuition

Before modelling, answer four questions:

1. **Shape** — how many rows and columns?
2. **Types** — which columns are numeric, which are categorical (nominal or ordinal), which are identifiers?
3. **Quality** — missing values, duplicates, impossible values?
4. **Distribution** — centre, spread, skew and outliers of each numeric column.

---

## The statistics

For a column $x_1, \dots, x_n$:

| Statistic | Definition | Robust to outliers? |
|---|---|---|
| Mean | $\bar{x} = \frac{1}{n}\sum_i x_i$ | No |
| Median | Middle value of the sorted data | Yes |
| Mode | Most frequent value | Yes, but unstable for continuous data |
| Variance (sample) | $s^2 = \frac{1}{n-1}\sum_i (x_i - \bar{x})^2$ | No |
| Standard deviation | $s = \sqrt{s^2}$, same units as $x$ | No |
| Min / max | Extremes | No |
| Coefficient of variation | $s / \bar{x}$, unit-free spread | No |

**Skew from mean vs median**: for a right-skewed column (long tail of large values) you typically see $\text{mode} < \text{median} < \text{mean}$.

pandas uses the **sample** formulas ($n-1$) for `.var()` and `.std()`; NumPy and `StandardScaler` use the **population** formula ($n$) by default.

---

## Worked example: the Automobile dataset

```python
import pandas as pd

cols = [
    "symboling", "normalized-losses", "make", "fuel-type", "aspiration",
    "num-of-doors", "body-style", "drive-wheels", "engine-location",
    "wheel-base", "length", "width", "height", "curb-weight",
    "engine-type", "num-of-cylinders", "engine-size", "fuel-system",
    "bore", "stroke", "compression-ratio", "horsepower", "peak-rpm",
    "city-mpg", "highway-mpg", "price",
]
df = pd.read_csv("automobile/dataset.csv", names=cols, na_values="?")

df.info()                                   # dtypes and non-null counts
num_cols = df.select_dtypes(include="number").columns
cat_cols = df.select_dtypes(exclude="number").columns

numeric = df[num_cols]
summary = pd.DataFrame({
    "Mean": numeric.mean(),
    "Median": numeric.median(),
    "Mode": numeric.apply(lambda s: s.mode().iloc[0]),
    "Variance": numeric.var(),
    "Std": numeric.std(),
    "Min": numeric.min(),
    "Max": numeric.max(),
})
print(summary.round(3))
```

Two details make this file work: it has **no header row** (so `names=` supplies the 26 labels) and it uses **`?`** for missing values (so `na_values="?"` turns them into `NaN` and lets numeric columns parse as floats).

---

## In the coursework

The Automobile file used in the course has **208 rows and 26 columns**: 16 numeric and 10 categorical (`make`, `fuel-type`, `aspiration`, `num-of-doors`, `body-style`, `drive-wheels`, `engine-location`, `engine-type`, `num-of-cylinders`, `fuel-system`). The columns fall into three groups — insurance risk (`symboling`, `normalized-losses`), physical/mechanical specifications, and performance/market value (`city-mpg`, `highway-mpg`, `price`).

Selected statistics after mean imputation:

| Column | Mean | Median | Std | Min | Max |
|---|---|---|---|---|---|
| `curb-weight` | 2555.6 | 2414.0 | 522.0 | 1488 | 4066 |
| `engine-size` | 126.9 | 119.5 | 41.7 | 61 | 326 |
| `horsepower` | 104.2 | 95.0 | 39.6 | 48 | 288 |
| `compression-ratio` | 10.15 | 9.0 | 3.98 | 7 | 23 |
| `price` | 13205.7 | 10470.0 | 7888.1 | 5118 | 45400 |

Insights:

- `price`, `curb-weight`, `engine-size` and `horsepower` have **mean above median** → right-skewed, a few large or expensive cars pull the mean up.
- `compression-ratio` reaches 23 against a median of 9 — the diesel cars form a separate cluster.
- For `normalized-losses` and `price`, the reported **mode equals the mean**: the mean had been written into every missing cell, so it became the most common value. An imputed mode is an artefact, not an observation.

On Auto MPG, `weight` had the largest standard deviation (846.8 lb), but only because it is measured in pounds; the coefficient of variation showed `displacement` (0.54) was relatively more dispersed than `weight` (0.29) — a direct argument for [feature scaling](./05-feature-scaling).

---

## Pitfalls

- **Comparing standard deviations across units** — use the coefficient of variation or standardize first.
- **Trusting `dtype` blindly** — a numeric column full of `?` loads as text; a numeric code like `origin` (1/2/3) loads as an integer but is categorical.
- **Mode of continuous data** — with whole-pound weights, the "mode" of Auto MPG weight was a tie between 1985 and 2130 lb, each appearing just 4 times.

---

## See also

- [Missing values and duplicates](./02-missing-values-and-duplicates)
- [Data visualization](./06-data-visualization)
- [pandas: loading and inspecting](/languages/python/pandas/02-loading-and-inspecting)
- [pandas: group-by and aggregation](/languages/python/pandas/05-groupby-and-aggregation)
