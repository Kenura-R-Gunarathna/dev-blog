---
title: "Regression metrics: MSE, RMSE, MAE and R²"
date: 2026-12-02
description: "Definitions, units and interpretation of the standard regression metrics, and how to read them together on training and test data."
tags: [machine-learning, regression, metrics, evaluation]
lang: python
topic: machine-learning
---

# Regression metrics: MSE, RMSE, MAE and R²

A regression model outputs numbers, so "accuracy" makes no sense. Instead we measure the size of the errors $e_i = y_i - \hat{y}_i$ in a few complementary ways.

---

## Definitions

$$
\text{MSE} = \frac{1}{n}\sum_{i=1}^{n}(y_i - \hat{y}_i)^2
\qquad
\text{RMSE} = \sqrt{\text{MSE} }
\qquad
\text{MAE} = \frac{1}{n}\sum_{i=1}^{n}\lvert y_i - \hat{y}_i\rvert
$$

$$
R^2 = 1 - \frac{\sum_i (y_i - \hat{y}_i)^2}{\sum_i (y_i - \bar{y})^2} = 1 - \frac{\text{SS}_\text{res} }{\text{SS}_\text{tot} }
$$

| Metric | Units | Reads as | Notes |
|---|---|---|---|
| MSE | target² | average squared error | What OLS minimises; punishes large errors heavily |
| RMSE | target | "typical" error size | Comparable to the target; still outlier-sensitive |
| MAE | target | average absolute error | Robust; every unit of error counts equally |
| $R^2$ | none | fraction of variance explained | 1 = perfect, 0 = as good as predicting $\bar{y}$, **negative = worse than the mean** |

$R^2$ can be negative on a test set — it happened twice in the course (raw-feature SVR, $R^2 = -0.03$; the badly trained DNN, $R^2 = -3.49$).

On **standardized** targets, RMSE is measured in standard deviations: RMSE = 0.37 means errors of about 0.37σ.

---

## Worked example

```python
import numpy as np
from sklearn.metrics import (mean_squared_error, root_mean_squared_error,
                             mean_absolute_error, r2_score)

def report(y_true, y_pred, label):
    print(f"{label:>5}: MSE {mean_squared_error(y_true, y_pred):8.3f} "
          f"RMSE {root_mean_squared_error(y_true, y_pred):6.3f} "
          f"MAE {mean_absolute_error(y_true, y_pred):6.3f} "
          f"R2 {r2_score(y_true, y_pred):6.3f}")

report(y_train, model.predict(X_train), "train")
report(y_test, model.predict(X_test), "test")

# R2 by hand
ss_res = np.sum((y_test - y_pred) ** 2)
ss_tot = np.sum((y_test - y_test.mean()) ** 2)
print(1 - ss_res / ss_tot)
```

`root_mean_squared_error` exists in recent scikit-learn; on older versions use `np.sqrt(mean_squared_error(...))`.

---

## Reading train and test metrics together

| Pattern | Interpretation |
|---|---|
| Both errors high, close to each other | Underfitting (bias) |
| Train error low, test error much higher | Overfitting (variance) |
| Both low and close | Good fit |
| Test error slightly *below* train error | Usually split luck; not a problem by itself |

---

## In the coursework

| Experiment | Test MSE | Test RMSE | Test $R^2$ |
|---|---|---|---|
| Boston, OLS, 33 % test | 20.72 | 4.55 | 0.726 |
| Boston, Ridge $\alpha=10$, 20 % test | 24.50 | 4.95 | 0.666 |
| Auto MPG (standardized), OLS | 0.1345 | 0.367 | 0.848 |
| California, tuned RBF SVR | — | 0.5757 | 0.747 |
| Diabetes, ReLU DNN | 3142.8 | ≈ 56.1 | — (MAE 44.3) |

Insights:

- The Boston OLS and Ridge numbers are **not comparable** — they use different splits (33 % vs 20 %). Always compare models on the same split or with the same CV folds.
- California RMSE 0.5757 is in units of \$100k, i.e. a typical error of about \$57.6k. It is a root-*mean*-square error, not a median error.
- For the diabetes DNN, MAE (44) is much smaller than RMSE (56) because a few patients have large errors that RMSE amplifies.

---

## Pitfalls

- **Comparing MSE across datasets or target scales** — use $R^2$ or a relative error instead.
- **Reporting MSE in squared units** to a non-technical audience; RMSE or MAE are easier to read.
- **High $R^2$ ≠ good model** — residual plots can still show systematic bias.
- **scikit-learn scorer signs** — `neg_mean_squared_error` is negative by design.

---

## See also

- [Effect of test size](./03-test-size-experiment)
- [Residual analysis](./07-residual-analysis)
- [Loss functions](/topics/machine-learning/foundations/05-loss-functions)
- [scikit-learn metrics](/languages/python/scikit-learn/08-metrics)
