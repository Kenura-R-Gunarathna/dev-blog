---
title: "pandas Loading & Inspecting Data"
date: 2026-12-02
description: "Reading headerless and messy CSVs with read_csv, loading UCI and scikit-learn datasets into DataFrames, and inspecting them with head, info, describe and value_counts."
tags: [python, pandas, csv, eda]
lang: python
topic: pandas
---

# pandas Loading & Inspecting Data

The first five minutes with any dataset are always the same: load it correctly, then look at its shape, types, ranges and gaps.

---

## `read_csv` options that matter

| Argument | Use |
|---|---|
| `names=[...]` | supply column labels when the file has no header row |
| `header=None` | the first line is data, not labels |
| `na_values="?"` | treat a placeholder string as missing (`NaN`) |
| `sep=r"\s+"` | whitespace-separated files |
| `skiprows=22` | skip a text preamble |
| `usecols`, `dtype` | load fewer columns / force types (faster, less memory) |

### Example: the automobile dataset

The 1985 automobile file has no header and marks missing values with `?`:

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
```

Without `na_values="?"`, columns like `price` and `horsepower` would be read as text because a single `?` prevents numeric parsing.

### Example: whitespace file with a preamble (Boston Housing)

```python
raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston",
                  sep=r"\s+", skiprows=22, header=None)
```

Each record spans two lines, so the values are re-joined with NumPy (see [arrays & dtypes](/languages/python/numpy/01-arrays-and-dtypes)).

### From scikit-learn and UCI

```python
from sklearn.datasets import fetch_california_housing
housing = fetch_california_housing(as_frame=True)
df_cal = housing.frame                       # features + MedHouseVal target

from ucimlrepo import fetch_ucirepo
auto = fetch_ucirepo(id=9)                   # Auto MPG
df_mpg = pd.concat([auto.data.features, auto.data.targets, auto.data.ids], axis=1)
```

More loaders are covered in [dataset loaders](/languages/python/dataset-loaders/).

---

## Inspecting

```python
df.head()          # first 5 rows (tail() for the last)
df.shape           # (208, 26)
df.info()          # dtypes + non-null counts + memory
df.describe()      # count, mean, std, min, quartiles, max for numeric columns
df.describe(include="all")   # also categorical: count, unique, top, freq
```

`info()` on the automobile frame immediately shows the gaps:

```text
RangeIndex: 208 entries, 0 to 207
Data columns (total 26 columns):
 #   Column             Non-Null Count  Dtype
---  ------             --------------  -----
 0   symboling          208 non-null    int64
 1   normalized-losses  168 non-null    float64
 2   make               208 non-null    str
 ...
 25  price              204 non-null    float64
dtypes: float64(11), int64(5), str(10)
```

`describe()` on Auto MPG shows the scale differences that motivate standardisation:

```text
       displacement  cylinders  horsepower   weight  acceleration     mpg
count    398.000000 398.000000  392.000000  398.000  398.000000  398.00
mean     193.425879   5.454774  104.469388 2970.425   15.568090   23.51
std      104.269838   1.701004   38.491160  846.842    2.757689    7.82
min       68.000000   3.000000   46.000000 1613.000    8.000000    9.00
max      455.000000   8.000000  230.000000 5140.000   24.800000   46.60
```

### Categorical columns

```python
df["body-style"].value_counts()              # frequency of each category
df["make"].nunique()                          # 22 manufacturers
df["fuel-type"].value_counts(normalize=True)  # proportions
```

### Quantiles and outlier checks

The SVR notebook compared min, median, 99th percentile and max to expose extreme values in California Housing:

```python
summary = pd.DataFrame({
    "Min": df_cal.min(),
    "Median": df_cal.median(),
    "99th %ile": df_cal.quantile(0.99),
    "Max": df_cal.max(),
})
print(summary.round(2))
```

`AveOccup` reached about 1243 against a median near 2.8 — a clear sign that min-max scaling would squash most rows into a tiny interval.

---

## Pitfalls

- **Placeholder missing values** (`?`, `-`, `NA`, empty strings) make numeric columns load as text. Check `dtypes` before anything else.
- **Header row eaten as data** (or the first record used as header) when `header`/`names` are wrong — the first row of `head()` will look odd.
- **`describe()` hides categorical columns** unless `include="all"` is passed.
- **Large files**: pass `usecols` and `dtype` and consider `engine="pyarrow"`.

## See also

- [Series & DataFrames](./01-series-and-dataframes)
- [Selection & filtering](./03-selection-and-filtering)
- [EDA & descriptive statistics](/topics/machine-learning/data-preparation/01-eda-and-descriptive-statistics)
