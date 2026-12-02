---
title: "Keras: compile, fit and evaluate"
date: 2026-12-02
description: "Configuring losses, metrics and optimizers with compile, training with epochs, batch size and validation_split, reading History, and diagnosing the diabetes DNN that failed to learn."
tags: [python, tensorflow, keras, training, optimizers, loss-curves]
lang: python
topic: tensorflow
---

# compile, fit and evaluate

Three calls turn a model definition into a trained, measured model:

```mermaid
flowchart LR
    A[compile optimizer loss metrics] --> B[fit epochs batch_size validation]
    B --> C[History]
    B --> D[evaluate on test]
    D --> E[predict]
```

---

## 1. The full diabetes workflow

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import load_diabetes
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from tensorflow import keras
from tensorflow.keras import layers

X, y = load_diabetes(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

scaler = StandardScaler()
X_train = scaler.fit_transform(X_train)
X_test = scaler.transform(X_test)

model = keras.Sequential([
    keras.Input(shape=(X_train.shape[1],)),
    layers.Dense(64, activation="relu"),
    layers.Dense(32, activation="relu"),
    layers.Dense(1),
])
model.compile(optimizer="adam", loss="mse", metrics=["mae"])

history = model.fit(X_train, y_train, epochs=100, batch_size=32,
                    validation_split=0.2, verbose=1)

loss, mae = model.evaluate(X_test, y_test, verbose=0)
print(f"Test MSE: {loss:.2f}, Test MAE: {mae:.2f}")
```

```text
Test MSE: 3142.82, Test MAE: 44.26
```

Results vary slightly between runs because weights start random.

## 2. `compile`

| Argument | Examples | Role |
|---|---|---|
| `optimizer` | `"adam"`, `"sgd"`, `keras.optimizers.SGD(learning_rate=0.1, momentum=0.9)` | how weights move |
| `loss` | `"mse"`, `"mae"`, `"huber"`, `"sparse_categorical_crossentropy"` | what is minimized |
| `metrics` | `["mae"]`, `["mse"]`, `["accuracy"]` | reported only, not optimized |

Strings use default settings: `"sgd"` is plain SGD with learning rate 0.01 and no momentum; `"adam"` uses learning rate 0.001. Pass an optimizer object to change them.

## 3. `fit`

- **`epochs`**: full passes over the training data.
- **`batch_size`**: samples per weight update. Updates per epoch = $\lceil N_{train} / \text{batch} \rceil$.
- **`validation_split`**: fraction of the **last** rows of `X_train` held out (not shuffled first). Use `validation_data=(X_val, y_val)` for an explicit set.
- **`verbose`**: 0 silent, 1 progress bar, 2 one line per epoch.

With 353 training rows and `validation_split=0.2`, about 282 rows remain: 9 updates per epoch at batch 32.

## 4. `History`

`fit` returns a `History` whose `.history` dict has one list per tracked value: `loss`, each metric name, and `val_` versions when validation is used.

```python
print(history.history.keys())   # dict_keys(['loss', 'mae', 'val_loss', 'val_mae'])

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 5))
ax1.plot(history.history["loss"], label="Training loss")
ax1.plot(history.history["val_loss"], label="Validation loss")
ax1.set(title="Loss (MSE)", xlabel="Epoch")
ax2.plot(history.history["mae"], label="Training MAE")
ax2.plot(history.history["val_mae"], label="Validation MAE")
ax2.set(title="MAE", xlabel="Epoch")
for ax in (ax1, ax2):
    ax.legend()
    ax.grid(True)
plt.tight_layout()
```

Training and validation curves fell and flattened together, so the model was not overfitting. Validation loss rising while training loss keeps falling is the overfitting signature.

## 5. `evaluate` and `predict`

`evaluate` returns `[loss, metric1, metric2, ...]` in compile order, so unpack accordingly. `predict` returns shape `(n, 1)` for a single output; flatten it before scikit-learn metrics or plotting:

```python
y_pred = model.predict(X_test).flatten()

plt.scatter(y_test, y_pred, alpha=0.7, edgecolor="k")
lims = [min(y_test.min(), y_pred.min()), max(y_test.max(), y_pred.max())]
plt.plot(lims, lims, "r--", label="Ideal y = x")
```

## 6. Case study: a configuration that cannot learn

The assignment then required 20-10-8-4 tanh layers, MAE loss, MSE metric, SGD, 100 epochs and batch size 200:

```python
from sklearn.metrics import r2_score

model_d.compile(optimizer="sgd", loss="mae", metrics=["mse"])
history_d = model_d.fit(X_train, y_train, epochs=100, batch_size=200, validation_split=0.2)

test_mae_d, test_mse_d = model_d.evaluate(X_test, y_test, verbose=0)   # loss first: MAE
r2_d = r2_score(y_test, model_d.predict(X_test).flatten())
```

```text
Test MAE: 136.00, Test MSE: 23793, R²: -3.49
```

Every prediction came out near 10 while targets sit around 150. The causes stack up:

1. **Two updates per epoch** (about 282 rows / batch 200), so only about 200 steps in total.
2. **MAE has a constant-size gradient** ($\pm 1$), and plain SGD at 0.01 moves the output bias about 0.01 per step.
3. **Unscaled target with tanh hidden units**: outputs in $(-1, 1)$ must be multiplied by large weights to reach 150, which drives tanh into saturation.

Keeping the required architecture, any of these fixes it: scale `y`, use `keras.optimizers.SGD(learning_rate=0.1, momentum=0.9)`, lower the batch size, or train longer.

---

## Pitfalls

- **Unpacking `evaluate` in the wrong order.** The loss comes first, whatever it is.
- **`validation_split` on sorted data.** It takes the last rows; shuffle first if the data is ordered.
- **Comparing losses across different loss functions.** An MAE loss and an MSE loss are on different scales.
- **Forgetting to scale.** Features need it for stable gradients; large regression targets often do too.

## See also

- [Training: epochs, batches, optimizers](/topics/machine-learning/neural-networks/03-training-epochs-batches-optimizers)
- [DNN regression case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study)
- [Classification and tuning](/languages/python/tensorflow/03-classification-and-tuning)
