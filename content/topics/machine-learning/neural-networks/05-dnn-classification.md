---
title: "DNN classification"
date: 2026-12-02
description: "Building a neural-network classifier for Iris: softmax output, suitable cost functions, the hyperparameters to tune, and evaluation with a confusion matrix."
tags: [machine-learning, neural-networks, classification, keras, iris]
lang: python
topic: machine-learning
---

# DNN classification

A classification network differs from a regression one mainly at the end: the output layer has one unit per class with a **softmax**, and the cost is **cross-entropy**. Everything in between — hidden layers, backpropagation, optimizers — is the same.

> The course posed this as the final question (a DNN classifier for Iris: identify the hyperparameters, choose cost functions, tune, and evaluate). The submitted notebook stopped after the regression part, so this page shows how the task is approached rather than reporting coursework results.

---

## Output layer and cost

For $K$ classes:

$$
\hat{y}_k = \text{softmax}(\mathbf{z})_k = \frac{e^{z_k} }{\sum_{j=1}^{K} e^{z_j} }
\qquad
J = -\frac{1}{n}\sum_{i=1}^{n}\sum_{k=1}^{K} y_{ik}\log\hat{y}_{ik}
$$

### Suitable cost functions

| Situation | Output | Keras loss |
|---|---|---|
| Multi-class, integer labels (0, 1, 2) | softmax, $K$ units | `sparse_categorical_crossentropy` |
| Multi-class, one-hot labels | softmax, $K$ units | `categorical_crossentropy` |
| Binary | sigmoid, 1 unit | `binary_crossentropy` |
| Multi-label | sigmoid, $K$ units | `binary_crossentropy` |

MSE on probabilities is possible but trains poorly (weak gradients when confidently wrong).

### Hyperparameters to tune

| Group | Hyperparameters |
|---|---|
| Architecture | number of hidden layers, units per layer, activation |
| Optimization | optimizer, learning rate, batch size, epochs |
| Regularization | L2 weight decay, dropout rate, early-stopping patience |
| Data | input scaling, train/validation split |

---

## Worked example

```python
import itertools
import numpy as np
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import confusion_matrix, classification_report
from tensorflow import keras

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42)
scaler = StandardScaler().fit(X_train)
X_train, X_test = scaler.transform(X_train), scaler.transform(X_test)

def build(units, layers, lr):
    model = keras.Sequential([keras.Input(shape=(4,))])
    for _ in range(layers):
        model.add(keras.layers.Dense(units, activation="relu"))
    model.add(keras.layers.Dense(3, activation="softmax"))
    model.compile(optimizer=keras.optimizers.Adam(learning_rate=lr),
                  loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    return model

early = keras.callbacks.EarlyStopping(monitor="val_loss", patience=30, restore_best_weights=True)
results = []
for units, layers, lr in itertools.product([8, 16, 32], [1, 2], [1e-3, 1e-2]):
    keras.utils.set_random_seed(0)
    model = build(units, layers, lr)
    h = model.fit(X_train, y_train, epochs=500, batch_size=16,
                  validation_split=0.2, callbacks=[early], verbose=0)
    results.append((max(h.history["val_accuracy"]), units, layers, lr))

best = max(results)
print("best (val_acc, units, layers, lr):", best)

keras.utils.set_random_seed(0)
final = build(*best[1:])
final.fit(X_train, y_train, epochs=500, batch_size=16, validation_split=0.2,
          callbacks=[early], verbose=0)
y_pred = final.predict(X_test).argmax(axis=1)
print(confusion_matrix(y_test, y_pred))
print(classification_report(y_test, y_pred, target_names=load_iris().target_names))
```

For more robust tuning, wrap the model with `scikeras.wrappers.KerasClassifier` and use `GridSearchCV`, or use KerasTuner.

---

## What to expect

On Iris, every model in the course — logistic regression, SVMs, trees — reached 93–100 % test accuracy, with errors only between versicolor and virginica. A small network should land in the same range; with 150 samples it is unlikely to beat logistic regression, and its result will vary more between random seeds. The value of the exercise is the workflow, not the score.

---

## Pitfalls

- **Wrong loss/label pairing** — integer labels with `categorical_crossentropy` (or one-hot with the sparse version) raises errors or silently mis-trains.
- **Tuning on the test set** — use the validation split or CV.
- **Seed variance** on tiny datasets — average several seeds before concluding.
- **Softmax plus `from_logits=True`** — either put softmax in the model or tell the loss you pass logits, not both.

---

## See also

- [Multiclass strategies](/topics/machine-learning/classification/04-multiclass-strategies)
- [Cross-entropy loss](/topics/machine-learning/classification/02-cross-entropy-loss)
- [Training: epochs, batches and optimizers](./03-training-epochs-batches-optimizers)
- [Keras classification and tuning](/languages/python/tensorflow/03-classification-and-tuning)
