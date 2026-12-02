---
title: "scikit-learn: Advanced Patterns"
date: 2026-12-02
description: "clone, OneVsRestClassifier with nested grid keys, ANOVA feature scoring with f_classif, custom transformers with BaseEstimator and TransformerMixin, warning control, and saving models."
tags: [python, scikit-learn, advanced, custom-transformer, multiclass]
lang: python
topic: scikit-learn
---

# Advanced Patterns

Patterns that showed up once the coursework moved past single models.

---

## 1. `clone`: a fresh, unfitted copy

`clone` copies an estimator's hyperparameters but not its learned state. Use it when re-evaluating a tuned model with a different CV scheme, so nothing fitted earlier leaks in:

```python
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_score

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
scores = cross_val_score(clone(grid_search.best_estimator_), X, y, cv=cv, scoring="accuracy")
```

## 2. `OneVsRestClassifier` and nested parameter names

`liblinear` logistic regression only solves binary problems in recent releases. Wrap it to get one-vs-rest for iris's three classes, and put the wrapper itself into the grid as a pipeline step:

```python
from sklearn.multiclass import OneVsRestClassifier, OneVsOneClassifier
from sklearn.linear_model import LogisticRegression

ovr_block = {
    "scaler": [StandardScaler(), RobustScaler(), MinMaxScaler()],
    "classifier": [OneVsRestClassifier(
        LogisticRegression(solver="liblinear", max_iter=5000, random_state=42))],
    "classifier__estimator__penalty": ["l1", "l2"],
    "classifier__estimator__C": [0.01, 0.1, 1.0, 10.0, 100.0],
}
```

Path: pipeline step `classifier`, the wrapper's `estimator` parameter, then `C`. After fitting, `ovr.estimators_` holds one binary model per class. `OneVsOneClassifier` trains $K(K-1)/2$ pairwise models instead (10 for five classes).

Because results now have two kinds of keys, a small helper reads either:

```python
def get(params, name):
    return params.get(f"classifier__{name}", params.get(f"classifier__estimator__{name}"))

res = pd.DataFrame(grid_search.cv_results_)
res["C"] = res["params"].apply(lambda p: get(p, "C"))
res["penalty"] = res["params"].apply(lambda p: str(get(p, "penalty")))
print(res.groupby("penalty")["mean_test_score"].max().round(4))
```

## 3. Ranking features with `f_classif`

The ANOVA F-test compares between-class variance to within-class variance for each feature:

```python
from sklearn.feature_selection import f_classif, SelectKBest

f_scores, p_values = f_classif(X, y)
print(pd.DataFrame({"Feature": iris.feature_names, "F": f_scores.round(1), "p": p_values})
        .sort_values("F", ascending=False).to_string(index=False))
```

```text
          Feature      F            p
petal length (cm) 1180.2 2.856777e-91
 petal width (cm)  960.0 4.169446e-85
sepal length (cm)  119.3 1.669669e-31
 sepal width (cm)   49.2 4.492017e-17
```

`SelectKBest(f_classif, k=2)` turns the same scores into a pipeline step. Use `f_regression` for continuous targets.

## 4. Writing a custom transformer

Inherit from `BaseEstimator` (gives `get_params`/`set_params`) and `TransformerMixin` (gives `fit_transform`). Learned state goes in attributes ending with `_`:

```python
import numpy as np
from sklearn.base import BaseEstimator, TransformerMixin

class AddSquares(BaseEstimator, TransformerMixin):
    """Append squared copies of selected columns (e.g. weight squared for Auto MPG)."""

    def __init__(self, columns=None):
        self.columns = columns          # store args unchanged; no logic in __init__

    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.columns_ = list(range(X.shape[1])) if self.columns is None else list(self.columns)
        self.n_features_in_ = X.shape[1]
        return self

    def transform(self, X):
        X = np.asarray(X, dtype=float)
        return np.hstack([X, X[:, self.columns_] ** 2])

pipe = make_pipeline(AddSquares(columns=[3]), StandardScaler(), LinearRegression())
```

The Auto MPG residuals showed a U-shape caused by the curved `mpg` vs `weight` relationship; a squared-weight feature like this is the natural fix. For one-off functions, `FunctionTransformer(np.log1p)` saves writing a class, and `PolynomialFeatures(degree=2)` adds all squares and interactions.

## 5. Controlling warnings

Big grids can flood a notebook with warnings. Filter only the categories you understand:

```python
import warnings
from sklearn.exceptions import ConvergenceWarning

warnings.filterwarnings("ignore", category=ConvergenceWarning)  # saga/lasso hitting max_iter
warnings.filterwarnings("ignore", category=FutureWarning)       # 'penalty' deprecation, sklearn >= 1.8
```

Prefer a scoped `with warnings.catch_warnings():` block so the filter does not hide problems elsewhere, and treat a `ConvergenceWarning` on your final model as a signal to raise `max_iter` or fix scaling.

## 6. Configuration and output format

```python
import sklearn
sklearn.set_config(transform_output="pandas")   # every transformer returns DataFrames
```

## 7. Persisting a fitted model

```python
import joblib

joblib.dump(best_model, "iris_logreg.joblib")
model = joblib.load("iris_logreg.joblib")
```

Load with the same scikit-learn version that saved it; pickles are not guaranteed portable across versions. For a version-independent format, look at `skops` or ONNX export.

---

## Pitfalls

- **Logic in `__init__`.** `clone` and grid search rebuild estimators from constructor arguments; any computation there is skipped or breaks.
- **Blanket `warnings.filterwarnings("ignore")`.** It hides data-leak and dtype warnings too.
- **`f_classif` sees linear separation only** per feature, one at a time; it says nothing about interactions.

## See also

- [Multiclass strategies (OvR and OvO)](/topics/machine-learning/classification/04-multiclass-strategies)
- [Tuning logistic regression on iris](/topics/machine-learning/classification/05-tuning-logistic-regression)
- [Pipelines](/languages/python/scikit-learn/03-pipelines-and-column-transformer)
