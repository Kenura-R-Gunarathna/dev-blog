---
title: "Bias, variance, underfitting and overfitting"
date: 2026-12-02
description: "The bias-variance decomposition of prediction error and how to diagnose underfitting and overfitting from training and test scores."
tags: [machine-learning, foundations, bias-variance, overfitting]
lang: python
topic: machine-learning
---

# Bias, variance, underfitting and overfitting

Two very different failures produce bad predictions on new data: a model that is **too rigid** to capture the pattern, and a model that is **too flexible** and memorises noise. Bias and variance name these two failures precisely.

---

## Intuition

| | Underfitting | Overfitting |
|---|---|---|
| Diagnosis | High **bias**, low variance | Low bias, high **variance** |
| Training error | High | Very low |
| Test error | High (close to training error) | High (much larger than training error) |
| Typical cause | Model too simple, over-regularized, missing features | Model too complex, too little data, no regularization |
| Example | Straight line through the curved `mpg`-vs-`weight` cloud | Unpruned decision tree with one-sample leaves |

---

## The maths

Assume the data come from $y = f(\mathbf{x}) + \varepsilon$ with noise variance $\sigma^2$, and let $\hat{f}$ be a model trained on a random training set. Over many possible training sets:

$$
\text{Bias}\big[\hat{f}(\mathbf{x})\big] = \mathbb{E}\big[\hat{f}(\mathbf{x})\big] - f(\mathbf{x})
$$

$$
\text{Var}\big[\hat{f}(\mathbf{x})\big] = \mathbb{E}\Big[\big(\hat{f}(\mathbf{x}) - \mathbb{E}[\hat{f}(\mathbf{x})]\big)^2\Big]
$$

The expected squared error at a point decomposes as

$$
\mathbb{E}\big[(y - \hat{f}(\mathbf{x}))^2\big] = \text{Bias}^2 + \text{Variance} + \sigma^2
$$

- **Bias²** — error from wrong assumptions (e.g. assuming linearity).
- **Variance** — how much the fitted model jumps around when the training sample changes.
- $\sigma^2$ — irreducible noise; no model can remove it.

Making a model more flexible usually lowers bias and raises variance; regularization does the opposite. The best model sits at the minimum of the sum.

```mermaid
flowchart LR
    A["Simple model<br/>high bias"] -->|"add capacity"| B["Sweet spot<br/>lowest test error"]
    B -->|"add more capacity"| C["Complex model<br/>high variance"]
    C -->|"regularize, more data"| B
```

---

## Worked example: polynomial degree

```python
import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error
from sklearn.model_selection import train_test_split

rng = np.random.default_rng(0)
x = np.sort(rng.uniform(-3, 3, 60)).reshape(-1, 1)
y = np.sin(x).ravel() + rng.normal(0, 0.3, 60)
x_tr, x_te, y_tr, y_te = train_test_split(x, y, test_size=0.3, random_state=0)

for degree in (1, 3, 15):
    model = make_pipeline(PolynomialFeatures(degree), LinearRegression())
    model.fit(x_tr, y_tr)
    tr = mean_squared_error(y_tr, model.predict(x_tr))
    te = mean_squared_error(y_te, model.predict(x_te))
    print(f"degree {degree:2d}: train MSE {tr:.3f}  test MSE {te:.3f}")
```

Degree 1 underfits (both errors high), degree 3 is close to the truth, and degree 15 drives the training error down while the test error climbs — the signature of overfitting.

---

## In the coursework

- **Boston Housing, linear regression**: training MSE ≈ 22.1 and test MSE ≈ 20.7. The test error does *not* exceed the training error, so there is no overfitting; the remaining error of roughly \$4.5k is **bias** from forcing a straight-line model onto non-linear socio-economic effects.
- **Auto MPG, linear vs Elastic Net**: test MSE was lower than training MSE for every model and regularization barely helped. The residual plot showed a U-shape, so again the limit was **bias**, not variance.
- **Diabetes DNN with a poor training setup**: the network output an almost constant value (test $R^2 = -3.49$) — extreme underfitting caused by optimization, not by model capacity.
- **SVM hyperparameters** are a direct bias–variance dial: large $C$ or large $\gamma$ → low bias / high variance; small values → smoother, higher-bias boundaries.

---

## Pitfalls

- **Judging from the test score alone.** Always compare training and test (or CV) error — the *gap* tells you which failure you have.
- **"Test error below training error means something is wrong."** Not necessarily: on small splits it is often luck of which samples landed in the test set.
- **Adding regularization to an underfitting model** makes it worse. Regularization treats variance, not bias.

---

## See also

- [Train, validation and test sets](./02-train-validation-test-split)
- [Regularization and Ridge regression](/topics/machine-learning/regression/04-regularization-and-ridge)
- [Decision trees and pruning](/topics/machine-learning/trees-and-ensembles/01-decision-trees)
- [Residual analysis](/topics/machine-learning/regression/07-residual-analysis)
