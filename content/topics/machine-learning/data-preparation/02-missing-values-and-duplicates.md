---
title: "Missing values and duplicates"
date: 2026-12-02
description: "Detecting and removing duplicate rows, counting missing values, and choosing between dropping rows and mean, median or mode imputation."
tags: [machine-learning, data-preparation, missing-values, imputation]
lang: python
topic: machine-learning
---

# Missing values and duplicates

Most estimators refuse to fit on `NaN`, and duplicated rows silently over-weight some samples (and can leak between train and test sets). Both need handling before modelling.

---

## Intuition

- **Duplicates** — exact copies of a row add no information but bias the fit towards those samples. If one copy lands in training and the other in testing, the test score is inflated.
- **Missing values** — you can *drop* incomplete rows (losing data) or *impute* a replacement (introducing a guess). Which is safer depends on how many values are missing and **why** they are missing.

| Missingness mechanism | Meaning | Dropping rows… |
|---|---|---|
| MCAR — completely at random | Gaps unrelated to anything | Loses power but is unbiased |
| MAR — at random given other columns | Gaps depend on observed variables | Can bias results |
| MNAR — not at random | Gaps depend on the missing value itself | Biases results |

---

## Imputation strategies

| Strategy | Column type | Pros | Cons |
|---|---|---|---|
| Mean | Numeric | Keeps the column mean | Pulled by outliers; shrinks variance |
| Median | Numeric | Robust to skew and outliers | Also shrinks variance |
| Mode (most frequent) | Categorical | Only sensible choice for text | Over-represents the majority class |
| Drop rows | Any | No invented values | Loses data, may bias |

Imputation always **reduces the spread** a little because many cells get the same value. In Auto MPG, mean-filling 6 missing `horsepower` values lowered its standard deviation from 38.49 to 38.20.

---

## Worked example

```python
import pandas as pd

df = pd.read_csv("automobile/dataset.csv", names=cols, na_values="?")  # cols as in the EDA page

# --- duplicates ---
print("duplicate rows:", df.duplicated().sum())
print(df[df.duplicated(keep=False)])          # show every copy, not just the later ones
df_new = df.drop_duplicates()                  # keeps the first occurrence

# --- missing values ---
missing = df_new.isnull().sum()
print(missing[missing > 0], "total:", missing.sum())

# option A: drop incomplete rows
dropped = df_new.dropna()
print(f"rows lost: {len(df_new) - len(dropped)}")

# option B: impute (mean for numbers, mode for text)
num_cols = df_new.select_dtypes(include="number").columns
cat_cols = df_new.select_dtypes(exclude="number").columns

df_mean = df_new.copy()
for c in num_cols:
    df_mean[c] = df_mean[c].fillna(df_mean[c].mean())
for c in cat_cols:
    df_mean[c] = df_mean[c].fillna(df_mean[c].mode().iloc[0])

# option C: median for numbers
df_median = df_new.copy()
for c in num_cols:
    df_median[c] = df_median[c].fillna(df_median[c].median())
for c in cat_cols:
    df_median[c] = df_median[c].fillna(df_median[c].mode().iloc[0])

print(df_mean.isnull().sum().sum(), df_median.isnull().sum().sum())   # 0 0
```

In a modelling pipeline use `sklearn.impute.SimpleImputer(strategy="median")` so the fill value is learned from the training split only.

---

## In the coursework

Automobile dataset:

| Column | Missing |
|---|---|
| `normalized-losses` | 40 |
| `bore`, `stroke`, `price` | 4 each |
| `num-of-doors`, `horsepower`, `peak-rpm` | 2 each |
| **Total** | **58 cells in 7 columns** |

- **Duplicates**: 4 rows were exact copies of earlier rows (one Honda hatchback, one Mercedes-Benz wagon, one Nissan sedan, one Toyota hatchback). Dropping them gave `df_new` with shape (204, 26).
- **Dropping missing rows** would remove 45 of 204 rows (22 %). That is **not safe**: it is a large loss for a small dataset, and the gaps are concentrated in `normalized-losses`, which is probably not missing at random — dropping could remove particular makes or vehicle classes.
- **Imputation**: both the mean/mode and median/mode treatments left zero missing values. The median is the more defensible choice for skewed columns such as `price` and `horsepower`.

Auto MPG: only `horsepower` had gaps (6 of 398); they were filled with the column mean (104.47 hp).

---

## Pitfalls

- **`df.duplicated()` hides the first copy.** Use `keep=False` to see every row involved.
- **Imputing before splitting** leaks test statistics into training.
- **Imputing the target** — never fill missing labels with a mean; drop those rows.
- **Imputed values pollute later statistics** (the "mode equals mean" artefact).
- **Forgetting the placeholder.** If `?` is not declared as missing, `isnull()` reports zero gaps and the numeric column silently becomes text.

---

## See also

- [EDA and descriptive statistics](./01-eda-and-descriptive-statistics)
- [One-hot encoding](./03-one-hot-encoding)
- [pandas: cleaning and missing data](/languages/python/pandas/04-cleaning-and-missing-data)
