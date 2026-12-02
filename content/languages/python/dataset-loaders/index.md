---
title: "Dataset Loaders: sklearn.datasets, ucimlrepo and kagglehub"
date: 2026-12-02
description: "How the coursework datasets were loaded: scikit-learn's bundled and downloadable datasets, the UCI repository client, Kaggle's kagglehub, and the raw Boston housing file."
tags: [python, datasets, scikit-learn, ucimlrepo, kagglehub, pandas]
lang: python
topic: datasets
---

# Dataset Loaders

Every coursework experiment started by getting a table into memory. Four routes were used.

| Dataset | Rows × features | Source |
|---|---|---|
| Iris | 150 × 4, 3 classes | `sklearn.datasets.load_iris` (bundled) |
| Diabetes | 442 × 10, regression | `sklearn.datasets.load_diabetes` (bundled) |
| California housing | 20,640 × 8, regression | `sklearn.datasets.fetch_california_housing` (downloaded once) |
| Auto MPG | 398 × 7 + target + name | `ucimlrepo.fetch_ucirepo(id=9)` |
| Iris extended | 1,200 × 21 | `kagglehub` |
| Boston housing | 506 × 13 | raw text file from the CMU StatLib archive |
| Automobile (1985) | 205+ × 26 | local CSV with `?` as missing (see [pandas](/languages/python/pandas/)) |

## Install

::: code-group

```bash [uv]
uv add scikit-learn pandas ucimlrepo "kagglehub[pandas-datasets]"
```

```bash [pixi]
pixi add scikit-learn pandas
pixi add --pypi ucimlrepo "kagglehub[pandas-datasets]"
```

:::

---

## 1. `sklearn.datasets`

`load_*` functions read small files shipped inside scikit-learn; `fetch_*` functions download larger ones and cache them.

```python
from sklearn.datasets import load_iris, load_diabetes, fetch_california_housing

iris = load_iris()                       # a Bunch: dict with attribute access
X, y = iris.data, iris.target
print(iris.feature_names, iris.target_names)

X, y = load_diabetes(return_X_y=True)    # just the arrays

df = load_iris(as_frame=True).frame      # pandas DataFrame with a 'target' column

housing = fetch_california_housing(data_home="./scikit_learn_data")
print(housing.feature_names)             # MedInc, HouseAge, AveRooms, ...
```

`data_home` controls the cache folder (default `~/scikit_learn_data`); setting it per project keeps notebooks portable. The diabetes features arrive already centred and scaled, and the California target is in units of 100,000 dollars, capped at 5.0.

## 2. Boston housing from the raw archive

`load_boston` was removed from scikit-learn (1.2) because of an ethically problematic feature. The original file stores each record across two lines, so it needs reshaping:

```python
import numpy as np
import pandas as pd

raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston", sep=r"\s+", skiprows=22, header=None)
data = np.hstack([raw.values[::2, :], raw.values[1::2, :2]])   # 11 + 2 feature columns
target = raw.values[1::2, 2]                                   # MEDV

cols = ["CRIM", "ZN", "INDUS", "CHAS", "NOX", "RM", "AGE",
        "DIS", "RAD", "TAX", "PTRATIO", "B", "LSTAT"]
df = pd.DataFrame(data, columns=cols)
df["MEDV"] = target
print(df.shape)   # (506, 14)
```

For new work, California housing (above) is the usual replacement.

## 3. `ucimlrepo`: the UCI Machine Learning Repository

```python
import pandas as pd
from ucimlrepo import fetch_ucirepo

auto_mpg = fetch_ucirepo(id=9)
X = auto_mpg.data.features     # displacement, cylinders, horsepower, ...
y = auto_mpg.data.targets      # mpg
ids = auto_mpg.data.ids        # car_name

df = pd.concat([X, y, ids], axis=1)
print(auto_mpg.metadata["num_instances"], auto_mpg.metadata["has_missing_values"])
print(auto_mpg.variables)      # name, role, type, units, missing values per column
```

The identifier column is kept separately in `data.ids`, so concatenating all three gives the familiar full table. Six `horsepower` values are missing (NaN).

## 4. `kagglehub`: Kaggle datasets

```python
import kagglehub
from kagglehub import KaggleDatasetAdapter

df_extended = kagglehub.dataset_load(
    KaggleDatasetAdapter.PANDAS,
    "samybaladram/iris-dataset-extended",
    "iris_extended.csv",
)
print(df_extended.shape)   # (1200, 21)
```

The coursework called `kagglehub.load_dataset`, which now emits a `DeprecationWarning` pointing to `dataset_load`. Files are cached under `~/.cache/kagglehub`. Public datasets download anonymously; private ones need a Kaggle API token (`kagglehub.login()` or the `KAGGLE_USERNAME`/`KAGGLE_KEY` environment variables). `kagglehub.dataset_download(handle)` returns the local folder path if you want the raw files.

---

## Pitfalls

- **Network in notebooks.** `fetch_*`, `ucimlrepo` and `kagglehub` need internet on first use; cache the files for offline work.
- **Missing-value markers.** UCI files often use `?`; read them with `na_values="?"`.
- **Bunch vs DataFrame.** `load_iris()` returns arrays unless you pass `as_frame=True`.
- **Capped targets.** Both Boston (50) and California (5.0) have ceiling values that every regressor under-predicts.

## See also

- [scikit-learn](/languages/python/scikit-learn/) and [pandas](/languages/python/pandas/)
- [Coursework hub](/projects/ml-neural-computation-coursework/)
- [Exploring data before modelling](/topics/machine-learning/data-preparation/)
