---
title: "Cross-entropy loss"
date: 2026-12-02
description: "The binary cross-entropy loss and cost for logistic regression, written in terms of the weighted sum z, its gradient, and why confident wrong predictions are penalised heavily."
tags: [machine-learning, classification, loss-functions, cross-entropy]
lang: python
topic: machine-learning
---

# Cross-entropy loss

Logistic regression is trained by minimising **cross-entropy** (also called log-loss). It rewards assigning high probability to the correct class and punishes confident mistakes very hard.

---

## Loss for one example

$$
L(\hat{y}, y) = -\big[y\log\hat{y} + (1-y)\log(1-\hat{y})\big]
= \begin{cases} -\log\hat{y} & y = 1 \\ -\log(1-\hat{y}) & y = 0 \end{cases}
$$

## Cost over the training set

$$
J(\mathbf{w}, b) = -\frac{1}{m}\sum_{i=1}^{m}\big[y_i\log\hat{y}_i + (1 - y_i)\log(1 - \hat{y}_i)\big]
$$

| Symbol | Meaning |
|---|---|
| $J(\mathbf{w}, b)$ | Average loss, minimised during training |
| $m$ | Number of training examples |
| $\mathbf{w}, b$ | Weights and bias |
| $\mathbf{x}_i$, $y_i \in \lbrace 0, 1 \rbrace$ | Features and true label of example $i$ |
| $\hat{y}_i = \sigma(z_i)$, $z_i = \mathbf{w}^\top\mathbf{x}_i + b$ | Predicted probability of class 1 |
| $\log$ | Natural logarithm |

The cost is the negative log-likelihood of a Bernoulli model, so minimising it is maximum-likelihood estimation. It is **convex** in $\mathbf{w}$ — there is one global minimum.

---

## The loss as a function of $z$

Substituting $\hat{y} = \frac{1}{1 + e^{-z} }$ and $1 - \hat{y} = \frac{1}{1 + e^{z} }$:

$$
L(z) = \begin{cases} \ln(1 + e^{-z}) & y = 1 \\ \ln(1 + e^{z}) & y = 0 \end{cases}
$$

![Cross-entropy loss vs z](/ml/cross-entropy-vs-z.png)

- **$y = 1$**: loss → 0 as $z \to +\infty$; for large negative $z$ it grows almost linearly, $L \approx -z$.
- **$y = 0$**: the mirror image.
- At $z = 0$ (maximum uncertainty, $\hat{y} = 0.5$) both curves give $L = \ln 2 \approx 0.693$.

## The gradient

Differentiating with the chain rule and $\sigma' = \sigma(1-\sigma)$ gives a remarkably simple result:

$$
\frac{\partial L}{\partial z} = \hat{y} - y, \qquad
\nabla_{\mathbf{w} } J = \frac{1}{m}\sum_i (\hat{y}_i - y_i)\,\mathbf{x}_i
$$

The update is proportional to the *probability error*, which is what makes cross-entropy and the sigmoid such a good pairing. (Squared error with a sigmoid would instead produce tiny gradients exactly when the model is confidently wrong.)

---

## Worked example

```python
import numpy as np
import matplotlib.pyplot as plt

z = np.linspace(-5, 5, 500)
loss_y1 = np.log1p(np.exp(-z))     # log1p is more accurate than log(1 + ...)
loss_y0 = np.log1p(np.exp(z))

plt.plot(z, loss_y1, label="y = 1")
plt.plot(z, loss_y0, "--", label="y = 0")
plt.scatter([0], [np.log(2)], color="black")
plt.xlabel("z = w.x + b"); plt.ylabel("loss"); plt.legend(); plt.show()

for zz in (2, -2, -5):
    print(f"y=1, z={zz:+d}: loss {np.log1p(np.exp(-zz)):.2f}")
```

```text
y=1, z=+2: loss 0.13
y=1, z=-2: loss 2.13
y=1, z=-5: loss 5.01
```

`sklearn.metrics.log_loss(y_true, y_proba)` computes the same cost from predicted probabilities.

---

## In the coursework

The assignment posed a spam filter where **spam = 0** and **non-spam = 1**, and asked what happens when a genuine (non-spam) email is classified as spam.

- True label $y = 1$, so the loss follows the $y = 1$ curve, $L = \ln(1 + e^{-z})$.
- Predicting spam means $\hat{y} < 0.5$, i.e. $z < 0$ — the region where this curve is everywhere above $\ln 2$.
- So the loss is **higher**, and the more confident the mistake, the steeper the climb: $z = -2$ costs 2.13 and $z = -5$ costs 5.01, versus 0.13 for a correct prediction at $z = +2$.
- That large loss produces a large gradient that pushes the weights to raise $z$ for this email during training.

---

## Pitfalls

- **`log(0)`** — clip probabilities (e.g. to $[10^{-15}, 1 - 10^{-15}]$) or compute from logits.
- **Overflow in `exp`** for large $\lvert z\rvert$ — use `np.logaddexp(0, -z)` or `log1p`.
- **Low loss ≠ high accuracy** — cross-entropy also measures calibration; a model can be accurate but over-confident.

---

## See also

- [Logistic regression and the sigmoid](./01-logistic-regression)
- [Loss functions](/topics/machine-learning/foundations/05-loss-functions)
- [Gradient descent](/topics/machine-learning/foundations/06-gradient-descent)
- [DNN classification](/topics/machine-learning/neural-networks/05-dnn-classification)
