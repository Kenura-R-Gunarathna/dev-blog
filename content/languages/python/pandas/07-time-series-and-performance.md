---
title: "pandas Time Series & Performance"
date: 2026-12-02
description: "Datetime parsing, DatetimeIndex, resampling and rolling windows, followed by memory and speed techniques: categoricals, downcasting, Arrow-backed dtypes and vectorised operations."
tags: [python, pandas, time-series, performance, advanced]
lang: python
topic: pandas
---

# pandas Time Series & Performance

The coursework datasets were cross-sectional (one row per car, flower or house), but two advanced skills round out pandas: handling time-indexed data (e.g. training logs, sensor readings) and keeping large frames fast and small.

---

## Datetime basics

```python
import pandas as pd
import numpy as np

ts = pd.to_datetime(["2026-11-01 09:00", "2026-11-01 09:05", "2026-11-02 10:00"])
s = pd.Series([0.92, 0.94, 0.95], index=ts, name="val_acc")

print(s.index.dtype)          # datetime64[ns]
print(s["2026-11-01"])        # partial-string selection of a whole day
print(s.index.day_name())
```

Use `pd.read_csv(..., parse_dates=["timestamp"])` to parse at load time.

### Model years as dates

Auto MPG stores `model_year` as 70–82. Converting to real dates enables time-aware grouping:

```python
df_m["year"] = pd.to_datetime(1900 + df_m["model_year"], format="%Y")
trend = df_m.groupby("year")["mpg"].mean()
print(trend.head(3).round(2))
```

Average `mpg` rises across the 1970s, which is why `model_year` had a positive correlation (about 0.58) with `mpg`.

---

## Resampling and rolling windows

```python
rng = np.random.default_rng(0)
idx = pd.date_range("2026-01-01", periods=365, freq="D")
daily = pd.Series(rng.normal(100, 10, 365).cumsum(), index=idx)

monthly = daily.resample("MS").mean()            # month-start buckets
smooth  = daily.rolling(window=7).mean()         # 7-day moving average
change  = daily.pct_change()                     # day-over-day % change
lagged  = daily.shift(1)                         # previous value as a feature
```

`shift` creates lag features for forecasting models. Never use a random `train_test_split` on time series — split by time (`TimeSeriesSplit` in scikit-learn) so the model never trains on the future.

### Smoothing a training curve

```python
hist = pd.DataFrame(history.history)          # Keras History -> DataFrame (loss, val_loss, ...)
hist["val_loss_smooth"] = hist["val_loss"].rolling(5, min_periods=1).mean()
best_epoch = hist["val_loss"].idxmin()
```

---

## Performance

### Measure first

```python
df.info(memory_usage="deep")
df.memory_usage(deep=True).sort_values(ascending=False).head()
```

### Categoricals for repeated strings

```python
auto = pd.read_csv("automobile/dataset.csv", names=cols, na_values="?")
before = auto.memory_usage(deep=True).sum()
for c in auto.select_dtypes(exclude="number"):
    auto[c] = auto[c].astype("category")
after = auto.memory_usage(deep=True).sum()
print(f"{before / after:.1f}x smaller")
```

A `category` stores each distinct string once plus small integer codes. `groupby` on categoricals is also faster.

### Downcast numbers

```python
auto["curb-weight"] = pd.to_numeric(auto["curb-weight"], downcast="integer")
auto["price"] = auto["price"].astype("float32")
```

### Arrow-backed dtypes

```python
df = pd.read_csv("big.csv", engine="pyarrow", dtype_backend="pyarrow")
```

The PyArrow engine parses CSVs in parallel, and Arrow dtypes support true missing values for integers and strings.

### Vectorise instead of `apply`

```python
# slow: Python function per row
df["ratio"] = df.apply(lambda r: r["weight"] / r["horsepower"], axis=1)
# fast: column arithmetic
df["ratio"] = df["weight"] / df["horsepower"]
# conditional: np.where instead of apply with if/else
df["heavy"] = np.where(df["weight"] > 3500, 1, 0)
```

`itertuples()` is the least-bad option if you truly must loop; `iterrows()` is the slowest.

### Other tips

- Read only what you need: `usecols=[...]`, `nrows=` while exploring.
- Store intermediate results as Parquet (`df.to_parquet`) — typed, compressed, much faster than CSV.
- Chain operations with `.pipe()` and `.assign()` for readable, copy-light pipelines.

---

## Pitfalls

- **Timezone-naive vs aware** timestamps cannot be compared; localise consistently with `tz_localize` / `tz_convert`.
- **Look-ahead leakage**: rolling or shifted features must only use past rows.
- **Categoricals with unused levels** show up in `groupby` and plots; use `observed=True` or `remove_unused_categories()`.

## See also

- [Cleaning & missing data](./04-cleaning-and-missing-data)
- [NumPy random & performance](/languages/python/numpy/05-random-and-performance)
- [TensorFlow / Keras](/languages/python/tensorflow/)
