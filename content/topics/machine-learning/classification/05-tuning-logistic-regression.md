---
title: "Tuning logistic regression on Iris"
date: 2026-12-02
description: "Searching penalty, C, solver and scaler for logistic regression on Iris with a leak-free pipeline, reading the plateau of tied results, and judging a perfect test score."
tags: [machine-learning, classification, logistic-regression, hyperparameter-tuning, iris]
lang: python
topic: machine-learning
---

# Tuning logistic regression on Iris

`LogisticRegression` exposes three hyperparameters that interact: the **penalty** type, its inverse strength **$C$**, and the **solver** that optimises the cost. This page explains each and walks through a full, leak-free search.

---

## The hyperparameters

The regularized cost (L2 case) in scikit-learn is

$$
\min_{\mathbf{w}, b}\ \frac{1}{2}\lVert\mathbf{w}\rVert_2^2 + C\sum_{i=1}^{m} L_\text{CE}(\hat{y}_i, y_i)
$$

so **$C$ is the inverse of regularization strength**: small $C$ → strong penalty, simpler model; large $C$ → weak penalty, closer fit.

| `penalty` | Effect |
|---|---|
| `l2` | Shrinks all weights (default) |
| `l1` | Sparse weights (feature selection) |
| `elasticnet` | Mix, controlled by `l1_ratio` |
| `None` | No penalty; $C$ is ignored |

| Solver | Supported penalties | Notes |
|---|---|---|
| `lbfgs` | l2, None | Default; quasi-Newton; multinomial |
| `newton-cg` | l2, None | Newton method; multinomial |
| `liblinear` | l1, l2 | Coordinate descent; binary only → wrap in OvR for multiclass |
| `saga` | l1, l2, elasticnet, None | Stochastic average gradient; likes scaled data |

Invalid combinations raise errors, so the grid is written as a **list of sub-grids**. In scikit-learn ≥ 1.8 the `penalty` argument is deprecated in favour of `l1_ratio`-based control, so warnings may appear.

### Feature separability first

The ANOVA F-test (`f_classif`) ranks features by between-class variance divided by within-class variance:

| Feature | F | p-value |
|---|---|---|
| petal length | 1180.2 | $2.9\times10^{-91}$ |
| petal width | 960.0 | $4.2\times10^{-85}$ |
| sepal length | 119.3 | $1.7\times10^{-31}$ |
| sepal width | 49.2 | $4.5\times10^{-17}$ |

Petal measurements dominate, which already suggests a simple linear model will do very well.

---

## Worked example

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split, GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, RobustScaler, MinMaxScaler
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y)

pipe = Pipeline([("scaler", StandardScaler()),
                 ("classifier", LogisticRegression(max_iter=5000, random_state=42))])
scalers = [StandardScaler(), RobustScaler(), MinMaxScaler()]
Cs = [0.01, 0.1, 1.0, 10.0, 100.0]

param_grid = [
    {"scaler": scalers, "classifier__solver": ["lbfgs", "newton-cg"],
     "classifier__penalty": ["l2"], "classifier__C": Cs},
    {"scaler": scalers,
     "classifier": [OneVsRestClassifier(LogisticRegression(solver="liblinear", max_iter=5000))],
     "classifier__estimator__penalty": ["l1", "l2"], "classifier__estimator__C": Cs},
    {"scaler": scalers, "classifier__solver": ["saga"],
     "classifier__penalty": ["l1", "l2"], "classifier__C": Cs},
    {"scaler": scalers, "classifier__solver": ["saga"], "classifier__penalty": ["elasticnet"],
     "classifier__C": Cs, "classifier__l1_ratio": [0.2, 0.5, 0.8]},
    {"scaler": scalers, "classifier__solver": ["lbfgs", "newton-cg", "saga"],
     "classifier__penalty": [None]},
]

search = GridSearchCV(pipe, param_grid, cv=5, scoring="accuracy", n_jobs=-1)
search.fit(X_train, y_train)
print(search.best_params_, round(search.best_score_, 4))
```

Because the scaler lives inside the pipeline, it is re-fitted on each training fold; the test set is untouched until the end.

---

## In the coursework

- **144 configurations × 5 folds** were evaluated. The winner: `StandardScaler`, `lbfgs`, `l2`, $C = 10$ — **96.67 % CV accuracy** — but **43 configurations tied** for that score. The optimum is a flat plateau, so the simplest tied option was kept.

| $C$ (L2) | 0.01 | 0.1 | 1 | 10 | 100 |
|---|---|---|---|---|---|
| Best CV accuracy | 0.875 | 0.925 | 0.958 | 0.967 | 0.967 |

- **$C$ mattered most**: very small $C$ over-regularizes and underfits; above $C = 10$ accuracy plateaus. Iris is small and nearly linearly separable, so little regularization is needed.
- **Penalty barely mattered** (95.8–96.7 %): with only 4 informative features, L1 sparsity has nothing to remove.
- **Solver changed speed, not results**: lbfgs, newton-cg and saga converged to the same L2 solution; the OvR liblinear variant was slightly lower.
- **Test set**: all **30/30** flowers correct — a perfectly diagonal confusion matrix and a classification report of 1.00 everywhere.
- **Sanity check**: one error on 30 samples costs 3.3 points, so 100 % is partly luck. Re-running 5-fold stratified CV on all 150 samples gave **96.7 % ± 2.1 %** (about 5 errors in 150, presumably versicolor/virginica). CV and test agree, so there is no sign of overfitting.
- A follow-up on an **extended Iris dataset** from Kaggle (1,200 rows, 19 numeric features plus a categorical `soil_type`) used a `ColumnTransformer` (scaling + one-hot) inside the same kind of search and reached ≈ 100 % on 240 test samples.

---

## Pitfalls

- **Invalid solver/penalty pairs** — build separate sub-grids instead of one big grid.
- **`ConvergenceWarning`** — raise `max_iter` (5000 was used) and scale the features.
- **Picking a "winner" from a tie** and over-interpreting it.
- **Trusting 100 % on 30 samples** — confirm with cross-validation.

---

## See also

- [Cross-validation and tuning](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [Multiclass strategies](./04-multiclass-strategies)
- [Confusion matrix and metrics](./03-confusion-matrix-and-metrics)
- [scikit-learn pipelines and ColumnTransformer](/languages/python/scikit-learn/03-pipelines-and-column-transformer)
- [scikit-learn advanced patterns](/languages/python/scikit-learn/09-advanced-patterns)
