---
title: "Elastic Net"
date: 2026-12-02
description: "Combining L1 and L2 penalties with alpha and l1_ratio, the grouping effect, and two full tuning experiments on Boston Housing and Auto MPG."
tags: [machine-learning, regression, regularization, elastic-net, hyperparameter-tuning]
lang: python
topic: machine-learning
---

# Elastic Net

Elastic Net mixes the Lasso and Ridge penalties. It can still zero out coefficients (from $L_1$) while handling groups of correlated features gracefully (from $L_2$).

---

## The objective

In scikit-learn's parameterisation, with overall strength $\alpha$ and mixing ratio $\rho$ = `l1_ratio`:

$$
\min_{\boldsymbol{\beta} }\ \frac{1}{2n}\lVert\mathbf{y} - X\boldsymbol{\beta}\rVert_2^2 + \alpha\rho\sum_j\lvert\beta_j\rvert + \frac{\alpha(1-\rho)}{2}\sum_j\beta_j^2
$$

| `l1_ratio` $\rho$ | Behaviour |
|---|---|
| 1 | Pure Lasso |
| 0 | Pure Ridge (use `Ridge` instead; coordinate descent is inefficient here) |
| in between | Sparse *and* stable |

**Geometry**: the constraint region is a diamond with **rounded edges** — corners still produce zeros, but the curvature stops the model from arbitrarily picking one of two correlated features. This **grouping effect** tends to keep or drop correlated features together, and lets Elastic Net select more than $n$ features when $p > n$.

Elastic Net has **two** hyperparameters, so tuning is a 2-D search.

---

## Worked example: grid search with CV

```python
import numpy as np
import pandas as pd
import seaborn as sns
import matplotlib.pyplot as plt
from sklearn.linear_model import ElasticNet
from sklearn.model_selection import GridSearchCV

param_grid = {
    "alpha": [0.001, 0.01, 0.1, 0.5, 1.0, 5.0, 10.0],
    "l1_ratio": [0.1, 0.3, 0.5, 0.7, 0.9, 0.95, 0.99, 1.0],
}
search = GridSearchCV(ElasticNet(random_state=42, max_iter=10000), param_grid,
                      scoring="neg_mean_squared_error", cv=5, n_jobs=-1)
search.fit(X_train, y_train)
print(search.best_params_, np.sqrt(-search.best_score_))

res = pd.DataFrame(search.cv_results_)
res["rmse"] = np.sqrt(-res["mean_test_score"])
table = res.pivot(index="param_alpha", columns="param_l1_ratio", values="rmse")
sns.heatmap(table, annot=True, fmt=".3f", cmap="viridis_r")
plt.show()
```

---

## In the coursework

### Boston Housing (exhaustive test-set grid)

A first model with $\alpha = 0.1$, $\rho = 0.5$ gave test MSE 25.20 ($R^2 = 0.656$) — the strongest shrinkage of the three regularized models (`TAX` −65 %, `RAD` −62 %), with `INDUS` pushed to −0.031 but not to zero.

The assignment then filled a 9 × 5 table ($\alpha \in$ {0.01, …, 2} × `l1_ratio` $\in$ {0.01, 0.1, 0.5, 0.7, 1}):

![Elastic Net MSE heatmap](/ml/elastic-net-heatmap.png)

- For $\alpha \le 0.02$ and $\alpha \ge 0.9$ the best `l1_ratio` was 1 (pure Lasso); for $0.05 \le \alpha \le 0.5$ the best was 0.01 (mostly Ridge) — a mostly-$L_2$ penalty is gentler at moderate strength.
- The global minimum was $\alpha = 0.01$, `l1_ratio` $= 1$ (MSE 24.3335), i.e. the $L_2$ component brought no benefit at the optimum.
- All three regularized models peaked at the smallest $\alpha$, and plain OLS (24.2911) was marginally better still. With $n = 506 \gg p = 13$, regularization had nothing to fix. With the optimum settings the three predicted-vs-actual plots were practically indistinguishable from OLS.

*Note:* choosing hyperparameters by test MSE, as the assignment table required, uses the test set for tuning; cross-validation (below) is the methodologically clean version.

### Auto MPG (5-fold CV on standardized data)

| Model | Train MSE | Test MSE | Test RMSE | Test $R^2$ |
|---|---|---|---|---|
| OLS | 0.1914 | 0.1345 | 0.3667 | 0.8476 |
| Elastic Net $\alpha=0.1$, $\rho=0.5$ | 0.2042 | **0.1326** | **0.3641** | **0.8497** |
| Elastic Net tuned $\alpha=0.01$, $\rho=0.1$ | 0.1922 | 0.1361 | 0.3690 | 0.8457 |

| Feature | OLS | EN (0.1, 0.5) | EN tuned |
|---|---|---|---|
| displacement | **+0.187** | −0.034 | 0.082 |
| weight | −0.734 | −0.494 | −0.656 |
| acceleration | 0.026 | **0.000** | 0.010 |
| model_year | 0.377 | 0.306 | 0.367 |

- The 56-combination CV grid chose a weak, mostly-Ridge penalty (CV RMSE 0.4481 vs 0.4487 for OLS). For $\alpha \le 0.01$ the CV error was flat; for $\alpha \ge 0.5$ it rose quickly and reached ≈ 1.02 — the standard deviation of the target — when every coefficient was zeroed and the model predicted the mean.
- The default Elastic Net flipped `displacement` from a counter-intuitive positive sign (a multicollinearity symptom) to negative, and its $L_1$ part removed `acceleration`.
- All differences in test RMSE were below 0.005 — far smaller than the noise of an 80-sample test set. The tuned model's slightly *higher* test error is not a contradiction: it was chosen on CV, which is the more reliable estimate.
- Conclusion: the remaining error is **bias** (curvature), so regularization mainly buys stable, interpretable coefficients here.

---

## Pitfalls

- **Treating `l1_ratio = 0` as Ridge in `ElasticNet`** — it works poorly; use `Ridge`.
- **Searching only linear grids** — use logarithmic spacing for $\alpha$.
- **Ignoring flat regions** — many settings may tie; prefer the simplest (strongest-penalty) one within one standard error.
- **Unscaled features.**

---

## See also

- [Lasso regression](./05-lasso-regression)
- [Residual analysis](./07-residual-analysis)
- [Cross-validation and tuning](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [scikit-learn model selection](/languages/python/scikit-learn/04-model-selection)
