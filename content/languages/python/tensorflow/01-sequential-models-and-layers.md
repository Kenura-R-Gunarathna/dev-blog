---
title: "Keras: Sequential Models and Dense Layers"
date: 2026-12-02
description: "Building feedforward networks with keras.Sequential, keras.Input and Dense layers, choosing activations, and reading model.summary() parameter counts."
tags: [python, tensorflow, keras, dense, activation]
lang: python
topic: tensorflow
---

# Sequential Models and Dense Layers

A `Sequential` model is an ordered list of layers where each layer's output feeds the next. For tabular data the workhorse is `Dense`: a fully connected layer computing $\mathbf{a} = \sigma(\mathbf{W}\mathbf{x} + \mathbf{b})$.

---

## 1. The diabetes regressor

```python
from tensorflow import keras
from tensorflow.keras import layers

n_features = 10   # diabetes dataset

model = keras.Sequential([
    keras.Input(shape=(n_features,)),
    layers.Dense(64, activation="relu"),
    layers.Dense(32, activation="relu"),
    layers.Dense(1),                 # no activation: linear output for regression
])
model.summary()
```

Parameter counts follow $(\text{inputs} + 1) \times \text{units}$ (the +1 is the bias):

| Layer | Units | Activation | Parameters |
|---|---|---|---|
| Dense 1 | 64 | ReLU | $(10+1)\times 64 = 704$ |
| Dense 2 | 32 | ReLU | $(64+1)\times 32 = 2080$ |
| Output | 1 | linear | $(32+1)\times 1 = 33$ |
| **Total** | | | **2,817** |

### `input_shape` vs `keras.Input`

The original lecture code passed `input_shape=(X_train.shape[1],)` to the first `Dense`. It still works, but Keras 3 prints:

```text
UserWarning: Do not pass an `input_shape`/`input_dim` argument to a layer. When using Sequential models, prefer using an `Input(shape)` object as the first layer in the model instead.
```

Starting the list with `keras.Input(shape=...)` is the current style and also lets `summary()` work before training.

## 2. The prescribed deeper network

The assignment then asked for four tanh hidden layers of 20, 10, 8 and 4 neurons:

```python
model_d = keras.Sequential([
    keras.Input(shape=(n_features,)),
    layers.Dense(20, activation="tanh"),
    layers.Dense(10, activation="tanh"),
    layers.Dense(8, activation="tanh"),
    layers.Dense(4, activation="tanh"),
    layers.Dense(1),
])
```

How it was trained, and why it failed, is on the [next page](/languages/python/tensorflow/02-compile-fit-evaluate).

## 3. Activation choices

| String | Function | Typical place |
|---|---|---|
| `"relu"` | $\max(0, z)$ | hidden layers (default choice) |
| `"tanh"` | $\tanh z$, range $(-1, 1)$ | hidden layers, zero-centred |
| `"sigmoid"` | $1/(1+e^{-z})$ | binary output |
| `"softmax"` | $e^{z_k}/\sum_j e^{z_j}$ | multi-class output |
| `None` / `"linear"` | $z$ | regression output |

You can also pass an activation as its own layer: `layers.Dense(64)` followed by `layers.Activation("relu")`.

## 4. Other useful layers

```python
layers.Dropout(0.2)              # randomly zero 20% of activations during training
layers.BatchNormalization()      # normalize activations per mini-batch
layers.Normalization()           # learnable feature scaling: call .adapt(X_train) first
```

`layers.Normalization` can replace scikit-learn's `StandardScaler` inside the model, so the saved model accepts raw features.

## 5. Building models in a function

Wrapping construction in a function makes hyperparameter loops easy:

```python
def build_mlp(n_inputs, hidden=(64, 32), activation="relu", n_outputs=1, out_activation=None):
    model = keras.Sequential([keras.Input(shape=(n_inputs,))])
    for units in hidden:
        model.add(layers.Dense(units, activation=activation))
    model.add(layers.Dense(n_outputs, activation=out_activation))
    return model
```

## 6. Functional API (when Sequential is not enough)

```python
inputs = keras.Input(shape=(n_features,))
x = layers.Dense(64, activation="relu")(inputs)
x = layers.Dense(32, activation="relu")(x)
outputs = layers.Dense(1)(x)
model = keras.Model(inputs, outputs)
```

Same network, but this style supports multiple inputs/outputs and skip connections.

---

## Pitfalls

- **Activation on the regression output.** `Dense(1, activation="relu")` can never predict negatives; `tanh` caps output at ±1.
- **Wrong input width.** `shape` must equal the number of feature columns after preprocessing (one-hot encoding changes it).
- **No non-linearity.** Stacking `Dense` layers without activations collapses to one linear map.
- **Reusing a model object across experiments.** Rebuild it each time, otherwise training continues from the previous weights.

## See also

- [Feedforward and backpropagation](/topics/machine-learning/neural-networks/02-feedforward-and-backpropagation)
- [compile, fit, evaluate](/languages/python/tensorflow/02-compile-fit-evaluate)
