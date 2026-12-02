---
title: "pandas Cleaning & Missing Data"
date: 2026-12-02
description: "Counting missing values, finding and dropping duplicates, dropping versus imputing with mean, median and mode, and checking the effect of each choice."
tags: [python, pandas, cleaning, missing-data]
lang: python
topic: pandas
---

# pandas Cleaning & Missing Data

Real datasets have gaps and repeated records. pandas represents missing numbers as `NaN` (and missing strings as `NaN`/`NA`), and gives you a small, consistent toolkit to find and treat them.

---

## Counting missing values

```python
import pandas as pd

df = pd.read_csv("automobile/dataset.csv", names=cols, na_values="?")

missing = df.isnull().sum()               # per column
print(missing[missing > 0])
print("Total missing cells:", missing.sum())
```

```text
normalized-losses    40
num-of-doors          2
bore                  4
stroke                4
horsepower            2
peak-rpm              2
price                 4
dtype: int64
Total missing cells: 58
```

Variants: `df.isna()` (same thing), `df.isnull().mean()` (fraction missing), `df.notna().all(axis=1)` (complete rows).

---

## Duplicates

```python
print(df.duplicated().sum())                 # rows identical to an earlier row -> 4
dups = df[df.duplicated(keep=False)]         # show every member of each duplicated group
print(len(dups))                             # 8 rows = 4 pairs
print(df.columns.duplicated().sum())         # duplicated column names -> 0

df_new = df.drop_duplicates()                # keeps the first occurrence
print(df.shape, "->", df_new.shape)          # (208, 26) -> (204, 26)
```

`keep="first"` (default) flags only later copies; `keep=False` flags all copies so you can inspect them. Use `subset=[...]` to define duplicates on a few key columns.

---

## Option 1: drop rows

```python
df_dropped = df_new.dropna()
lost = len(df_new) - len(df_dropped)
print(f"{len(df_new)} -> {len(df_dropped)} rows, lost {lost} ({lost / len(df_new):.2%})")
```

```text
204 -> 159 rows, lost 45 (22.06%)
```

Losing over a fifth of a small dataset is costly, and because most gaps sit in one column (`normalized-losses`), dropping can bias the sample toward certain makes. Other forms:

```python
df.dropna(subset=["price"])          # only rows where the target is missing
df.dropna(axis=1, thresh=180)        # drop columns with fewer than 180 non-null values
```

Dropping rows with a missing **target** is usually right; dropping rows for a missing **feature** usually is not.

---

## Option 2: impute

### Mean (numeric) + mode (categorical)

```python
num_cols = df_new.select_dtypes(include="number").columns
cat_cols = df_new.select_dtypes(exclude="number").columns

df_mean = df_new.copy()
for col in num_cols:
    df_mean[col] = df_mean[col].fillna(df_mean[col].mean())
for col in cat_cols:
    df_mean[col] = df_mean[col].fillna(df_mean[col].mode().iloc[0])

print(df_mean.isnull().sum().sum())   # 0
```

`mode()` returns a Series (there can be ties), so `.iloc[0]` takes the first.

### Median (robust to skew)

```python
df_median = df_new.copy()
df_median[num_cols] = df_median[num_cols].fillna(df_median[num_cols].median())
df_median[cat_cols] = df_median[cat_cols].fillna(df_median[cat_cols].mode().iloc[0])
```

`fillna` with a Series fills each column with its own value — no loop required.

### Whole-frame shortcut

```python
df_m = df_new.fillna(df_new.mean(numeric_only=True))   # Auto MPG: 6 missing horsepower values
```

---

## Checking the side effects

Imputation is not free:

```python
before = df_new["horsepower"].std()
after  = df_m["horsepower"].std()
print(round(before, 2), round(after, 2))   # Auto MPG: 38.49 -> 38.20
```

- The **standard deviation shrinks**, because every filled value sits exactly at the centre.
- The **mode can become the mean**: after filling 40 `normalized-losses` gaps with 122.0, 122.0 became the most frequent value — an artefact, not a real observation.
- The mean is pulled by expensive outliers (`price`), so the median is safer for skewed columns.

For modelling, do imputation **inside the pipeline** (`SimpleImputer`) so statistics come from training folds only.

---

## Other cleaning tools

```python
df["num-of-doors"] = df["num-of-doors"].map({"two": 2, "four": 4})   # words -> numbers
df["price"] = pd.to_numeric(df["price"], errors="coerce")          # bad strings -> NaN
df["make"] = df["make"].str.strip().str.lower()
df = df.replace({"?": pd.NA})
df["peak-rpm"] = df["peak-rpm"].clip(upper=6600)                    # cap outliers
df["horsepower"] = df["horsepower"].interpolate()                   # ordered data only
```

---

## Pitfalls

- **Imputing before the train/test split** leaks test statistics into training.
- **`fillna` on a copy you never assign** — methods return new objects.
- **Mode on numeric columns** with many unique values is meaningless (each value appears once or twice).
- **Silent placeholders** such as `0` or `-1` for "unknown" are not counted by `isnull()`; look at `describe()` minimums.

## See also

- [Missing values & duplicates concepts](/topics/machine-learning/data-preparation/02-missing-values-and-duplicates)
- [GroupBy & aggregation](./05-groupby-and-aggregation)
