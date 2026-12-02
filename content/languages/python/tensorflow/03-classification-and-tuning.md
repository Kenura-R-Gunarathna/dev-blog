---
title: "Keras: Classification, Callbacks and Hyperparameter Tuning"
date: 2026-12-02
description: "Building a softmax DNN classifier for iris with sparse categorical cross-entropy, stopping early with callbacks, running a small hyperparameter search, and evaluating with scikit-learn metrics."
tags: [python, tensorflow, keras, classification, softmax, early-stopping, tuning]
lang: python
topic: tensorflow
---

# Classification, Callbacks and Hyperparameter Tuning

The final assignment question asked for a DNN classifier on iris: identify the hyperparameters, choose a cost function, tune, then analyse errors with a confusion matrix and classification report. **That part was not completed in the coursework notebook**, so this page shows how it would be done with the same tools; no results from it are quoted here.

---

## 1. Data

```python
import numpy as np
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

iris = load_iris()
X, y = iris.data, iris.target            # y is 0, 1, 2

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.3, random_state=42, stratify=y)
scaler = StandardScaler().fit(X_train)
X_train, X_test = scaler.transform(X_train), scaler.transform(X_test)
```

## 2. Softmax output and the right loss

```python
from tensorflow import keras
from tensorflow.keras import layers

def build_classifier(hidden=(16, 8), activation="relu", lr=1e-3, dropout=0.0):
    model = keras.Sequential([keras.Input(shape=(4,))])
    for units in hidden:
        model.add(layers.Dense(units, activation=activation))
        if dropout:
            model.add(layers.Dropout(dropout))
    model.add(layers.Dense(3, activation="softmax"))     # one probability per class
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=lr),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model
```

Which cross-entropy to use depends on the label format:

| Labels | Loss |
|---|---|
| integers `0, 1, 2` | `"sparse_categorical_crossentropy"` |
| one-hot rows `[0, 1, 0]` (`keras.utils.to_categorical`) | `"categorical_crossentropy"` |
| binary 0/1 with a single sigmoid unit | `"binary_crossentropy"` |

## 3. `EarlyStopping`

Rather than guessing the number of epochs, stop when validation loss stops improving and roll back to the best weights:

```python
early = keras.callbacks.EarlyStopping(
    monitor="val_loss", patience=20, restore_best_weights=True)

model = build_classifier()
history = model.fit(X_train, y_train, epochs=500, batch_size=16,
                    validation_split=0.2, callbacks=[early], verbose=0)
print("stopped after", len(history.history["loss"]), "epochs")
```

Other common callbacks: `ReduceLROnPlateau` (lower the learning rate on a plateau) and `ModelCheckpoint` (save the best model to disk).

## 4. Hyperparameters worth tuning

| Hyperparameter | Typical candidates |
|---|---|
| hidden layers / units | `(8,)`, `(16, 8)`, `(32, 16)` |
| activation | relu, tanh |
| learning rate | 1e-3, 1e-2 |
| batch size | 8, 16, 32 |
| dropout | 0.0, 0.2 |
| epochs | handled by `EarlyStopping` |

## 5. A small search with stratified CV

Keras models are not scikit-learn estimators, so a plain loop over `StratifiedKFold` keeps everything explicit:

```python
import itertools
from sklearn.model_selection import StratifiedKFold

grid = {
    "hidden": [(8,), (16, 8), (32, 16)],
    "activation": ["relu", "tanh"],
    "lr": [1e-3, 1e-2],
}
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
results = []

for hidden, activation, lr in itertools.product(*grid.values()):
    fold_acc = []
    for tr, va in skf.split(X_train, y_train):
        keras.utils.set_random_seed(42)
        m = build_classifier(hidden, activation, lr)
        m.fit(X_train[tr], y_train[tr], epochs=300, batch_size=16,
              validation_data=(X_train[va], y_train[va]),
              callbacks=[keras.callbacks.EarlyStopping(patience=20, restore_best_weights=True)],
              verbose=0)
        fold_acc.append(m.evaluate(X_train[va], y_train[va], verbose=0)[1])
    results.append((np.mean(fold_acc), np.std(fold_acc), hidden, activation, lr))

results.sort(key=lambda r: (-r[0], r[1]))
best = results[0]
print("best:", best)
```

The scaler was fitted on the full training split here for brevity; for a strictly leak-free search, fit it inside each fold. `keras-tuner` or wrapping the model with `scikeras.wrappers.KerasClassifier` (to use `GridSearchCV`) are the heavier-duty alternatives.

## 6. Final fit and error analysis with scikit-learn

```python
from sklearn.metrics import classification_report, confusion_matrix

_, _, hidden, activation, lr = best
final = build_classifier(hidden, activation, lr)
final.fit(X_train, y_train, epochs=300, batch_size=16, validation_split=0.2,
          callbacks=[keras.callbacks.EarlyStopping(patience=20, restore_best_weights=True)],
          verbose=0)

proba = final.predict(X_test)            # shape (45, 3)
y_pred = proba.argmax(axis=1)            # most probable class
print(confusion_matrix(y_test, y_pred))
print(classification_report(y_test, y_pred, target_names=iris.target_names))
```

For comparison, the classical models on this same 70/30 split scored between 88.89% and 93.33%, so a well-tuned network should land in that range; the versicolor/virginica overlap limits everyone.

## 7. Saving

```python
final.save("iris_dnn.keras")
reloaded = keras.models.load_model("iris_dnn.keras")
```

---

## Pitfalls

- **One-hot labels with the sparse loss** (or the reverse) gives a shape error or nonsense loss.
- **Softmax plus `from_logits=True`.** Use either a softmax layer or logits with `from_logits=True` in the loss, not both.
- **Tiny datasets are noisy.** Seed everything, average over folds, and expect run-to-run variation of a sample or two on iris.
- **Taking `predict` output as labels.** It returns probabilities; apply `argmax`.

## See also

- [DNN classification theory](/topics/machine-learning/neural-networks/05-dnn-classification)
- [Confusion matrix and metrics](/topics/machine-learning/classification/03-confusion-matrix-and-metrics)
- [scikit-learn model selection](/languages/python/scikit-learn/04-model-selection)
