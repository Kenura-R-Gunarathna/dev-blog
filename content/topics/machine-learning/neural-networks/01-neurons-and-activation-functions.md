---
title: "Neurons and activation functions"
date: 2026-12-02
description: "The artificial neuron and perceptron, why non-linear activations are essential, and the sigmoid, tanh, ReLU, softmax and linear activations with their derivatives and uses."
tags: [machine-learning, neural-networks, activation-functions, perceptron]
lang: python
topic: machine-learning
---

# Neurons and activation functions

Every neural network is built from one repeated unit: take a weighted sum of inputs, add a bias, and pass the result through an **activation function**.

---

## The artificial neuron

$$
z = \mathbf{w}^\top\mathbf{x} + b, \qquad a = \sigma(z)
$$

- $\mathbf{w}$ — weights (one per input), $b$ — bias.
- $z$ — the *net input* or pre-activation.
- $\sigma$ — the activation; $a$ — the neuron's output.

The classic **perceptron** uses a step function ($a = 1$ if $z \ge 0$, else 0) and can only learn linearly separable problems. Replace the step with a sigmoid and you have exactly [logistic regression](/topics/machine-learning/classification/01-logistic-regression) — a single neuron.

## Why non-linearity is essential

Without activations, two layers compose into one linear map:

$$
W_2(W_1\mathbf{x} + \mathbf{b}_1) + \mathbf{b}_2 = \underbrace{W_2W_1}_{W_\text{eff} }\mathbf{x} + \underbrace{W_2\mathbf{b}_1 + \mathbf{b}_2}_{\mathbf{b}_\text{eff} }
$$

Any depth of purely linear layers is still a linear model. Non-linear activations are what let depth add expressive power (with enough hidden units an MLP can approximate any continuous function — the universal approximation theorem).

---

## Common activations

| Name | Formula | Range | Derivative | Typical use |
|---|---|---|---|---|
| Sigmoid | $\dfrac{1}{1 + e^{-z} }$ | $(0, 1)$ | $\sigma(1 - \sigma)$, max 0.25 | Binary output probability |
| Tanh | $\dfrac{e^z - e^{-z} }{e^z + e^{-z} }$ | $(-1, 1)$ | $1 - \tanh^2 z$ | Zero-centred hidden layers |
| ReLU | $\max(0, z)$ | $[0, \infty)$ | 1 if $z > 0$ else 0 | Default for hidden layers |
| Softmax | $\dfrac{e^{z_k} }{\sum_j e^{z_j} }$ | $(0, 1)$, sums to 1 | — | Multi-class output |
| Linear | $z$ | $\mathbb{R}$ | 1 | Regression output |

**Saturation**: sigmoid and tanh flatten out for large $\lvert z\rvert$, so their derivatives approach 0 and gradients flowing backwards through many such layers shrink (*vanishing gradients*). ReLU does not saturate for positive inputs, which is why it became the default for hidden layers. Its weakness is "dead" units stuck at $z < 0$; variants like Leaky ReLU address that.

---

## Worked example

```python
import numpy as np
import matplotlib.pyplot as plt

z = np.linspace(-5, 5, 400)
acts = {
    "sigmoid": 1 / (1 + np.exp(-z)),
    "tanh": np.tanh(z),
    "relu": np.maximum(0, z),
}
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
for name, a in acts.items():
    ax[0].plot(z, a, label=name)
    ax[1].plot(z, np.gradient(a, z), label=name)
ax[0].set_title("activation"); ax[1].set_title("derivative")
for a in ax:
    a.legend(); a.grid(True, ls=":")
plt.show()

def softmax(v):
    e = np.exp(v - v.max())          # subtract the max for numerical stability
    return e / e.sum()

print(softmax(np.array([2.0, 1.0, 0.1])).round(3))   # [0.659 0.242 0.099]
```

In Keras, activations are chosen per layer: `Dense(64, activation="relu")`, `Dense(3, activation="softmax")`, `Dense(1)` (linear).

---

## In the coursework

- The DNN assignment asked for the role of the activation function and summarised the five activations above.
- The working diabetes network used **ReLU** hidden layers and a **linear** output; the modified network was required to use **tanh** in all four hidden layers, which contributed to its failure (saturated tanh units with an unscaled target — see the [case study](./04-dnn-regression-case-study)).
- The same functions appear elsewhere: the sigmoid in logistic regression and `tanh` as the SVM [sigmoid kernel](/topics/machine-learning/kernel-methods/02-kernel-trick-and-kernels).

---

## Pitfalls

- **Sigmoid in deep hidden stacks** → vanishing gradients.
- **Wrong output activation** — softmax for single-label multiclass, sigmoid for binary/multi-label, linear for regression. A ReLU output can never predict negatives.
- **Bounded hidden units with large targets** — tanh layers output at most ±1, so the final layer must scale up; standardize the target instead.

---

## See also

- [Feedforward and backpropagation](./02-feedforward-and-backpropagation)
- [Logistic regression and the sigmoid](/topics/machine-learning/classification/01-logistic-regression)
- [Keras sequential models and layers](/languages/python/tensorflow/01-sequential-models-and-layers)
