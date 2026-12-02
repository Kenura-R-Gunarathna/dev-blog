---
title: "Regularization and Ridge regression"
date: 2026-12-02
description: "Why penalising coefficient size helps, the Ridge (L2) objective and its closed-form solution, and how Ridge behaved on Boston Housing."
tags: [machine-learning, regression, regularization, ridge]
lang: python
topic: machine-learning
---

# Regularization and Ridge regression

Regularization adds a penalty on the size of the coefficients to the least-squares objective. It accepts a little bias in exchange for a large drop in variance, and it keeps the solution stable when features are correlated.

---

## Why regularize?

1. **Bias–variance trade-off.** OLS is unbiased but can have high variance. Shrinking coefficients deliberately adds bias and usually lowers test error when variance dominates.
2. **Multicollinearity.** Correlated features make $X^\top X$ ill-conditioned, so OLS coefficients swing wildly. A penalty stabilises the inversion.
3. **More features than samples** ($p > n$). $X^\top X$ is singular and OLS has no unique solution; a penalty guarantees one.
4. **Interpretability.** $L_1$-type penalties set uninformative coefficients exactly to zero (see [Lasso](./05-lasso-regression)).
5. **Prerequisite: standardize.** Penalties are scale-dependent — a feature in small units needs a large coefficient and would be punished unfairly.

All regularized linear models share the form

$$
\text{Loss} = \underbrace{\lVert \mathbf{y} - X\boldsymbol{\beta} \rVert_2^2}_{\text{RSS} } + \underbrace{\text{Penalty}(\boldsymbol{\beta})}_{\text{shrinks }\boldsymbol{\beta} }
$$

The intercept is never penalised.

---

## Ridge (L2) regression

$$
\hat{\boldsymbol{\beta} }_\text{ridge} = \arg\min_{\boldsymbol{\beta} } \lVert \mathbf{y} - X\boldsymbol{\beta} \rVert_2^2 + \alpha \sum_{j=1}^{p} \beta_j^2
$$

### Closed-form derivation

Setting the gradient to zero, exactly as for OLS:

$$
-2X^\top(\mathbf{y} - X\boldsymbol{\beta}) + 2\alpha\boldsymbol{\beta} = \mathbf{0}
\;\Longrightarrow\;
\boxed{\hat{\boldsymbol{\beta} }_\text{ridge} = (X^\top X + \alpha I)^{-1} X^\top \mathbf{y} }
$$

Adding $\alpha I$ to $X^\top X$ raises every eigenvalue by $\alpha$, so the matrix is always invertible for $\alpha > 0$ — this is the algebraic reason Ridge cures multicollinearity.

### Geometry

Ridge is equivalent to minimising RSS subject to $\sum \beta_j^2 \le t$: a **circle/sphere** constraint. The elliptical RSS contours usually touch a sphere at a point where no coordinate is exactly zero, so Ridge **shrinks but never eliminates** features. Correlated features are shrunk *together*.

| $\alpha$ | Effect |
|---|---|
| $0$ | Plain OLS |
| small | Slight shrinkage, close to OLS |
| large | Strong shrinkage towards 0, risk of underfitting |
| $\infty$ | All coefficients 0; predicts the mean |

---

## Worked example

```python
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge, LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
scaler = StandardScaler().fit(X_train)
X_tr, X_te = scaler.transform(X_train), scaler.transform(X_test)

ridge = Ridge(alpha=10.0).fit(X_tr, y_train)
ols = LinearRegression().fit(X_tr, y_train)

y_pred = ridge.predict(X_te)
print(f"MSE {mean_squared_error(y_test, y_pred):.3f}  R2 {r2_score(y_test, y_pred):.3f}")

coefs = pd.DataFrame({"OLS": ols.coef_, "Ridge": ridge.coef_}, index=X.columns)
coefs["Shrinkage %"] = (1 - coefs["Ridge"].abs() / coefs["OLS"].abs()) * 100
print(coefs.round(3))

# the closed form agrees (on centred data)
Xc, yc = X_tr, y_train - y_train.mean()
beta = np.linalg.solve(Xc.T @ Xc + 10.0 * np.eye(Xc.shape[1]), Xc.T @ yc)
print(np.allclose(beta, ridge.coef_))
```

---

## In the coursework

Boston Housing, 80/20 split, standardized features, $\alpha = 10$:

| Metric | Value |
|---|---|
| Test MSE | 24.50 |
| Test RMSE | 4.95 |
| Test $R^2$ | 0.666 |

| Feature | OLS | Ridge | Shrinkage |
|---|---|---|---|
| `INDUS` | 0.278 | 0.082 | 70.6 % |
| `TAX` | −1.767 | −1.248 | 29.4 % |
| `RAD` | 2.251 | 1.658 | 26.4 % |
| `NOX` | −2.022 | −1.749 | 13.5 % |
| `LSTAT` | −3.612 | −3.496 | 3.2 % |
| `RM` | 3.145 | 3.187 | −1.3 % |

- No coefficient reached zero — Ridge keeps every feature.
- The weakest predictor (`INDUS`) lost 71 % of its size; the dominant ones (`RM`, `LSTAT`, `DIS`) changed by under 11 %.
- A few coefficients (`AGE`, `CHAS`, `RM`) *grew* slightly: shrinking correlated neighbours such as `TAX`/`RAD` lets them absorb shared signal.
- **Tuning**: test MSE varied only from 24.291 ($\alpha = 0.01$) to 24.335 ($\alpha = 2$). The standardized Boston features are only mildly collinear and $n = 506 \gg p = 13$, so OLS (24.2911) was already stable and Ridge brought no real gain. The best $\alpha$ sat at the edge of the grid.

![Ridge and Lasso MSE vs alpha](/ml/ridge-lasso-mse-vs-alpha.png)

---

## Pitfalls

- **Not scaling features** before Ridge.
- **Comparing $\alpha$ across libraries** — scikit-learn's Ridge uses the un-averaged RSS, while Lasso/Elastic Net divide RSS by $2n$, so the same number means different strengths.
- **Expecting feature selection** — Ridge never zeroes coefficients.
- **Grid optimum on the boundary** — extend the grid (e.g. `np.logspace(-4, 3, 30)`) or use `RidgeCV`.

---

## See also

- [Lasso regression](./05-lasso-regression)
- [Elastic Net](./06-elastic-net)
- [Bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff)
- [scikit-learn linear models](/languages/python/scikit-learn/05-linear-models)
