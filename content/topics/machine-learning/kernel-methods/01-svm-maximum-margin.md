---
title: "SVM: optimal hyperplane, margin and C"
date: 2026-12-02
description: "Decision boundaries, the maximum-margin hyperplane, support vectors, hard and soft margins with slack variables, hinge loss and the role of C."
tags: [machine-learning, svm, classification, margin]
lang: python
topic: machine-learning
---

# SVM: optimal hyperplane, margin and C

Many lines can separate two classes. A support vector machine picks the one that stays **as far as possible from the nearest points** of both classes, which tends to generalize best.

---

## Key terms

- **Decision boundary** — the surface where the decision function is zero, $\lbrace \mathbf{x} : \mathbf{w}^\top\mathbf{x} + b = 0 \rbrace$. In $d$ dimensions a linear boundary is a $(d-1)$-dimensional hyperplane.
- **Margin** — the gap between the boundary and the closest training points.
- **Support vectors** — those closest points. Only they determine the boundary; moving any other point (without crossing the margin) changes nothing.
- **Optimal hyperplane** — the separating hyperplane with the largest margin.

---

## Hard margin

Labels are $y_i \in \lbrace -1, +1 \rbrace$. Scale $\mathbf{w}, b$ so that the closest points satisfy $\lvert\mathbf{w}^\top\mathbf{x} + b\rvert = 1$. The two bounding planes are $\mathbf{w}^\top\mathbf{x} + b = \pm 1$, and the distance between them is

$$
M = \frac{2}{\lVert\mathbf{w}\rVert}
$$

(distance from a point to a hyperplane is $\lvert\mathbf{w}^\top\mathbf{x} + b\rvert / \lVert\mathbf{w}\rVert$). Maximising $M$ is the same as minimising $\lVert\mathbf{w}\rVert^2$:

$$
\min_{\mathbf{w}, b}\ \frac{1}{2}\lVert\mathbf{w}\rVert^2 \quad \text{s.t.}\quad y_i(\mathbf{w}^\top\mathbf{x}_i + b) \ge 1\ \ \forall i
$$

This is a convex quadratic program with a unique solution — but it only exists when the data are perfectly separable, and a single outlier can drag the boundary.

## Soft margin

Allow violations with **slack variables** $\xi_i \ge 0$ and charge for them:

$$
\min_{\mathbf{w}, b, \boldsymbol{\xi} }\ \frac{1}{2}\lVert\mathbf{w}\rVert^2 + C\sum_i \xi_i \quad\text{s.t.}\quad y_i(\mathbf{w}^\top\mathbf{x}_i + b) \ge 1 - \xi_i,\ \ \xi_i \ge 0
$$

- $\xi_i = 0$ — on the correct side, outside the margin.
- $0 < \xi_i \le 1$ — inside the margin but correctly classified.
- $\xi_i > 1$ — misclassified.

Eliminating $\xi_i$ gives the equivalent unconstrained form with the **hinge loss**:

$$
\min_{\mathbf{w}, b}\ \frac{1}{2}\lVert\mathbf{w}\rVert^2 + C\sum_i \max\big(0,\ 1 - y_i(\mathbf{w}^\top\mathbf{x}_i + b)\big)
$$

### The role of $C$

| $C$ | Margin | Bias / variance | Risk |
|---|---|---|---|
| Large | Narrow; few violations tolerated | Low bias, high variance | Overfitting to noise |
| Small | Wide; many violations tolerated | High bias, low variance | Underfitting |

$C$ plays the same role as $1/\alpha$ in Ridge or $C$ in logistic regression.

## The dual form (why kernels work)

Using Lagrange multipliers $\alpha_i$, the solution can be written as $\mathbf{w} = \sum_i \alpha_i y_i \mathbf{x}_i$ with $0 \le \alpha_i \le C$; points with $\alpha_i > 0$ are the support vectors. The decision function becomes

$$
f(\mathbf{x}) = \sum_i \alpha_i y_i\, \mathbf{x}_i^\top\mathbf{x} + b
$$

The data appear **only through dot products** — the door through which the [kernel trick](./02-kernel-trick-and-kernels) enters.

---

## Worked example

```python
import numpy as np
from sklearn.datasets import load_iris
from sklearn.svm import SVC

iris = load_iris()
X = iris.data[:100, 2:4]                 # setosa vs versicolor, petal features
y = np.where(iris.target[:100] == 0, -1, 1)

for C in (0.01, 1, 100):
    svm = SVC(kernel="linear", C=C).fit(X, y)
    w = svm.coef_[0]
    print(f"C={C:<6} margin={2 / np.linalg.norm(w):.3f}  support vectors={svm.n_support_.sum()}")
```

Smaller $C$ gives a wider margin and many more support vectors; larger $C$ shrinks the margin to the few points that matter.

---

## In the coursework

Iris (150 samples, 3 classes), stratified 70/30 split, `StandardScaler` + `SVC` in a pipeline:

- A default RBF SVC already scored **93.33 %** on the 45 test flowers.
- A grid over kernels, $C \in$ {0.1, 1, 10, 100}, degree and $\gamma$ with 5-fold CV selected a **linear kernel with $C = 100$** — 98.10 % CV accuracy and 93.33 % test accuracy (42/45). The large $C$ makes sense: the classes are nearly linearly separable after scaling, so few violations need tolerating.
- All three errors were virginica predicted as versicolor; setosa was perfect. The report attributes these to genuine overlap of petal measurements — errors no boundary can avoid on this feature set.

SVMs handle 3 classes with **one-vs-one** internally (3 pairwise classifiers).

---

## Pitfalls

- **Unscaled features** — margins are distances, so a feature in large units dominates.
- **Huge $C$ on noisy data** — the boundary contorts around outliers.
- **Probability outputs** need `probability=True` (Platt scaling with internal CV), which is slow and only approximately calibrated.
- **Training cost** grows roughly quadratically or worse with $n$; for very large datasets use `LinearSVC` or SGD.

---

## See also

- [The kernel trick and kernels](./02-kernel-trick-and-kernels)
- [Bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff)
- [Loss functions](/topics/machine-learning/foundations/05-loss-functions)
- [scikit-learn support vector machines](/languages/python/scikit-learn/06-support-vector-machines)
