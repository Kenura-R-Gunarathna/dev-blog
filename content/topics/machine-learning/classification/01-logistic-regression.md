---
title: "Logistic regression and the sigmoid"
date: 2026-12-02
description: "Binary classification with logistic regression: the weighted sum, the sigmoid squashing function, the 0.5 threshold and the linear decision boundary."
tags: [machine-learning, classification, logistic-regression, sigmoid]
lang: python
topic: machine-learning
---

# Logistic regression and the sigmoid

Despite its name, logistic regression is a **classifier**. It computes a linear score from the features and turns it into the probability of the positive class.

---

## Binary classification

Every instance belongs to exactly one of two mutually exclusive classes, encoded as

- $y = 1$ — the **positive** class (e.g. non-spam, disease present, "Car"),
- $y = 0$ — the **negative** class.

The model learns $f: \mathbf{x} \to \lbrace 0, 1 \rbrace$ from labelled data — usually via a probability $P(y = 1 \mid \mathbf{x})$.

---

## The three steps

**1. Linear score.**

$$
z = w_1 x_1 + \dots + w_n x_n + b = \mathbf{w}^\top\mathbf{x} + b, \qquad z \in (-\infty, +\infty)
$$

The weights give the direction and strength of each feature's influence; $b$ is the bias.

**2. Sigmoid.** Squash $z$ into $(0, 1)$:

$$
\sigma(z) = \frac{1}{1 + e^{-z} }, \qquad \hat{y} = P(y = 1 \mid \mathbf{x}) = \sigma(\mathbf{w}^\top\mathbf{x} + b)
$$

Key properties: $\sigma(0) = 0.5$, $\sigma(z) \to 1$ as $z \to \infty$, $\sigma(z) \to 0$ as $z \to -\infty$, $1 - \sigma(z) = \sigma(-z)$, and $\sigma'(z) = \sigma(z)(1 - \sigma(z))$.

**3. Threshold.** By default

$$
\text{class} = \begin{cases} 1 & \hat{y} \ge 0.5 \\ 0 & \hat{y} < 0.5 \end{cases}
$$

Because $\sigma(z) \ge 0.5 \iff z \ge 0$, the rule is just the **sign of $z$**.

![The sigmoid function](/ml/sigmoid.png)

### Decision boundary and log-odds

The set $\lbrace \mathbf{x} : \mathbf{w}^\top\mathbf{x} + b = 0 \rbrace$ is a **hyperplane** — logistic regression is a *linear* classifier. Inverting the sigmoid shows what $z$ means:

$$
z = \ln\frac{\hat{y} }{1 - \hat{y} }
$$

so $z$ is the **log-odds**, and each weight $w_j$ is the change in log-odds per unit of $x_j$.

---

## Worked example

```python
import numpy as np
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression

# binary problem: is it virginica? using petal length and width
iris = load_iris()
X = iris.data[:, 2:4]
y = (iris.target == 2).astype(int)

clf = LogisticRegression().fit(X, y)
w, b = clf.coef_[0], clf.intercept_[0]

x_new = np.array([[5.0, 1.8]])
z = x_new @ w + b
print("z =", z.round(3), " sigma(z) =", (1 / (1 + np.exp(-z))).round(3))
print("predict_proba:", clf.predict_proba(x_new).round(3))

# decision boundary: w1*x1 + w2*x2 + b = 0  ->  x2 = -(w1*x1 + b) / w2
x1 = np.linspace(3, 7, 5)
print(np.c_[x1, -(w[0] * x1 + b) / w[1]].round(2))
```

Plotting the sigmoid itself:

```python
import matplotlib.pyplot as plt

z = np.linspace(-8, 8, 500)
s = 1 / (1 + np.exp(-z))
plt.plot(z, s)
plt.fill_between(z, 0, 1, where=z >= 0, color="green", alpha=0.08, label="predict 1")
plt.fill_between(z, 0, 1, where=z < 0, color="red", alpha=0.08, label="predict 0")
plt.axhline(0.5, ls=":"); plt.axvline(0, ls=":"); plt.legend(); plt.show()
```

---

## In the coursework

- The theory questions asked for the three-step explanation above and a plot of the sigmoid showing the class-1 ($z \ge 0$) and class-0 regions.
- Logistic regression was then applied to the 3-class Iris dataset, where scikit-learn extends it to multiple classes (see [Multiclass strategies](./04-multiclass-strategies)), and tuned over penalty, $C$, solver and scaler ([Tuning on Iris](./05-tuning-logistic-regression)).
- The same S-curve reappears as the sigmoid **kernel** in SVMs and as an **activation function** in neural networks.

---

## Pitfalls

- **Linear boundary only.** If classes are separated by a curve, add polynomial features or use a kernel method / tree / network.
- **Perfect separation** makes unregularized weights grow without bound; scikit-learn's default L2 penalty ($C = 1$) prevents this.
- **0.5 is not sacred.** For imbalanced or cost-sensitive problems, choose the threshold from a precision–recall trade-off.
- **Unscaled features** slow solvers and distort the penalty.

---

## See also

- [Cross-entropy loss](./02-cross-entropy-loss)
- [Confusion matrix and metrics](./03-confusion-matrix-and-metrics)
- [Kernel trick and kernels](/topics/machine-learning/kernel-methods/02-kernel-trick-and-kernels)
- [Neurons and activation functions](/topics/machine-learning/neural-networks/01-neurons-and-activation-functions)
- [scikit-learn linear models](/languages/python/scikit-learn/05-linear-models)
