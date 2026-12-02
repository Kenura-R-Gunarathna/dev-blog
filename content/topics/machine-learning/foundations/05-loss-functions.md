---
title: "Loss and cost functions"
date: 2026-12-02
description: "The difference between a loss and a cost, and the losses used in the course: squared error, absolute error, cross-entropy, hinge and exponential loss."
tags: [machine-learning, foundations, loss-functions]
lang: python
topic: machine-learning
---

# Loss and cost functions

Training a model means *minimising* something. That something is the cost function, and choosing it decides what the model cares about.

---

## Intuition

- A **loss** $L(\hat{y}, y)$ scores a **single** prediction: how bad is it to predict $\hat{y}$ when the truth is $y$?
- A **cost** $J(\theta)$ is the loss **averaged over the training set**, as a function of the model parameters $\theta$. Optimizers minimise $J$.

$$
J(\theta) = \frac{1}{n}\sum_{i=1}^{n} L\big(\hat{y}_i(\theta), y_i\big)
$$

Different losses punish errors differently: squared error hates big mistakes, absolute error treats all mistakes linearly, cross-entropy hates *confident* mistakes.

---

## The losses used in the course

| Loss | Formula (one sample) | Used for | Where in the course |
|---|---|---|---|
| Squared error | $(y - \hat{y})^2$ | Regression | OLS, Ridge, Lasso, Elastic Net, Keras `loss='mse'` |
| Absolute error | $\lvert y - \hat{y}\rvert$ | Robust regression | Keras `loss='mae'` (modified diabetes DNN) |
| Binary cross-entropy | $-[y\log\hat{y} + (1-y)\log(1-\hat{y})]$ | Binary classification | Logistic regression |
| Categorical cross-entropy | $-\sum_k y_k \log \hat{y}_k$ | Multi-class | Softmax classifiers, DNN classification |
| Hinge | $\max(0,\, 1 - y\,f(\mathbf{x}))$, $y \in \lbrace -1, +1 \rbrace$ | Max-margin classification | Soft-margin SVM |
| $\varepsilon$-insensitive | $\max(0,\, \lvert y - f(\mathbf{x})\rvert - \varepsilon)$ | Support vector regression | SVR |
| Exponential | $e^{-y\,f(\mathbf{x})}$ | Boosting | AdaBoost |

Regularized models add a **penalty** to the cost, e.g. Ridge: $J = \text{MSE} + \alpha\lVert\boldsymbol{\beta}\rVert_2^2$.

---

## Gradients matter as much as values

Gradient-based training only sees the derivative of the loss with respect to the prediction:

| Loss | $\partial L / \partial \hat{y}$ | Consequence |
|---|---|---|
| Squared error | $-2(y - \hat{y})$ | Big errors give big corrections |
| Absolute error | $-\text{sign}(y - \hat{y})$ | Always magnitude 1, regardless of how wrong you are |
| Cross-entropy with sigmoid (w.r.t. $z$) | $\hat{y} - y$ | Clean, well-scaled gradient |

The constant-magnitude gradient of MAE is one reason the modified diabetes network barely moved during training (see the [DNN case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study)).

---

## Worked example: comparing losses

```python
import numpy as np

y_true = np.array([3.0, 5.0, 2.5, 7.0])
y_pred = np.array([2.5, 5.0, 4.0, 8.0])

mse = np.mean((y_true - y_pred) ** 2)
mae = np.mean(np.abs(y_true - y_pred))
print(f"MSE={mse:.3f}  MAE={mae:.3f}")

# binary cross-entropy
y = np.array([1, 0, 1, 1])
p = np.array([0.9, 0.2, 0.6, 0.05])          # last prediction is confidently wrong
eps = 1e-12
bce = -np.mean(y * np.log(p + eps) + (1 - y) * np.log(1 - p + eps))
print(f"BCE={bce:.3f}")
```

The single confidently wrong probability (0.05 for a true 1) contributes $-\ln 0.05 \approx 3.0$ and dominates the average.

---

## In the coursework

- Regression assignments reported **MSE**, **RMSE** and **$R^2$** on train and test sets.
- The logistic regression assignment plotted the cross-entropy loss against the weighted sum $z$ and used it to argue that a confidently wrong spam prediction costs far more than an uncertain one (details in [Cross-entropy loss](/topics/machine-learning/classification/02-cross-entropy-loss)).
- The DNN assignment contrasted an MSE-trained network (Adam) with an MAE-trained one (plain SGD).

---

## Pitfalls

- **Training loss ≠ reported metric.** You may train with MSE but report MAE or $R^2$ — make sure readers know which is which.
- **`log(0)`.** Clip probabilities before taking logarithms.
- **Squared error and outliers.** A few extreme points can dominate MSE; consider MAE or robust scaling.

---

## See also

- [Gradient descent](./06-gradient-descent)
- [Regression metrics](/topics/machine-learning/regression/02-regression-metrics)
- [Cross-entropy loss](/topics/machine-learning/classification/02-cross-entropy-loss)
- [SVM maximum margin and hinge loss](/topics/machine-learning/kernel-methods/01-svm-maximum-margin)
