---
title: "scikit-learn: Support Vector Machines (SVC and SVR)"
date: 2026-12-02
description: "Using SVC and SVR in scikit-learn: kernels, C, gamma, degree and coef0, scaling inside a pipeline, per-kernel grid searches, and fitting SVR on large data."
tags: [python, scikit-learn, svm, svc, svr, kernels]
lang: python
topic: scikit-learn
---

# Support Vector Machines: `SVC` and `SVR`

`sklearn.svm.SVC` (classification) and `SVR` (regression) are kernel SVMs backed by libsvm. They are distance-based, so **always scale** the features.

| Parameter | Used by kernel | Effect |
|---|---|---|
| `C` | all | penalty for margin violations; large `C` = narrow margin, risk of overfitting |
| `kernel` | | `"linear"`, `"poly"`, `"rbf"` (default), `"sigmoid"`, or a callable |
| `gamma` | rbf, poly, sigmoid | reach of each support vector; `"scale"` (default) = 1 / (n_features × X.var()) |
| `degree` | poly | polynomial order |
| `coef0` | poly, sigmoid | the constant $r$ in the kernel |
| `epsilon` | SVR only | width of the no-penalty tube around predictions |

---

## 1. Baseline `SVC` on iris

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.30, random_state=42, stratify=y)

baseline = Pipeline([("scaler", StandardScaler()), ("svm", SVC(random_state=42))])
baseline.fit(X_train, y_train)
print(f"{baseline.score(X_test, y_test) * 100:.2f}%")
```

```text
93.33%
```

## 2. One sub-grid per kernel

Only pass the parameters each kernel actually uses, otherwise the grid wastes time on duplicates:

```python
from sklearn.model_selection import GridSearchCV

param_grid = [
    {"svm__kernel": ["linear"], "svm__C": [0.1, 1, 10, 100]},
    {"svm__kernel": ["rbf"], "svm__C": [0.1, 1, 10, 100],
     "svm__gamma": ["scale", "auto", 0.01, 0.1, 1]},
    {"svm__kernel": ["poly"], "svm__C": [0.1, 1, 10, 100],
     "svm__degree": [2, 3, 4], "svm__gamma": ["scale", "auto", 0.1, 1]},
    {"svm__kernel": ["sigmoid"], "svm__C": [0.1, 1, 10, 100],
     "svm__gamma": ["scale", "auto", 0.01, 0.1, 1]},
]
grid = GridSearchCV(baseline, param_grid, cv=5, scoring="accuracy")
grid.fit(X_train, y_train)
print(grid.best_params_, f"CV={grid.best_score_:.4f}", f"test={grid.score(X_test, y_test):.4f}")
```

```text
{'svm__C': 100, 'svm__kernel': 'linear'} CV=0.9810 test=0.9333
```

Every kernel family reached 98.10% CV accuracy; the linear one won the tie-break and also scored best on the test set.

### Inspecting the fitted SVM

```python
svm = grid.best_estimator_.named_steps["svm"]
print(svm.n_support_)          # support vectors per class
print(svm.support_vectors_.shape)
print(svm.coef_)               # only exists for kernel="linear"
```

Multiclass `SVC` trains one-vs-one internally ($K(K-1)/2$ models); `decision_function_shape="ovr"` (the default) just reshapes the output.

## 3. `SVR` on California housing

```python
from sklearn.datasets import fetch_california_housing
from sklearn.svm import SVR
from sklearn.metrics import root_mean_squared_error, r2_score

X, y = fetch_california_housing(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.20, random_state=42)

svr_pipe = Pipeline([("scaler", StandardScaler()), ("svr", SVR())])
svr_grid = [
    {"svr__kernel": ["rbf"], "svr__C": [1, 10, 50], "svr__gamma": ["scale", 0.1, 0.5]},
    {"svr__kernel": ["linear"], "svr__C": [0.1, 1.0]},
    {"svr__kernel": ["poly"], "svr__C": [1, 10], "svr__degree": [2, 3]},
    {"svr__kernel": ["sigmoid"], "svr__C": [0.1, 1.0]},
]
search = GridSearchCV(svr_pipe, svr_grid, cv=3, scoring="neg_root_mean_squared_error")
search.fit(X_train[:2500], y_train[:2500])     # tune on a subset: SVR scales roughly quadratically
print(search.best_params_, f"CV RMSE={-search.best_score_:.4f}")
```

```text
{'svr__C': 10, 'svr__gamma': 0.1, 'svr__kernel': 'rbf'} CV RMSE=0.5802
```

Refit the winner on all 16,512 training rows and evaluate once:

```python
final = Pipeline([("scaler", StandardScaler()), ("svr", SVR(kernel="rbf", C=10.0, gamma=0.1))])
final.fit(X_train, y_train)
pred = final.predict(X_test)
print(f"RMSE={root_mean_squared_error(y_test, pred):.4f}  R²={r2_score(y_test, pred):.4f}")
```

```text
RMSE=0.5757  R²=0.7471
```

The target is in units of 100,000 dollars, so the RMSE is roughly 57,600 dollars.

---

## Pitfalls

- **No scaling.** Raw California features gave R² of −0.031 with SVR.
- **Big data.** Kernel SVM training is between $O(n^2)$ and $O(n^3)$. Tune on a subset, or use `LinearSVC` / `SGDRegressor` / `sklearn.kernel_approximation` for very large sets.
- **`probability=True`.** Needed for `predict_proba` on `SVC`, but runs an extra internal CV and is slow; `decision_function` is usually enough.
- **Sigmoid kernel is not always a valid kernel.** It only behaves for some `gamma`/`coef0` values and is rarely the best choice.

## See also

- [SVM maximum margin theory](/topics/machine-learning/kernel-methods/01-svm-maximum-margin)
- [Kernel trick and kernels](/topics/machine-learning/kernel-methods/02-kernel-trick-and-kernels)
- [Support vector regression](/topics/machine-learning/kernel-methods/03-support-vector-regression)
- [Preprocessing: scaler comparison](/languages/python/scikit-learn/02-preprocessing)
