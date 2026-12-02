---
title: "scikit-learn: Model Selection (Splits, Cross-Validation, GridSearchCV)"
date: 2026-12-02
description: "train_test_split, KFold and StratifiedKFold, cross_val_score and cross_validate, and GridSearchCV with list-of-dict grids and cv_results_ analysis, using real coursework numbers."
tags: [python, scikit-learn, cross-validation, grid-search, hyperparameters]
lang: python
topic: scikit-learn
---

# Model Selection: Splits, Cross-Validation and GridSearchCV

`sklearn.model_selection` answers two questions: **how well will this model do on unseen data?** and **which hyperparameters should it use?**

---

## 1. `train_test_split`

```python
from sklearn.model_selection import train_test_split

X_train, X_test, y_train, y_test = train_test_split(
    X, y,
    test_size=0.2,      # float = fraction, int = absolute count
    random_state=42,    # reproducible shuffle
    stratify=y,         # keep class proportions (classification only)
)
```

| Parameter | Meaning |
|---|---|
| `test_size` / `train_size` | fraction or count; default test fraction is 0.25 |
| `random_state` | seed for the shuffle |
| `shuffle` | default `True`; must be `True` if `stratify` is used |
| `stratify` | labels whose proportions are preserved in both parts |

### Sweeping `test_size`

The first assignment refit `LinearRegression` on Boston housing for `test_size` from 0.1 to 0.9:

```python
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

def evaluate(split):
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=split, random_state=42)
    m = LinearRegression().fit(X_tr, y_tr)
    return {
        "MSE (Train)": mean_squared_error(y_tr, m.predict(X_tr)),
        "MSE (Test)": mean_squared_error(y_te, m.predict(X_te)),
    }

splits = [round(s, 1) for s in np.arange(0.1, 1.0, 0.1)]
results = pd.DataFrame({s: evaluate(s) for s in splits}).T.round(3)
print(results)
```

```text
     MSE (Train)  MSE (Test)
0.1       22.738      14.996
0.2       21.641      24.291
0.3       22.545      21.517
0.5       19.977      25.175
0.9       19.861      28.014
```

(rows 0.4 and 0.6 to 0.8 omitted). A tiny test set (0.1, 51 rows) gives a lucky low error; a tiny training set (0.9, 50 rows) generalizes worse.

## 2. K-fold splitters

```python
from sklearn.model_selection import KFold, StratifiedKFold

kf = KFold(n_splits=3, shuffle=True, random_state=42)           # regression
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)  # classification

for fold, (tr_idx, va_idx) in enumerate(kf.split(X), start=1):
    print(fold, len(tr_idx), len(va_idx))
```

Passing an integer such as `cv=5` to any CV helper uses `StratifiedKFold` for classifiers and plain `KFold` (no shuffle) otherwise.

## 3. `cross_val_score` (one metric)

```python
from sklearn.base import clone
from sklearn.model_selection import cross_val_score

scores = cross_val_score(clone(best_model), X, y, cv=skf, scoring="accuracy")
print(scores.round(3), "->", f"{scores.mean():.4f} +/- {scores.std():.4f}")
```

```text
[1.    0.967 0.933 0.967 0.967] -> 0.9667 +/- 0.0211
```

That was the tuned iris logistic regression re-checked on all 150 flowers, a sanity check on a perfect 30-sample test score.

## 4. `cross_validate` (several metrics, more detail)

```python
from sklearn.model_selection import cross_validate
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

lr_pipeline = make_pipeline(StandardScaler(), LinearRegression())
scoring = {"mse": "neg_mean_squared_error", "r2": "r2"}

cv_results = cross_validate(lr_pipeline, X, y, cv=kf, scoring=scoring)
mse = -cv_results["test_mse"]     # flip the sign back
r2 = cv_results["test_r2"]
for i in range(3):
    print(f"Fold {i+1} -> MSE: {mse[i]:.4f} | R²: {r2[i]:.4f}")
print(f"Average MSE : {mse.mean():.4f} (± {mse.std():.4f})")
```

```text
Fold 1 -> MSE: 20.5950 | R²: 0.7262
Fold 2 -> MSE: 27.3173 | R²: 0.7132
Fold 3 -> MSE: 21.6689 | R²: 0.7334
Average MSE : 23.1938 (± 2.9486)
```

Keys in the result dict are `test_<name>`, plus `fit_time` and `score_time`; add `return_train_score=True` for `train_<name>`, or `return_estimator=True` to keep the fitted fold models.

### Why `neg_` metrics?

scikit-learn's scorers always **maximize**. Errors are therefore negated (`neg_mean_squared_error`, `neg_root_mean_squared_error`, `neg_mean_absolute_error`). Multiply by −1 when reporting.

## 5. `GridSearchCV`

```python
from sklearn.linear_model import ElasticNet
from sklearn.model_selection import GridSearchCV

param_grid = {
    "alpha": [0.001, 0.01, 0.1, 0.5, 1.0, 5.0, 10.0],
    "l1_ratio": [0.1, 0.3, 0.5, 0.7, 0.9, 0.95, 0.99, 1.0],
}
grid_search = GridSearchCV(
    ElasticNet(random_state=42, max_iter=10000),
    param_grid=param_grid,
    scoring="neg_mean_squared_error",
    cv=5,
    n_jobs=-1,
)
grid_search.fit(X_train, y_train)

print(grid_search.best_params_)
print(f"Best CV RMSE: {np.sqrt(-grid_search.best_score_):.4f}")
best_model = grid_search.best_estimator_     # refit on all of X_train
```

```text
{'alpha': 0.01, 'l1_ratio': 0.1}
Best CV RMSE: 0.4481
```

(Auto MPG with everything standardized, 56 combinations.) With the default `refit=True`, `best_estimator_` is already retrained on the whole training set and `grid_search.predict` uses it.

### List-of-dicts grids for valid combinations

Not every solver supports every penalty. A list of dicts searches several sub-grids and skips the invalid pairs:

```python
param_grid = [
    {"classifier__solver": ["lbfgs", "newton-cg"],
     "classifier__penalty": ["l2"],
     "classifier__C": [0.01, 0.1, 1, 10, 100]},
    {"classifier__solver": ["saga"],
     "classifier__penalty": ["l1", "l2"],
     "classifier__C": [0.01, 0.1, 1, 10, 100]},
    {"classifier__solver": ["saga"],
     "classifier__penalty": ["elasticnet"],
     "classifier__C": [0.01, 0.1, 1, 10, 100],
     "classifier__l1_ratio": [0.2, 0.5, 0.8]},
    {"classifier__solver": ["lbfgs", "newton-cg", "saga"],
     "classifier__penalty": [None]},          # C is meaningless here
]
```

The same trick was used for SVC: `degree` only goes into the `poly` sub-grid and `gamma` is left out of the `linear` one.

### Reading `cv_results_`

```python
import seaborn as sns

cv = pd.DataFrame(grid_search.cv_results_)
cv["mean_test_rmse"] = np.sqrt(-cv["mean_test_score"])
pivot = cv.pivot(index="param_alpha", columns="param_l1_ratio", values="mean_test_rmse")
sns.heatmap(pivot, annot=True, fmt=".4f", cmap="viridis_r")
```

Useful columns: `params`, `param_<name>`, `mean_test_score`, `std_test_score`, `rank_test_score`. Sorting by mean then std shows whether the "best" model is a sharp peak or one of many ties; for iris logistic regression 43 of 144 configurations tied at 0.9667.

`RandomizedSearchCV` has the same interface but samples `n_iter` candidates, which scales better to large grids.

---

## Pitfalls

- **Tuning on the test set.** The Boston regularization sweep picked `alpha` by test MSE; it is a quick exercise, but properly the test set should be touched once, after a CV-based search.
- **Grid optimum on the edge.** If the best value is the smallest or largest in the grid, extend the grid before trusting it.
- **Expensive grids.** Grid size multiplies: SVR on 16,512 rows was tuned on a 2,500-row subset with `cv=3`, then the winner was refit on the full training set.
- **`error_score`.** Invalid combinations become NaN scores by default; `error_score="raise"` surfaces them immediately.

## See also

- [Cross-validation and tuning theory](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [Pipelines](/languages/python/scikit-learn/03-pipelines-and-column-transformer)
- [Metrics](/languages/python/scikit-learn/08-metrics)
