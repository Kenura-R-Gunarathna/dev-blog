---
title: "scikit-learn: The Estimator API"
date: 2026-12-02
description: "How every scikit-learn model shares fit, predict, transform and score, how hyperparameters differ from learned attributes, and how X and y must be shaped."
tags: [python, scikit-learn, api, basics]
lang: python
topic: scikit-learn
---

# The Estimator API

Every object in scikit-learn follows one contract. Once you know it for `LinearRegression`, you know it for `SVC`, `RandomForestClassifier` and `StandardScaler`.

| Method | Who has it | What it does |
|---|---|---|
| `fit(X, y)` | all estimators | learns parameters from data, returns `self` |
| `predict(X)` | models (regressors, classifiers) | returns predictions for new rows |
| `predict_proba(X)` | most classifiers | class probabilities, shape `(n_samples, n_classes)` |
| `transform(X)` | transformers (scalers, encoders) | returns transformed features |
| `fit_transform(X)` | transformers | `fit` then `transform` in one call |
| `score(X, y)` | models | R² for regressors, accuracy for classifiers |
| `get_params()` / `set_params()` | all | read or change hyperparameters |

---

## 1. Data shape: `X` is 2-D, `y` is 1-D

`X` must be a 2-D table of shape `(n_samples, n_features)`; `y` is a 1-D vector of length `n_samples`. Both NumPy arrays and pandas objects work.

```python
import numpy as np
from sklearn.model_selection import train_test_split

X, y = np.arange(10).reshape((5, 2)), range(5)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.33, random_state=42)
print(X_train.shape, X_test.shape)
```

A single feature still needs two dimensions: use `X[:, None]` or `df[["col"]]` (double brackets) rather than `df["col"]`.

## 2. Hyperparameters go in the constructor, learned values end in `_`

```python
from sklearn.linear_model import Ridge

ridge = Ridge(alpha=10.0)        # hyperparameter: chosen by you
print(ridge.get_params()["alpha"])
```

After `fit`, the model gains attributes with a trailing underscore, for example `coef_`, `intercept_`, `classes_`, `n_features_in_`, `feature_names_in_` (when fitted on a DataFrame). Accessing them before fitting raises `NotFittedError`.

## 3. The full cycle on the Boston housing data

This is the exact shape of the first coursework experiment: split, fit, predict, evaluate.

```python
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_squared_error, r2_score

raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston", sep=r"\s+", skiprows=22, header=None)
data = np.hstack([raw.values[::2, :], raw.values[1::2, :2]])
target = raw.values[1::2, 2]
cols = ["CRIM", "ZN", "INDUS", "CHAS", "NOX", "RM", "AGE",
        "DIS", "RAD", "TAX", "PTRATIO", "B", "LSTAT"]
X = pd.DataFrame(data, columns=cols)
y = pd.Series(target, name="MEDV")

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.33, random_state=42)

model = LinearRegression()
model.fit(X_train, y_train)          # learn coef_ and intercept_
y_pred = model.predict(X_test)       # use them

print(f"MSE: {mean_squared_error(y_test, y_pred):.3f}")
print(f"R²:  {r2_score(y_test, y_pred):.3f}")
print(f"score(): {model.score(X_test, y_test):.3f}")   # same as r2_score
```

```text
MSE: 20.724
R²:  0.726
score(): 0.726
```

Inspect what the model learned:

```python
coefs = pd.Series(model.coef_, index=model.feature_names_in_).sort_values()
print(coefs)
print("intercept:", model.intercept_)
```

## 4. Transformers: `fit` on train, `transform` everywhere

Transformers learn statistics (a mean, a standard deviation, a category list) in `fit` and apply them in `transform`.

```python
from sklearn.preprocessing import StandardScaler

scaler = StandardScaler()
X_train_s = scaler.fit_transform(X_train)   # learns mean_ and scale_ from train only
X_test_s = scaler.transform(X_test)         # reuses the train statistics
print(scaler.mean_[:3], scaler.scale_[:3])
```

## 5. Method chaining

`fit` returns the estimator, so one-liners are idiomatic:

```python
m = LinearRegression().fit(X_train, y_train)
```

## 6. Changing hyperparameters

```python
ridge = Ridge().set_params(alpha=0.01)
```

`set_params` is what `GridSearchCV` calls internally for every candidate, and with pipelines you address nested parameters as `step__param` (see [pipelines](/languages/python/scikit-learn/03-pipelines-and-column-transformer)).

---

## Pitfalls

- **Calling `fit_transform` on the test set.** That re-learns the statistics from test data and silently leaks information. Use `transform` on test data.
- **Passing a 1-D `X`.** `model.fit(df["RM"], y)` fails; use `df[["RM"]]`.
- **Reading `coef_` on unscaled data as feature importance.** Coefficients depend on units. Standardize first if you want to compare them.
- **Trusting `score` without knowing what it is.** It is R² for regressors and accuracy for classifiers, not MSE or F1.

## See also

- [Preprocessing](/languages/python/scikit-learn/02-preprocessing)
- [Linear regression theory (OLS)](/topics/machine-learning/regression/01-linear-regression-ols)
- [Train, validation and test splits](/topics/machine-learning/foundations/02-train-validation-test-split)
