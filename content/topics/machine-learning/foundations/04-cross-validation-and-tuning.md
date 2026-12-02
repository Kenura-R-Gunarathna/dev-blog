---
title: "Cross-validation and hyperparameter tuning"
date: 2026-12-02
description: "k-fold and stratified cross-validation, why they beat a single split, and how grid search uses them to choose hyperparameters without leaking test data."
tags: [machine-learning, foundations, cross-validation, hyperparameter-tuning]
lang: python
topic: machine-learning
---

# Cross-validation and hyperparameter tuning

A single train/test split gives one noisy number. Cross-validation (CV) repeats the split several times so that every sample is used for both training and validation, giving a mean score *and* a measure of its spread.

---

## Intuition

If you judge a model on one random test split you may be lucky (easy samples landed in the test set) or unlucky. Cross-validation averages over several splits, removing most of that luck. It is also the standard way to pick hyperparameters: whichever setting has the best *average validation* score wins.

---

## k-fold cross-validation

The training data are shuffled and cut into $k$ equal **folds**. In round $i$, fold $i$ is the validation set and the other $k-1$ folds are used for training:

```mermaid
flowchart LR
    subgraph R1["Round 1"]
        A1["Fold 1 validate"] --- B1["Folds 2-3 train"]
    end
    subgraph R2["Round 2"]
        A2["Fold 2 validate"] --- B2["Folds 1, 3 train"]
    end
    subgraph R3["Round 3"]
        A3["Fold 3 validate"] --- B3["Folds 1-2 train"]
    end
    R1 --> S["Average the k scores"]
    R2 --> S
    R3 --> S
```

$$
\text{CV score} = \frac{1}{k}\sum_{i=1}^{k} \text{score}_i, \qquad
\text{spread} = \text{std}(\text{score}_1, \dots, \text{score}_k)
$$

- **Stratified k-fold** keeps class proportions in each fold — the default in scikit-learn when the estimator is a classifier and `cv` is an integer.
- Typical choices are $k = 3, 5, 10$. Larger $k$ means more training data per round but more fits.

**Why it matters**

1. Removes split luck — one fold can be much harder than others.
2. Measures stability — the standard deviation tells you how much the score could move on new data.
3. Uses data efficiently — important for small sets like Boston Housing ($n = 506$) or Iris ($n = 150$).
4. Gives a fair basis for tuning hyperparameters without touching the test set.

---

## Grid search with cross-validation

Hyperparameter tuning evaluates every combination in a grid with k-fold CV on the **training** set only, picks the best mean score, refits on the whole training set and only then touches the test set.

```mermaid
flowchart TD
    G["Parameter grid"] --> L["For each combination"]
    L --> CV["k-fold CV on training data"]
    CV --> M["Mean validation score"]
    M --> B["Pick the best combination"]
    B --> RF["Refit on full training set"]
    RF --> T["Evaluate once on test set"]
```

---

## Worked example: 3-fold CV on Boston Housing

```python
import numpy as np
import pandas as pd
from sklearn.model_selection import KFold, cross_validate
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression, Lasso

raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston",
                  sep=r"\s+", skiprows=22, header=None)
X = np.hstack([raw.values[::2, :], raw.values[1::2, :2]])
y = raw.values[1::2, 2]

kf = KFold(n_splits=3, shuffle=True, random_state=42)
scoring = {"mse": "neg_mean_squared_error", "r2": "r2"}

for name, model in [("OLS", LinearRegression()), ("Lasso", Lasso(alpha=0.01))]:
    pipe = make_pipeline(StandardScaler(), model)   # scaler refit inside every fold
    res = cross_validate(pipe, X, y, cv=kf, scoring=scoring)
    mse = -res["test_mse"]
    print(f"{name}: MSE {mse.mean():.3f} +/- {mse.std():.3f}, R2 {res['test_r2'].mean():.3f}")
```

```text
OLS: MSE 23.194 +/- 2.949, R2 0.724
Lasso: MSE 23.184 +/- 2.985, R2 0.724
```

A grid search over Elastic Net settings:

```python
from sklearn.model_selection import GridSearchCV
from sklearn.linear_model import ElasticNet

param_grid = {
    "alpha": [0.001, 0.01, 0.1, 0.5, 1.0, 5.0, 10.0],
    "l1_ratio": [0.1, 0.3, 0.5, 0.7, 0.9, 0.95, 0.99, 1.0],
}
search = GridSearchCV(ElasticNet(max_iter=10000), param_grid,
                      scoring="neg_mean_squared_error", cv=5, n_jobs=-1)
# search.fit(X_train, y_train); search.best_params_, search.best_estimator_
```

---

## In the coursework

- **Boston, 3-fold CV**: per-fold MSEs were about 20.6, 27.3 and 21.6. One fold was much harder (it collected outliers and capped \$50k prices), so the spread (≈ 3) is a realistic error bar, while $R^2$ was very stable (std ≈ 0.01). Lasso with $\alpha = 0.01$ was indistinguishable from OLS.
- **Auto MPG, Elastic Net**: a 56-combination grid with 5-fold CV chose $\alpha = 0.01$, `l1_ratio` $= 0.1$ (CV RMSE 0.4481 vs 0.4487 for plain OLS) — tuning confirmed that almost no regularization was needed.
- **Iris, logistic regression**: 144 configurations (solver × penalty × $C$ × scaler) × 5 folds; 43 of them tied at 96.67 % — the optimum is a *plateau*, not a single point.
- **Iris, trees and ensembles**: AdaBoost, gradient boosting and random forest all reached 96.19 % CV accuracy, yet their test accuracies ranged from 88.9 % to 93.3 % — a reminder that small test sets are noisy.

---

## Pitfalls

- **Preprocessing outside the folds.** Scale *inside* a pipeline so each fold fits its own scaler; otherwise validation data leak into training.
- **Optimum on the edge of the grid.** If the best $\alpha$ is the smallest value tried (as with Ridge/Lasso on Boston), extend the grid before concluding.
- **Over-reading tiny differences.** Differences smaller than the CV standard deviation are noise.
- **Negative scores.** scikit-learn maximizes scores, so errors appear as `neg_mean_squared_error`; flip the sign before reporting.

---

## See also

- [Train, validation and test sets](./02-train-validation-test-split)
- [Elastic Net](/topics/machine-learning/regression/06-elastic-net)
- [Tuning logistic regression](/topics/machine-learning/classification/05-tuning-logistic-regression)
- [scikit-learn model selection](/languages/python/scikit-learn/04-model-selection)
