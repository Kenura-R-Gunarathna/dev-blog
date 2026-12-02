---
title: "Residual analysis"
date: 2026-12-02
description: "Using residual-versus-predicted plots and residual histograms to detect non-linearity, heteroscedasticity and outliers that summary metrics hide."
tags: [machine-learning, regression, residuals, diagnostics]
lang: python
topic: machine-learning
---

# Residual analysis

A single number like $R^2 = 0.85$ says *how much* error there is, not *what kind*. Residual plots show whether the errors are random noise (good) or a systematic pattern the model failed to capture (fixable).

---

## Intuition and maths

The residual of sample $i$ is

$$
e_i = y_i - \hat{y}_i
$$

For a well-specified linear model with homoscedastic noise, residuals should be:

1. **Centred on zero** for every range of predictions (no curvature).
2. **Constant spread** across predictions (homoscedastic).
3. **Roughly normal and symmetric** (for valid confidence intervals).
4. **Free of extreme outliers.**

| Pattern in residuals vs predicted | Meaning | Remedy |
|---|---|---|
| Random horizontal band | Good fit | — |
| U-shape or arch | Missing non-linearity | Polynomial terms, transform target, non-linear model |
| Funnel (spread grows) | Heteroscedasticity | Transform target (log, reciprocal), weighted loss |
| A few far points | Outliers / data errors | Investigate, robust loss |
| Horizontal stripe at the edge | Capped target | Model the cap or drop capped rows |

---

## Worked example

```python
import matplotlib.pyplot as plt
import seaborn as sns

y_pred = best_model.predict(X_test)
residuals = y_test - y_pred

fig, axes = plt.subplots(1, 2, figsize=(14, 5))
sns.scatterplot(x=y_pred, y=residuals, ax=axes[0], edgecolor="black")
axes[0].axhline(0, color="red", linestyle="--")
axes[0].set(xlabel="Predicted", ylabel="Residual", title="Residuals vs predicted")

sns.histplot(residuals, kde=True, bins=15, ax=axes[1])
axes[1].axvline(0, color="red", linestyle="--")
axes[1].set(title="Residual distribution")
plt.tight_layout(); plt.show()

print(f"mean residual {residuals.mean():.3f}")
```

---

## In the coursework

Tuned Elastic Net on standardized Auto MPG:

![Residual analysis of the tuned Elastic Net](/ml/elastic-net-residuals.png)

- **Centred and roughly bell-shaped**: mean residual ≈ 0.01, with one outlier near +1.25σ (a car about 10 mpg more efficient than predicted).
- **U-shaped pattern**: positive residuals at very low and very high predicted mpg, mostly negative in the middle. This is the same curvature seen in the `weight`–`mpg` scatter plot — a straight line cannot follow a roughly hyperbolic relationship.
- **Heteroscedastic**: residual spread grows at high predicted mpg, matching the wide mpg range among light cars.
- **Conclusion**: the error is bias, not variance. Suggested improvements were polynomial terms (`weight²`, `horsepower²`), modelling fuel *consumption* (1/mpg) instead of mpg, and one-hot encoding `origin`.

On Boston Housing, the predicted-vs-actual plots showed the related **ceiling effect**: tracts at the \$50k cap are under-predicted by every linear model because the true value lies above the recorded one.

---

## Pitfalls

- **Plotting residuals against the true $y$** instead of $\hat{y}$ — this always shows a slope (regression to the mean) even for a perfect model.
- **Only checking the histogram** — a nicely normal histogram can hide a strong U-shape.
- **Over-fixing**: chasing every wiggle on a small test set leads to overfitting.

---

## See also

- [Regression metrics](./02-regression-metrics)
- [Correlation analysis](/topics/machine-learning/data-preparation/04-correlation-analysis)
- [Data visualization](/topics/machine-learning/data-preparation/06-data-visualization)
- [seaborn distribution and relational plots](/languages/python/seaborn/01-distribution-and-relational-plots)
