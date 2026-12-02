---
title: "scikit-learn: Linear Models"
date: 2026-12-02
description: "LinearRegression, Ridge, Lasso, ElasticNet and LogisticRegression in scikit-learn: parameters, learned attributes, solver and penalty rules, and coefficient comparison."
tags: [python, scikit-learn, linear-regression, regularization, logistic-regression]
lang: python
topic: scikit-learn
---

# Linear Models

All of these live in `sklearn.linear_model` and predict with a weighted sum $\hat{y} = \mathbf{w}^T\mathbf{x} + b$. They differ in the **loss** they minimize and the **penalty** they add.

| Class | Objective | Key hyperparameters |
|---|---|---|
| `LinearRegression` | least squares | `fit_intercept` |
| `Ridge` | least squares + $\alpha\lVert\mathbf{w}\rVert_2^2$ | `alpha` |
| `Lasso` | $\frac{1}{2n}$ least squares + $\alpha\lVert\mathbf{w}\rVert_1$ | `alpha`, `max_iter` |
| `ElasticNet` | $\frac{1}{2n}$ least squares + $\alpha\rho\lVert\mathbf{w}\rVert_1 + \frac{\alpha(1-\rho)}{2}\lVert\mathbf{w}\rVert_2^2$ | `alpha`, `l1_ratio` ($\rho$) |
| `LogisticRegression` | cross-entropy + penalty | `C` (inverse strength), `penalty`, `solver` |

---

## 1. `LinearRegression`

```python
from sklearn.linear_model import LinearRegression

ols = LinearRegression().fit(X_train_scaled, y_train)
print(ols.coef_, ols.intercept_)
```

It solves least squares directly (no learning rate, no iterations to tune).

## 2. `Ridge`, `Lasso`, `ElasticNet`

Always scale first: the penalty treats all coefficients equally, so feature units matter.

```python
import pandas as pd
from sklearn.linear_model import Ridge, Lasso, ElasticNet
from sklearn.preprocessing import StandardScaler

scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)

ridge = Ridge(alpha=10.0).fit(X_train_scaled, y_train)
lasso = Lasso(alpha=0.05).fit(X_train_scaled, y_train)
enet = ElasticNet(alpha=0.1, l1_ratio=0.5).fit(X_train_scaled, y_train)

coefs = pd.DataFrame({
    "OLS": ols.coef_,
    "Ridge": ridge.coef_,
    "Lasso": lasso.coef_,
    "ElasticNet": enet.coef_,
}, index=X.columns)
print(coefs.round(3).loc[["INDUS", "TAX", "RM", "LSTAT"]])
```

```text
          OLS  Ridge  Lasso  ElasticNet
INDUS   0.278  0.082  0.000      -0.031
TAX    -1.767 -1.248 -0.978      -0.624
RM      3.145  3.187  3.193       3.234
LSTAT  -3.612 -3.496 -3.608      -3.404
```

(Boston housing, 80/20 split, `random_state=42`.) Ridge shrinks but never zeroes; Lasso set `INDUS` to exactly zero; Elastic Net shrank the most at these settings.

### Plotting coefficients

```python
import matplotlib.pyplot as plt

coefs[["OLS", "Lasso"]].sort_values("OLS").plot(kind="barh", figsize=(9, 5))
plt.axvline(0, color="black", linestyle="--", linewidth=0.8)
plt.tight_layout()
```

### Sweeping alpha

```python
from sklearn.metrics import mean_squared_error

for a in [0.01, 0.1, 1.0, 2.0]:
    r = Ridge(alpha=a).fit(X_train_scaled, y_train)
    l = Lasso(alpha=a).fit(X_train_scaled, y_train)
    print(a,
          round(mean_squared_error(y_test, r.predict(X_test_scaled)), 4),
          round(mean_squared_error(y_test, l.predict(X_test_scaled)), 4))
```

```text
0.01 24.2913 24.3335
0.1 24.2933 25.6567
1.0 24.3129 27.5777
2.0 24.3346 30.5698
```

Ridge barely moves; Lasso degrades as it removes useful features. Built-in CV variants `RidgeCV`, `LassoCV` and `ElasticNetCV` pick `alpha` by cross-validation in one call.

### `alpha` naming differs from textbooks

scikit-learn's `alpha` is the overall strength (textbooks often say $\lambda$), and `l1_ratio` is the L1 share: `l1_ratio=1` is pure Lasso, `l1_ratio=0` is pure Ridge (use `Ridge` itself for that, ElasticNet warns below about 0.01).

## 3. `LogisticRegression`

```python
from sklearn.linear_model import LogisticRegression

clf = LogisticRegression(C=10.0, max_iter=5000, random_state=42)
clf.fit(X_train_scaled, y_train)
proba = clf.predict_proba(X_test_scaled[:3])   # one column per class
print(clf.classes_, clf.coef_.shape)            # (n_classes, n_features) for multiclass
```

`C` is the **inverse** of regularization strength: small `C` means strong shrinkage. On iris, best CV accuracy rose from 0.875 at `C=0.01` to 0.967 at `C=10` and then flattened.

### Solver and penalty compatibility

| Solver | Penalties | Notes |
|---|---|---|
| `lbfgs` (default) | l2, none | multinomial; good default |
| `newton-cg` | l2, none | multinomial |
| `liblinear` | l1, l2 | binary only in recent releases; wrap in `OneVsRestClassifier` for 3+ classes |
| `saga` | l1, l2, elasticnet, none | needs scaled data and often a large `max_iter` |

In scikit-learn 1.8 and later, the `penalty` argument is deprecated in favour of expressing the penalty through `l1_ratio` and `C`; old code still runs but emits a `FutureWarning`. The coursework kept `penalty` because the assignment asked for it and silenced the warning (see [advanced patterns](/languages/python/scikit-learn/09-advanced-patterns)).

---

## Pitfalls

- **Unscaled input to penalized models.** Shrinkage then depends on units, not importance.
- **Lasso/ElasticNet `ConvergenceWarning`.** Raise `max_iter` (the Auto MPG search used 10,000) or check scaling.
- **Reading `C` like `alpha`.** They move in opposite directions.
- **Expecting regularization to always help.** With 506 rows and 13 features, OLS on Boston was already stable; the best `alpha` was the smallest tried.

## See also

- [Linear regression (OLS) theory](/topics/machine-learning/regression/01-linear-regression-ols)
- [Ridge](/topics/machine-learning/regression/04-regularization-and-ridge), [Lasso](/topics/machine-learning/regression/05-lasso-regression), [Elastic Net](/topics/machine-learning/regression/06-elastic-net)
- [Logistic regression theory](/topics/machine-learning/classification/01-logistic-regression) and [tuning it on iris](/topics/machine-learning/classification/05-tuning-logistic-regression)
