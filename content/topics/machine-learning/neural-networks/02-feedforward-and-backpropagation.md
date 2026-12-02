---
title: "Feedforward and backpropagation"
date: 2026-12-02
description: "Layer-by-layer forward propagation in matrix form and the derivation of backpropagation with the chain rule, implemented from scratch in NumPy."
tags: [machine-learning, neural-networks, backpropagation, deep-learning]
lang: python
topic: machine-learning
---

# Feedforward and backpropagation

Training a network is a loop of two passes: **forward** to compute predictions and the cost, **backward** to compute how the cost changes with every weight.

---

## Feedforward

Let $\mathbf{a}^{(0)} = \mathbf{x}$. For each layer $l = 1, \dots, L$:

$$
\mathbf{z}^{(l)} = W^{(l)}\mathbf{a}^{(l-1)} + \mathbf{b}^{(l)}, \qquad \mathbf{a}^{(l)} = \sigma^{(l)}(\mathbf{z}^{(l)})
$$

$W^{(l)}$ has shape (units in layer $l$) × (units in layer $l-1$). The prediction is $\hat{\mathbf{y} } = \mathbf{a}^{(L)}$ and the cost is $J(\hat{\mathbf{y} }, \mathbf{y})$.

**Parameter count** of a dense layer: $n_\text{in}\cdot n_\text{out} + n_\text{out}$. The diabetes network 10 → 64 → 32 → 1 has $704 + 2080 + 33 = 2817$ parameters.

---

## Backpropagation

Define the error signal of layer $l$ as $\boldsymbol{\delta}^{(l)} = \partial J / \partial\mathbf{z}^{(l)}$.

**Output layer:**

$$
\boldsymbol{\delta}^{(L)} = \nabla_{\mathbf{a}^{(L)} } J \odot \sigma'(\mathbf{z}^{(L)})
$$

(for softmax + cross-entropy or sigmoid + binary cross-entropy this simplifies to $\hat{\mathbf{y} } - \mathbf{y}$; for a linear output with MSE it is $\frac{2}{n}(\hat{\mathbf{y} } - \mathbf{y})$).

**Propagate backwards** with the chain rule:

$$
\boldsymbol{\delta}^{(l)} = \big((W^{(l+1)})^\top\boldsymbol{\delta}^{(l+1)}\big)\odot\sigma'(\mathbf{z}^{(l)})
$$

**Gradients** for every layer:

$$
\frac{\partial J}{\partial W^{(l)} } = \boldsymbol{\delta}^{(l)}\,(\mathbf{a}^{(l-1)})^\top, \qquad
\frac{\partial J}{\partial\mathbf{b}^{(l)} } = \boldsymbol{\delta}^{(l)}
$$

(summed or averaged over the samples in a batch). One forward plus one backward pass yields the gradient of the cost with respect to **every** parameter at roughly twice the cost of a forward pass — this efficiency is what makes deep learning practical.

**Why gradients vanish**: each step multiplies by $\sigma'(\mathbf{z}^{(l)})$. For saturated sigmoid/tanh units this factor is near 0, so the product over many layers can become tiny.

```mermaid
flowchart LR
    X["Input x"] -->|"W1, b1"| H1["Hidden a1"]
    H1 -->|"W2, b2"| H2["Hidden a2"]
    H2 -->|"W3, b3"| Y["Output y-hat"]
    Y --> J["Cost J"]
    J -.->|"delta3"| H2
    H2 -.->|"delta2"| H1
    H1 -.->|"delta1"| X
```

---

## Worked example: a 2-layer network in NumPy

```python
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.preprocessing import StandardScaler

X, y = load_diabetes(return_X_y=True)
X = StandardScaler().fit_transform(X)
y = ((y - y.mean()) / y.std()).reshape(-1, 1)      # standardized target

rng = np.random.default_rng(0)
n, d, h = X.shape[0], X.shape[1], 16
W1 = rng.normal(0, np.sqrt(2 / d), (d, h)); b1 = np.zeros(h)    # He initialisation
W2 = rng.normal(0, np.sqrt(1 / h), (h, 1)); b2 = np.zeros(1)
eta = 0.05

for epoch in range(500):
    # forward
    z1 = X @ W1 + b1
    a1 = np.maximum(0, z1)                 # ReLU
    y_hat = a1 @ W2 + b2                   # linear output
    loss = np.mean((y_hat - y) ** 2)

    # backward
    d2 = 2 * (y_hat - y) / n               # dJ/dz2
    gW2, gb2 = a1.T @ d2, d2.sum(axis=0)
    d1 = (d2 @ W2.T) * (z1 > 0)            # chain rule through ReLU
    gW1, gb1 = X.T @ d1, d1.sum(axis=0)

    # gradient descent update
    W1 -= eta * gW1; b1 -= eta * gb1
    W2 -= eta * gW2; b2 -= eta * gb2
    if epoch % 100 == 0:
        print(epoch, round(loss, 4))
```

Frameworks like Keras compute exactly these gradients automatically (automatic differentiation) — `model.fit` hides the loop.

---

## In the coursework

The DNN assignment asked for explanations of feedforward and backpropagation, the role of activation and cost functions, and how gradient descent plus backpropagation minimise the cost. The training loop described:

1. Initialise weights randomly (e.g. Glorot/He), biases to zero.
2. Forward pass a batch, compute $\hat{y}$ and $J$.
3. Backward pass to get $\nabla_W J$ and $\nabla_b J$ for every layer.
4. Update $W \leftarrow W - \eta\,\nabla_W J$, $b \leftarrow b - \eta\,\nabla_b J$.
5. Repeat for every batch and epoch until $J$ stops decreasing.

---

## Pitfalls

- **Zero initialisation** makes every unit in a layer identical forever (symmetry); initialise randomly.
- **Exploding gradients** with large weights or learning rates — scale inputs, use sensible initialisation, clip gradients if needed.
- **Shape bugs** — keep the $(n_\text{out}, n_\text{in})$ vs $(n_\text{in}, n_\text{out})$ convention consistent.

---

## See also

- [Neurons and activation functions](./01-neurons-and-activation-functions)
- [Training: epochs, batches and optimizers](./03-training-epochs-batches-optimizers)
- [Gradient descent](/topics/machine-learning/foundations/06-gradient-descent)
- [Keras compile, fit and evaluate](/languages/python/tensorflow/02-compile-fit-evaluate)
