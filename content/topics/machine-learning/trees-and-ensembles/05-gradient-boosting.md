---
title: "Gradient boosting"
date: 2026-12-02
description: "Gradient boosting as functional gradient descent: constant initialisation, pseudo-residuals, regression trees on residuals, leaf values, shrinkage, and the tuned Iris model."
tags: [machine-learning, ensembles, boosting, gradient-boosting]
lang: python
topic: machine-learning
---

# Gradient boosting

Gradient boosting (Friedman) builds an additive model of small trees, each one fitted to the **negative gradient of the loss** of the ensemble so far. Where AdaBoost re-weights samples, gradient boosting fits **residuals** — which works for any differentiable loss.

---

## Intuition

For squared error the negative gradient is simply the residual $y - F(\mathbf{x})$. So: predict, look at what is left over, fit a small tree to the leftovers, add a *fraction* of it, repeat. Each tree is a step of gradient descent — not in parameter space, but in the space of functions.

---

## The algorithm

Given a differentiable loss $L(y, F(\mathbf{x}))$:

1. **Initialise** with the best constant:

   $$
   F_0(\mathbf{x}) = \arg\min_{\gamma}\sum_{i=1}^{N} L(y_i, \gamma)
   $$

   (the mean for squared error; the class log-odds for cross-entropy).
2. For $m = 1, \dots, M$:
   1. **Pseudo-residuals**:

      $$
      r_{im} = -\left[\frac{\partial L(y_i, F(\mathbf{x}_i))}{\partial F(\mathbf{x}_i)}\right]_{F = F_{m-1} }
      $$

   2. Fit a shallow **regression tree** $h_m$ to the pairs $(\mathbf{x}_i, r_{im})$, giving leaf regions $R_{1m}, \dots, R_{Jm}$.
   3. **Optimal leaf values** by line search:

      $$
      \gamma_{jm} = \arg\min_{\gamma}\sum_{\mathbf{x}_i \in R_{jm} } L\big(y_i, F_{m-1}(\mathbf{x}_i) + \gamma\big)
      $$

   4. **Shrunken update** with learning rate $\nu \in (0, 1]$:

      $$
      F_m(\mathbf{x}) = F_{m-1}(\mathbf{x}) + \nu\sum_{j=1}^{J}\gamma_{jm}\,\mathbb{1}(\mathbf{x} \in R_{jm})
      $$

For $K$ classes, scikit-learn fits $K$ trees per stage (one per class log-odds) with the multinomial cross-entropy.

| Hyperparameter | Role |
|---|---|
| `n_estimators` $M$ | Number of boosting stages |
| `learning_rate` $\nu$ | Shrinkage; smaller needs more stages but generalizes better |
| `max_depth` | Tree size; depth $d$ allows $d$-way feature interactions |
| `subsample` | Fraction of rows per stage (stochastic gradient boosting) |

---

## Worked example: residual fitting by hand

```python
import numpy as np
from sklearn.tree import DecisionTreeRegressor
from sklearn.datasets import load_diabetes

X, y = load_diabetes(return_X_y=True)
F = np.full_like(y, y.mean(), dtype=float)     # F0 = mean
nu = 0.1
for m in range(100):
    residual = y - F                            # negative gradient of squared error / 2
    tree = DecisionTreeRegressor(max_depth=2).fit(X, residual)
    F += nu * tree.predict(X)
    if m % 25 == 0:
        print(m, np.mean((y - F) ** 2).round(1))
```

With scikit-learn on Iris:

```python
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.model_selection import GridSearchCV

grid = {"n_estimators": [10, 50, 100],
        "learning_rate": [0.01, 0.05, 0.1, 0.2],
        "max_depth": [2, 3, 4]}
search = GridSearchCV(GradientBoostingClassifier(random_state=42), grid,
                      cv=5, scoring="accuracy", n_jobs=-1).fit(X_train, y_train)
print(search.best_params_, round(search.best_score_, 4))
```

---

## In the coursework

- Best settings: **10 trees, `max_depth = 2`, learning rate 0.01** (96.19 % CV accuracy).
- Test: **93.33 %** (42/45), macro F1 **0.9332** — the best macro F1 of all four models, tied with the single tree on accuracy.
- Errors were spread more evenly (1 versicolor → virginica, 2 virginica → versicolor) than the single tree's (3 versicolor → virginica).
- Compared with AdaBoost (+4.4 points): depth-2 trees can combine two features in one learner (e.g. petal length *and* width), and the small learning rate moves gently along the loss gradient instead of exponentially re-weighting a few hard points.
- Note that with 10 stages at $\nu = 0.01$ the model is still close to its initial prior — the CV plateau was flat enough that this conservative configuration tied with larger ones.

The report's recommendation: for tabular data with continuous features, gradient tree boosting offers the best balance of accuracy, fine-grained loss optimisation and overfitting control via shrinkage.

---

## Pitfalls

- **Too many stages with a high learning rate** overfit; use `n_iter_no_change` (early stopping) or CV.
- **Sequential training** cannot be parallelised across trees (unlike random forests); for large data use `HistGradientBoostingClassifier`, XGBoost or LightGBM.
- **Tuning burden** — `learning_rate`, `n_estimators` and `max_depth` are strongly coupled.

---

## See also

- [AdaBoost](./04-adaboost)
- [Gradient descent](/topics/machine-learning/foundations/06-gradient-descent)
- [Bagging and random forests](./03-bagging-and-random-forest)
- [scikit-learn trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles)
