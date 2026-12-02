---
title: "Gradient descent"
date: 2026-12-02
description: "How gradient descent minimises a cost function step by step, the role of the learning rate, and the batch, mini-batch and stochastic variants."
tags: [machine-learning, foundations, optimization, gradient-descent]
lang: python
topic: machine-learning
---

# Gradient descent

Linear regression has a closed-form solution, but logistic regression, Lasso, SVMs and neural networks do not. They are trained by **iteratively walking downhill** on the cost surface — gradient descent and its relatives.

---

## Intuition

Imagine standing on a foggy hillside and wanting to reach the valley. You can only feel the slope under your feet. The sensible strategy: take a step in the steepest downhill direction, feel again, repeat. The **gradient** $\nabla J$ points uphill, so you step in the direction $-\nabla J$. The **learning rate** $\eta$ is your step length.

---

## The maths

For parameters $\boldsymbol{\theta}$ and cost $J(\boldsymbol{\theta})$:

$$
\boldsymbol{\theta}_{t+1} = \boldsymbol{\theta}_t - \eta \, \nabla_{\boldsymbol{\theta} } J(\boldsymbol{\theta}_t)
$$

For linear regression with $J = \frac{1}{n}\lVert X\boldsymbol{\beta} - \mathbf{y}\rVert^2$ the gradient is

$$
\nabla_{\boldsymbol{\beta} } J = \frac{2}{n} X^\top (X\boldsymbol{\beta} - \mathbf{y})
$$

For logistic regression with cross-entropy cost it has the same shape with the sigmoid applied:

$$
\nabla_{\mathbf{w} } J = \frac{1}{n} X^\top \big(\sigma(X\mathbf{w}) - \mathbf{y}\big)
$$

### Variants by how much data each step sees

| Variant | Samples per update | Behaviour |
|---|---|---|
| Batch (full) GD | all $n$ | Smooth but slow; one update per epoch |
| Mini-batch GD | $b$ (e.g. 32) | The default in deep learning; $\lceil n/b \rceil$ updates per epoch |
| Stochastic GD | 1 | Very noisy, many updates |

### The learning rate

- Too small → painfully slow convergence.
- Too large → the cost oscillates or diverges.
- Adaptive optimizers (momentum, RMSprop, Adam) adjust effective step sizes automatically — see [Training: epochs, batches and optimizers](/topics/machine-learning/neural-networks/03-training-epochs-batches-optimizers).

---

## Worked example: gradient descent for linear regression from scratch

```python
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression

X, y = load_diabetes(return_X_y=True)
X = StandardScaler().fit_transform(X)
Xb = np.c_[np.ones(len(X)), X]            # add bias column

beta = np.zeros(Xb.shape[1])
eta = 0.1
for epoch in range(2000):
    grad = 2 / len(Xb) * Xb.T @ (Xb @ beta - y)
    beta -= eta * grad
    if epoch % 500 == 0:
        print(epoch, np.mean((Xb @ beta - y) ** 2).round(1))

ols = LinearRegression().fit(X, y)
print("GD intercept:", beta[0].round(2), " OLS intercept:", ols.intercept_.round(2))
```

With standardized features and a reasonable $\eta$, gradient descent converges to the same coefficients as the closed-form OLS solution.

Try `eta = 1.0` to watch the cost explode, and `eta = 0.001` to watch it crawl.

---

## In the coursework

- **Logistic regression solvers** (`lbfgs`, `newton-cg`, `saga`, `liblinear`) are all iterative optimizers. On Iris they converged to the same L2 solution; the solver only changed speed.
- **Lasso and Elastic Net** use *coordinate descent* (optimise one coefficient at a time) because the $L_1$ penalty is not differentiable at zero.
- **Gradient boosting** applies gradient descent in *function space*: each new tree fits the negative gradient of the loss.
- **Deep networks** combine gradient descent with backpropagation. The diabetes experiment showed a run that failed simply because SGD with a small learning rate and only ~200 updates never got near the minimum.

---

## Pitfalls

- **Unscaled features** make the cost surface a long, narrow valley, so a single learning rate is too large in one direction and too small in another. Standardize first.
- **Not enough iterations.** `ConvergenceWarning` in scikit-learn means "increase `max_iter`" (the course used `max_iter=5000` for logistic regression and `10000` for Elastic Net).
- **Local minima and plateaus** exist for neural networks; convex models (linear and logistic regression, SVM) have a single global minimum.

---

## See also

- [Loss and cost functions](./05-loss-functions)
- [Feedforward and backpropagation](/topics/machine-learning/neural-networks/02-feedforward-and-backpropagation)
- [Gradient boosting](/topics/machine-learning/trees-and-ensembles/05-gradient-boosting)
- [NumPy broadcasting and vectorisation](/languages/python/numpy/03-broadcasting-and-vectorisation)
