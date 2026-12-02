---
title: "The kernel trick and kernel functions"
date: 2026-12-02
description: "Kernels as implicit dot products in feature space, why the trick avoids computing high-dimensional features, and the linear, polynomial, RBF and sigmoid kernels with their gamma, degree and coef0 parameters."
tags: [machine-learning, svm, kernel-methods, kernel-trick]
lang: python
topic: machine-learning
---

# The kernel trick and kernel functions

A linear boundary in a richer feature space is a curved boundary in the original space. Kernels give you that richer space **for the price of a dot product**.

---

## Kernel function

Let $\phi: \mathcal{X} \to \mathcal{H}$ map inputs into a (possibly much higher-dimensional) feature space. A **kernel** computes the inner product there directly from the original vectors:

$$
K(\mathbf{x}, \mathbf{x}') = \langle\phi(\mathbf{x}), \phi(\mathbf{x}')\rangle = \phi(\mathbf{x})^\top\phi(\mathbf{x}')
$$

Read it as a **similarity measure**: large when the two points are "alike" in the feature space.

## The kernel trick

The SVM dual and its decision function use the data only via dot products. Replace every $\mathbf{x}_i^\top\mathbf{x}_j$ with $K(\mathbf{x}_i, \mathbf{x}_j)$:

$$
f(\mathbf{x}) = \sum_i \alpha_i y_i\, K(\mathbf{x}_i, \mathbf{x}) + b
$$

The algorithm now behaves as if it worked in $\mathcal{H}$, but never builds $\phi(\mathbf{x})$.

**Small example.** For $\mathbf{x} \in \mathbb{R}^2$ and $K(\mathbf{x}, \mathbf{z}) = (\mathbf{x}^\top\mathbf{z})^2$:

$$
(\mathbf{x}^\top\mathbf{z})^2 = x_1^2z_1^2 + 2x_1x_2z_1z_2 + x_2^2z_2^2 = \phi(\mathbf{x})^\top\phi(\mathbf{z}),\quad \phi(\mathbf{x}) = (x_1^2,\ \sqrt{2}x_1x_2,\ x_2^2)
$$

The kernel costs one 2-D dot product and a square; the explicit map needs 3 coordinates. For degree $p$ in $d$ dimensions the explicit space grows like $O(d^p)$ while the kernel stays $O(d)$. The RBF kernel corresponds to an **infinite**-dimensional $\phi$, which could never be computed explicitly.

A valid kernel must be positive semi-definite (**Mercer's condition**), guaranteeing a convex optimisation problem.

---

## The four kernels in scikit-learn

| Kernel | $K(\mathbf{x}, \mathbf{x}')$ | Parameters | Boundary shape |
|---|---|---|---|
| `linear` | $\mathbf{x}^\top\mathbf{x}'$ | — | Hyperplane |
| `poly` | $(\gamma\,\mathbf{x}^\top\mathbf{x}' + r)^d$ | `degree` $d$, `gamma`, `coef0` $r$ | Polynomial surfaces |
| `rbf` | $\exp(-\gamma\lVert\mathbf{x} - \mathbf{x}'\rVert^2)$ | `gamma` ($= 1/2\sigma^2$) | Smooth, local bumps |
| `sigmoid` | $\tanh(\gamma\,\mathbf{x}^\top\mathbf{x}' + r)$ | `gamma`, `coef0` $r$ | Neural-network-like |

### Hyperparameters

- **`C`** — margin softness (see [maximum margin](./01-svm-maximum-margin)).
- **`kernel`** — which similarity / feature space to use.
- **`degree`** — polynomial order (poly only). Higher → more curvature, more cost, more overfitting risk.
- **`gamma`** — reach of each support vector. **High** $\gamma$ → each point influences only a tiny neighbourhood → wiggly boundaries, overfitting. **Low** $\gamma$ → broad influence → smooth boundaries, possible underfitting. `"scale"` (default) uses $1/(p\cdot\text{Var}(X))$.

### The sigmoid kernel in detail

$$
K(\mathbf{x}, \mathbf{x}') = \tanh(\gamma\,\mathbf{x}^\top\mathbf{x}' + r), \qquad \tanh(z) = \frac{e^z - e^{-z} }{e^z + e^{-z} }
$$

- $\mathbf{x}, \mathbf{x}'$: input vectors; $\mathbf{x}^\top\mathbf{x}'$: their dot product.
- $\gamma$ (`gamma`): slope — how steeply the curve switches between −1 and +1.
- $r$ (`coef0`): intercept — shifts the curve horizontally.
- **Range** of $\tanh$: $(-1, 1)$ with $\tanh(0) = 0$. It is a rescaled logistic sigmoid, $\tanh(z) = 2\sigma(2z) - 1$, whose range is $(0, 1)$ with $\sigma(0) = 0.5$.
- Unlike RBF and polynomial kernels, the sigmoid kernel is **not** PSD for all parameters; it behaves well only for some choices (typically $\gamma > 0$, $r \le 0$ with small magnitude in practice), which is one reason it is rarely the best kernel.

---

## Worked example: kernels on a non-linear problem

```python
from sklearn.datasets import make_moons
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = make_moons(n_samples=400, noise=0.2, random_state=0)
for kernel, extra in [("linear", {}), ("poly", {"degree": 3}),
                      ("rbf", {"gamma": 1}), ("sigmoid", {})]:
    model = make_pipeline(StandardScaler(), SVC(kernel=kernel, **extra))
    print(kernel, cross_val_score(model, X, y, cv=5).mean().round(3))

# effect of gamma on the RBF kernel
for g in (0.01, 1, 100):
    model = make_pipeline(StandardScaler(), SVC(kernel="rbf", gamma=g))
    print("gamma", g, cross_val_score(model, X, y, cv=5).mean().round(3))
```

---

## In the coursework

Best configuration per kernel family on Iris (5-fold CV on 105 training flowers):

| Kernel | Best parameters | CV accuracy | Test accuracy |
|---|---|---|---|
| linear | $C = 100$ | 98.10 % | **93.33 %** |
| rbf | $C = 1$, $\gamma = 0.1$ | 98.10 % | 91.11 % |
| poly | $C = 1$, degree 2, $\gamma = 0.1$ | 98.10 % | 91.11 % |
| sigmoid | $C = 1$, $\gamma = 0.1$ | 98.10 % | 91.11 % |

Every kernel tied on CV accuracy — Iris is close to linearly separable once scaled, so extra flexibility buys nothing and the simplest kernel wins. On California Housing (next page), by contrast, the RBF kernel clearly beat linear, polynomial and sigmoid kernels.

---

## Pitfalls

- **Large grids explode**: every extra value of $\gamma$ multiplies the number of fits; tune $C$ and $\gamma$ on a log scale.
- **High $\gamma$ with high $C$** is the classic overfitting corner.
- **Sigmoid kernel** may give non-convex problems and poor results; try RBF first.
- **Kernel matrices are $n \times n$** — memory grows quadratically with the number of samples.

---

## See also

- [SVM maximum margin](./01-svm-maximum-margin)
- [Support vector regression](./03-support-vector-regression)
- [Activation functions](/topics/machine-learning/neural-networks/01-neurons-and-activation-functions)
- [scikit-learn support vector machines](/languages/python/scikit-learn/06-support-vector-machines)
