---
title: "Lasso regression"
date: 2026-12-02
description: "L1-regularized regression: why the diamond-shaped constraint produces exact zeros, soft-thresholding, coordinate descent, and the Boston Housing results."
tags: [machine-learning, regression, regularization, lasso, feature-selection]
lang: python
topic: machine-learning
---

# Lasso regression

Lasso (Least Absolute Shrinkage and Selection Operator) penalises the **absolute values** of the coefficients. Unlike Ridge, it drives some coefficients **exactly to zero**, so it fits and selects features at the same time.

---

## The objective

scikit-learn's formulation:

$$
\hat{\boldsymbol{\beta} }_\text{lasso} = \arg\min_{\boldsymbol{\beta} } \frac{1}{2n}\lVert \mathbf{y} - X\boldsymbol{\beta}\rVert_2^2 + \alpha \sum_{j=1}^{p} \lvert\beta_j\rvert
$$

## Why exact zeros?

**Geometry.** The constraint $\sum\lvert\beta_j\rvert \le t$ is a **diamond** (a cross-polytope in higher dimensions) with sharp corners on the axes. The elliptical RSS contours usually first touch the diamond at a corner, where some coordinates are exactly zero.

**Algebra.** With standardized, uncorrelated features, the Lasso solution for each coefficient is the OLS estimate passed through a **soft-thresholding** operator:

$$
\hat{\beta}_j = \text{sign}(\hat{\beta}_j^\text{OLS})\,\max\big(\lvert\hat{\beta}_j^\text{OLS}\rvert - \alpha,\ 0\big)
$$

Small coefficients are set to zero; large ones are shifted towards zero by $\alpha$. In general, scikit-learn applies this update one coordinate at a time (**coordinate descent**), since $\lvert\beta\rvert$ has no derivative at 0 and there is no closed form.

| Property | Ridge | Lasso |
|---|---|---|
| Penalty | $\alpha\sum\beta_j^2$ | $\alpha\sum\lvert\beta_j\rvert$ |
| Exact zeros | No | Yes |
| Closed form | Yes | No (coordinate descent) |
| Correlated features | Shrunk together | Arbitrarily keeps one |
| When $p > n$ | Keeps all $p$ | Selects at most $n$ |

---

## Worked example

```python
import pandas as pd
from sklearn.linear_model import Lasso

lasso = Lasso(alpha=0.05).fit(X_tr, y_train)      # X_tr standardized as on the Ridge page
coefs = pd.Series(lasso.coef_, index=X.columns)
print(coefs.round(3))
print("zeroed:", list(coefs[coefs == 0].index))

# regularization path: how many features survive as alpha grows
for a in [0.01, 0.05, 0.1, 0.5, 1, 2]:
    n_nonzero = (Lasso(alpha=a).fit(X_tr, y_train).coef_ != 0).sum()
    print(f"alpha={a:<5} non-zero coefficients: {n_nonzero}")
```

---

## In the coursework

Boston Housing, 80/20 split, standardized features, $\alpha = 0.05$:

| Metric | Value |
|---|---|
| Test MSE | 24.73 |
| Test RMSE | 4.97 |
| Test $R^2$ | 0.663 |

| Feature | OLS | Lasso | Shrinkage |
|---|---|---|---|
| `INDUS` | 0.278 | **0.000** | 100 % |
| `AGE` | −0.176 | −0.067 | 62 % |
| `TAX` | −1.767 | −0.978 | 45 % |
| `RAD` | 2.251 | 1.415 | 37 % |
| `LSTAT` | −3.612 | −3.608 | 0.1 % |
| `PTRATIO` | −2.038 | −1.958 | 3.9 % |

![OLS vs Lasso coefficients](/ml/lasso-vs-ols-coefs.png)

- Lasso **removed `INDUS` entirely** — an embedded feature selector — and strongly suppressed `AGE` and `TAX`, while the key predictors `LSTAT`, `RM` and `PTRATIO` were almost untouched.
- **Tuning over $\alpha$**: test MSE rose steadily from 24.33 ($\alpha = 0.01$) to 30.57 ($\alpha = 2$). Unlike Ridge, Lasso is sensitive to $\alpha$ because a large $L_1$ penalty removes useful predictors and adds bias.
- **3-fold CV** with $\alpha = 0.01$ gave mean MSE 23.18 ± 2.98 and $R^2 = 0.724$, practically identical to OLS (23.19). At such a small $\alpha$ the penalty is too weak to change predictions.

---

## Pitfalls

- **Unstable selection with correlated features.** Lasso may keep `TAX` in one resample and `RAD` in another. Use Elastic Net when groups of correlated features matter.
- **`ConvergenceWarning`** at tiny $\alpha$ — raise `max_iter` or loosen `tol`.
- **Shrinkage bias** — surviving coefficients are biased towards zero; refitting OLS on the selected features ("relaxed Lasso") can help.
- **Unscaled features** make selection depend on units.

---

## See also

- [Regularization and Ridge](./04-regularization-and-ridge)
- [Elastic Net](./06-elastic-net)
- [Cross-validation and tuning](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [scikit-learn linear models](/languages/python/scikit-learn/05-linear-models)
