---
title: "pandas: Getting Started & Installation"
date: 2026-12-02
description: "What pandas is, how to install it with uv or pixi, how to verify it, and a learning path from DataFrames to cleaning, grouping and reshaping data for machine learning."
tags: [python, pandas, data-science, machine-learning]
lang: python
topic: pandas
---

# pandas: Getting Started & Installation

**pandas** gives NumPy arrays labels. A `DataFrame` is a table of named columns (each a `Series` with its own dtype) sharing a row index. It is the tool for everything that happens *before* a model: loading CSVs, finding missing values and duplicates, imputing, encoding categories, computing statistics and correlations, and tabulating results.

| Property | Value |
|---|---|
| **Core objects** | `Series` (1-D labelled), `DataFrame` (2-D labelled table) |
| **Built on** | NumPy (and optionally Apache Arrow) |
| **Import convention** | `import pandas as pd` |
| **Hands off to** | scikit-learn (`X`, `y`), Matplotlib / seaborn (plots) |

---

## Install

::: code-group

```bash [uv]
uv add pandas
```

```bash [pixi (conda-forge)]
pixi add pandas
```

```bash [pip]
python -m pip install pandas
```

:::

Optional extras used alongside it in the coursework: `uv add matplotlib seaborn ucimlrepo` (plotting and UCI dataset downloads).

## Verify

```python
import pandas as pd

print(pd.__version__)
df = pd.DataFrame({"weight": [3504, 3693], "mpg": [18.0, 15.0]})
print(df)
print(df.dtypes)
```

```text
   weight   mpg
0    3504  18.0
1    3693  15.0
weight      int64
mpg       float64
dtype: object
```

---

## Learning path

| # | Page | You learn |
|---|---|---|
| 1 | [Series & DataFrames](./01-series-and-dataframes) | Construction, index, dtypes, columns, from NumPy and back |
| 2 | [Loading & inspecting](./02-loading-and-inspecting) | `read_csv` options, `head`, `info`, `describe`, `value_counts` |
| 3 | [Selection & filtering](./03-selection-and-filtering) | `[]`, `loc`, `iloc`, boolean masks, `query`, `select_dtypes` |
| 4 | [Cleaning & missing data](./04-cleaning-and-missing-data) | `isnull`, `dropna`, `fillna` (mean/median/mode), duplicates |
| 5 | [GroupBy & aggregation](./05-groupby-and-aggregation) | Summary statistics, `groupby`, `agg`, `apply` |
| 6 | [Reshape, merge & encode](./06-reshape-merge-and-encode) | `concat`, `merge`, `pivot`, `melt`, `get_dummies` |
| 7 | [Time series & performance](./07-time-series-and-performance) | Datetime index, resample, categoricals, Arrow, vectorised ops |

## Where it appeared in the coursework

- **Automobile EDA** — `read_csv(names=..., na_values="?")`, missing-value counts, duplicate detection, mean/median/mode imputation, one-hot encoding with `get_dummies`, and a per-column statistics table.
- **Auto MPG** — combining `ucimlrepo` feature/target/id frames with `concat`, `corr()` for a heatmap, extracting positive/negative column pairs, and building `df_std` after standardisation.
- **Experiment tables** — turning loops over `test_size`, `alpha` and `l1_ratio` into DataFrames, `pivot` into heatmap matrices, and `idxmin` to pick the best hyperparameters.
- **Grid search results** — `pd.DataFrame(grid_search.cv_results_)` sorted and grouped to compare solvers, penalties and `C`.

## See also

- [NumPy](/languages/python/numpy/)
- [Matplotlib](/languages/python/matplotlib/) and [seaborn](/languages/python/seaborn/)
- [Dataset loaders](/languages/python/dataset-loaders/)
- [EDA concepts](/topics/machine-learning/data-preparation/01-eda-and-descriptive-statistics)
- [Course hub](/projects/ml-neural-computation-coursework/)
