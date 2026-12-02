---
title: "Case study: DNN regression on diabetes"
date: 2026-12-02
description: "A Keras DNN that predicts diabetes progression well, a modified tanh/SGD/MAE network that collapses to a constant, and a diagnosis of why."
tags: [machine-learning, neural-networks, regression, keras, case-study]
lang: python
topic: machine-learning
---

# Case study: DNN regression on diabetes

Two networks of similar size were trained on the same data. One learned the trend; the other predicted the same number for every patient. Comparing them is a compact lesson in how optimization settings decide whether a network learns at all.

---

## The data

scikit-learn's diabetes dataset: **442 patients**, 10 features (age, sex, BMI, blood pressure, six serum measurements — already mean-centred and scaled), target = disease progression one year later (≈ 25–346, mean ≈ 152). Split 80/20 (353 train, 89 test, `random_state=42`), features standardized on the training set.

---

## Model A — the working network

| Layer | Units | Activation | Parameters |
|---|---|---|---|
| Input | 10 | — | — |
| Dense 1 | 64 | ReLU | 704 |
| Dense 2 | 32 | ReLU | 2,080 |
| Output | 1 | linear | 33 |

Compiled with **Adam**, **MSE** loss, MAE metric; 100 epochs, batch size 32, 20 % validation split.

```python
import numpy as np
from sklearn.datasets import load_diabetes
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from tensorflow import keras

X, y = load_diabetes(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
scaler = StandardScaler()
X_train = scaler.fit_transform(X_train)
X_test = scaler.transform(X_test)

model = keras.Sequential([
    keras.Input(shape=(X_train.shape[1],)),
    keras.layers.Dense(64, activation="relu"),
    keras.layers.Dense(32, activation="relu"),
    keras.layers.Dense(1),
])
model.compile(optimizer="adam", loss="mse", metrics=["mae"])
history = model.fit(X_train, y_train, epochs=100, batch_size=32, validation_split=0.2, verbose=0)
mse, mae = model.evaluate(X_test, y_test, verbose=0)
print(f"Test MSE {mse:.2f}  Test MAE {mae:.2f}")
```

**Results**: test MSE **3142.8** (RMSE ≈ 56), test MAE **44.3**. Training and validation curves fell together, so there was no overfitting. Predictions follow the $\hat{y} = y$ line with wide scatter, under-predicting the highest progressions and over-predicting the lowest (regression to the mean with few extreme samples) — about what can be expected from 10 clinical measurements on a small, noisy dataset.

---

## Model B — the required modification

| Setting | Value |
|---|---|
| Hidden layers | 4: 20 → 10 → 8 → 4 units |
| Hidden activation | tanh |
| Loss / metric | **MAE** / MSE |
| Optimizer | plain **SGD** ($\eta = 0.01$) |
| Epochs / batch | 100 / **200** |

```python
model_b = keras.Sequential([
    keras.Input(shape=(X_train.shape[1],)),
    keras.layers.Dense(20, activation="tanh"),
    keras.layers.Dense(10, activation="tanh"),
    keras.layers.Dense(8, activation="tanh"),
    keras.layers.Dense(4, activation="tanh"),
    keras.layers.Dense(1),
])
model_b.compile(optimizer="sgd", loss="mae", metrics=["mse"])
model_b.fit(X_train, y_train, epochs=100, batch_size=200, validation_split=0.2, verbose=0)
```

**Results**: test MAE **136.0**, test MSE **23,793**, **$R^2 = -3.49$** — far worse than predicting the mean for everyone. Every prediction was ≈ 10.

![Modified DNN: predicted vs actual](/ml/dnn-modified-actual-vs-pred.png)

---

## Diagnosis

1. **Too few updates.** ≈ 282 samples after the validation split ÷ batch 200 = 2 updates per epoch, ≈ 200 updates in total.
2. **Constant-size gradient.** $\partial\,\text{MAE}/\partial\hat{y} = \pm 1$ no matter how wrong the prediction is. With plain SGD at $\eta = 0.01$ the output bias moves ≈ 0.01 per update — but the target is ≈ 150 away from the initial output near 0. Training MAE only fell from ≈ 159 to ≈ 149.
3. **Unscaled target and saturating tanh.** The last hidden layer can only output values in $(-1, 1)$, so reaching $y \approx 150$ requires very large output weights; large weights push tanh units into saturation where $\tanh' \approx 0$, choking the gradient through the 4-layer stack.

**The fault is the training configuration, not the data or the architecture.** Keeping the required architecture, it could be fixed by standardizing $y$, using `SGD(learning_rate=0.1, momentum=0.9)` or Adam, a smaller batch size, and more epochs.

```python
# a fix that keeps the required architecture
y_mu, y_sd = y_train.mean(), y_train.std()
model_b.compile(optimizer=keras.optimizers.SGD(learning_rate=0.05, momentum=0.9),
                loss="mae", metrics=["mse"])
model_b.fit(X_train, (y_train - y_mu) / y_sd, epochs=300, batch_size=32,
            validation_split=0.2, verbose=0)
y_pred = model_b.predict(X_test).ravel() * y_sd + y_mu
```

---

## Pitfalls highlighted by this case

- Always compare against a **baseline** (predict the mean, or linear regression). A negative $R^2$ is an alarm.
- **Scale the target** for networks with bounded hidden activations.
- **Look at the predictions**, not just the loss number — a constant prediction is obvious in a scatter plot.
- **Count updates**, not epochs.

---

## See also

- [Training: epochs, batches and optimizers](./03-training-epochs-batches-optimizers)
- [Neurons and activation functions](./01-neurons-and-activation-functions)
- [Regression metrics](/topics/machine-learning/regression/02-regression-metrics)
- [Keras compile, fit and evaluate](/languages/python/tensorflow/02-compile-fit-evaluate)
