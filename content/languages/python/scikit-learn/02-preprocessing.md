---
title: "scikit-learn: Preprocessing (Scalers and Encoders)"
date: 2026-12-02
description: "Using StandardScaler, MinMaxScaler, RobustScaler and OneHotEncoder correctly, with a real comparison of scalers on SVR for California housing."
tags: [python, scikit-learn, preprocessing, scaling, encoding]
lang: python
topic: scikit-learn
---

# Preprocessing: Scalers and Encoders

Many models (regularized regression, SVMs, neural networks, anything using distances or gradient descent) care about the **scale** of each feature. Most models also need **numbers**, not strings. `sklearn.preprocessing` handles both.

| Class | Formula / behaviour | Good for |
|---|---|---|
| `StandardScaler` | $z = (x - \mu) / \sigma$ | default choice; mean 0, std 1 |
| `MinMaxScaler` | $x' = (x - x_{min}) / (x_{max} - x_{min})$ | bounded inputs, images; fragile with outliers |
| `RobustScaler` | $x' = (x - \text{median}) / \text{IQR}$ | heavy outliers |
| `OneHotEncoder` | one 0/1 column per category | nominal categories |

---

## 1. `StandardScaler`

```python
from sklearn.preprocessing import StandardScaler

scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)
```

`StandardScaler` uses the **population** standard deviation (divides by $n$), while pandas `df.std()` uses the sample one ($n-1$). The numbers differ slightly; that is expected.

### Keeping a DataFrame

`fit_transform` returns a NumPy array. Wrap it to keep column names and the index:

```python
import pandas as pd

df_std = pd.DataFrame(
    StandardScaler().fit_transform(df_m),
    columns=df_m.columns,
    index=df_m.index,
)
```

Or ask scikit-learn to return pandas directly:

```python
scaler = StandardScaler().set_output(transform="pandas")
```

## 2. Comparing scalers: SVR on California housing

The kernel-methods assignment fitted an RBF `SVR` (C=1) on a 2,500-row subset of the California training data with four preprocessing choices and scored on the full test split.

```python
from sklearn.datasets import fetch_california_housing
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, RobustScaler, MinMaxScaler
from sklearn.svm import SVR
from sklearn.metrics import root_mean_squared_error, r2_score

X, y = fetch_california_housing(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

scalers = {
    "Raw": None,
    "MinMax": MinMaxScaler(),
    "Robust": RobustScaler(),
    "Standard": StandardScaler(),
}
for name, scaler in scalers.items():
    svr = SVR(kernel="rbf", C=1.0)
    model = svr if scaler is None else Pipeline([("scaler", scaler), ("svr", svr)])
    model.fit(X_train[:2500], y_train[:2500])
    pred = model.predict(X_test)
    print(f"{name:<9} RMSE={root_mean_squared_error(y_test, pred):.4f}  R²={r2_score(y_test, pred):.4f}")
```

```text
Raw       RMSE=1.1623  R²=-0.0310
MinMax    RMSE=0.6338  R²=0.6935
Robust    RMSE=0.6297  R²=0.6974
Standard  RMSE=0.5915  R²=0.7330
```

Without scaling, `Population` (up to tens of thousands) dominates the RBF distance and the model is worse than predicting the mean. Any scaler fixes most of it; `StandardScaler` was best here. Squeezing everything into $[0, 1]$ with `MinMaxScaler` lets a few extreme values of `AveOccup` and `AveRooms` compress the rest of the data.

## 3. `OneHotEncoder`

```python
from sklearn.preprocessing import OneHotEncoder

enc = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
body = df_auto[["body-style"]]               # 2-D input
encoded = enc.fit_transform(body)
print(enc.get_feature_names_out())
```

`handle_unknown="ignore"` turns an unseen category at predict time into an all-zero row instead of an error. For quick exploration, `pd.get_dummies(df, columns=cat_cols, dtype=int)` does the same job on a DataFrame (the automobile EDA produced 60 one-hot columns from 10 categorical columns that way), but `OneHotEncoder` remembers the category list, which matters for train/test consistency.

## 4. Mixed numeric and categorical columns

Use a `ColumnTransformer` to scale numbers and encode strings in one step; see [pipelines](/languages/python/scikit-learn/03-pipelines-and-column-transformer).

## 5. Inverse transforms

Scalers can map back to original units, useful when the target itself was standardized:

```python
y_scaler = StandardScaler()
y_train_s = y_scaler.fit_transform(y_train.reshape(-1, 1)).ravel()
# ... train on y_train_s ...
y_pred = y_scaler.inverse_transform(pred_s.reshape(-1, 1)).ravel()
```

`sklearn.compose.TransformedTargetRegressor` automates this.

---

## Pitfalls

- **Scaling before splitting.** Fitting the scaler on the full dataset leaks test statistics. Split first, or put the scaler in a pipeline.
- **Scaling the whole DataFrame including the target, then forgetting.** The Auto MPG experiment standardized `mpg` too, so its RMSE (0.37) is in standard-deviation units, not miles per gallon.
- **Scaling one-hot columns.** Usually unnecessary and makes coefficients harder to read.
- **Tree models don't need scaling.** Splits are threshold comparisons and are unaffected by monotonic rescaling.

## See also

- [Feature scaling theory](/topics/machine-learning/data-preparation/05-feature-scaling)
- [One-hot encoding theory](/topics/machine-learning/data-preparation/03-one-hot-encoding)
- [Support vector regression](/topics/machine-learning/kernel-methods/03-support-vector-regression)
