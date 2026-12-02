---
title: "Training: epochs, batches and optimizers"
date: 2026-12-02
description: "Epochs, batch size and updates per epoch, the learning rate, SGD, momentum, RMSprop and Adam, reading loss curves, and early stopping and other overfitting controls."
tags: [machine-learning, neural-networks, optimizers, training]
lang: python
topic: machine-learning
---

# Training: epochs, batches and optimizers

The same architecture can train beautifully or not at all depending on a few training settings. This page defines them and shows how to read the evidence in loss curves.

---

## Vocabulary

| Term | Definition |
|---|---|
| **Epoch** | One complete pass of the entire training set through the network (forward + backward). |
| **Batch size** $b$ | Samples processed before one parameter update. |
| **Iteration / step** | One update. Updates per epoch $= \lceil N / b \rceil$. |
| **Learning rate** $\eta$ | Step size of each update. |
| **Optimizer** | The rule that turns gradients into updates. |

| Batch size | Name | Behaviour |
|---|---|---|
| 1 | Stochastic GD | Very noisy, many updates |
| between | Mini-batch GD | Standard; noise helps escape poor regions |
| $N$ | Full-batch GD | Smooth, but one update per epoch |

**Count your updates.** With 282 training samples (after a 20 % validation split), batch size 32 gives 9 updates per epoch (900 over 100 epochs); batch size 200 gives just 2 per epoch (200 in total).

---

## Optimizers

**SGD**

$$
\boldsymbol{\theta} \leftarrow \boldsymbol{\theta} - \eta\,\mathbf{g}, \qquad \mathbf{g} = \nabla_{\boldsymbol{\theta} } J
$$

**SGD with momentum** — accumulate a velocity that smooths and accelerates movement along consistent directions:

$$
\mathbf{v} \leftarrow \mu\mathbf{v} - \eta\,\mathbf{g}, \qquad \boldsymbol{\theta} \leftarrow \boldsymbol{\theta} + \mathbf{v}
$$

**RMSprop** — divide each parameter's step by a running RMS of its gradients (per-parameter learning rates).

**Adam** — momentum + RMSprop with bias correction:

$$
\mathbf{m} \leftarrow \beta_1\mathbf{m} + (1-\beta_1)\mathbf{g},\quad
\mathbf{s} \leftarrow \beta_2\mathbf{s} + (1-\beta_2)\mathbf{g}^2,\quad
\boldsymbol{\theta} \leftarrow \boldsymbol{\theta} - \eta\frac{\hat{\mathbf{m} } }{\sqrt{\hat{\mathbf{s} } } + \epsilon}
$$

where $\hat{\mathbf{m} }, \hat{\mathbf{s} }$ are the bias-corrected moments. Defaults $\eta = 0.001$, $\beta_1 = 0.9$, $\beta_2 = 0.999$ work for many problems, which is why Adam is the usual first choice.

### Learning rate

- Too small → slow; the loss barely moves.
- Too large → the loss oscillates or diverges.
- Schedules (decay, `ReduceLROnPlateau`) lower it as training progresses.

---

## Reading loss curves

| Training loss | Validation loss | Diagnosis |
|---|---|---|
| Falling, then flat | Tracks training closely | Good fit |
| Falling | Falls then **rises** | Overfitting — stop earlier or regularize |
| Barely moving | Barely moving | Underfitting / optimization failure — check learning rate, scaling, updates |
| Wild oscillation | Wild oscillation | Learning rate too high |

**Overfitting controls** for networks: early stopping on validation loss, L2 weight decay, dropout, smaller networks, more data. None was needed for the course's diabetes model, whose curves tracked each other.

---

## Worked example

```python
import tensorflow as tf
from tensorflow import keras

model = keras.Sequential([
    keras.Input(shape=(10,)),
    keras.layers.Dense(64, activation="relu"),
    keras.layers.Dense(32, activation="relu"),
    keras.layers.Dense(1),
])
model.compile(optimizer=keras.optimizers.Adam(learning_rate=1e-3), loss="mse", metrics=["mae"])

early = keras.callbacks.EarlyStopping(monitor="val_loss", patience=20, restore_best_weights=True)
history = model.fit(X_train, y_train, epochs=300, batch_size=32,
                    validation_split=0.2, callbacks=[early], verbose=0)

import matplotlib.pyplot as plt
plt.plot(history.history["loss"], label="train")
plt.plot(history.history["val_loss"], label="validation")
plt.xlabel("epoch"); plt.ylabel("MSE"); plt.legend(); plt.show()
```

Swap the optimizer to see the difference: `keras.optimizers.SGD(learning_rate=0.01)` versus `SGD(learning_rate=0.01, momentum=0.9)` versus Adam.

---

## In the coursework

![Training and validation loss of the diabetes DNN](/ml/dnn-loss-curves.png)

- **Original diabetes model** (Adam, MSE, batch 32, 100 epochs): training and validation MSE fell together and levelled off (final train ≈ 2819, validation ≈ 2911) — **no overfitting**.
- **Modified model** (SGD $\eta = 0.01$, MAE loss, batch 200, 100 epochs): only ~200 updates in total, each moving the output by tiny constant-size steps; the training MAE crawled from ≈ 159 to ≈ 149 and the network never left its starting region. Same data, nearly the same capacity, completely different outcome — training configuration matters as much as architecture.

---

## Pitfalls

- **Judging by epochs instead of updates** — large batches need more epochs or a larger learning rate.
- **No validation split** — you cannot see overfitting.
- **Unscaled inputs or targets** make a single learning rate inappropriate for all parameters.
- **Comparing runs without fixing seeds** — results vary between runs; use `keras.utils.set_random_seed`.

---

## See also

- [Feedforward and backpropagation](./02-feedforward-and-backpropagation)
- [Case study: DNN regression on diabetes](./04-dnn-regression-case-study)
- [Gradient descent](/topics/machine-learning/foundations/06-gradient-descent)
- [Keras compile, fit and evaluate](/languages/python/tensorflow/02-compile-fit-evaluate)
