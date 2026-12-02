---
title: "Train, validation and test sets"
date: 2026-12-02
description: "Why data is split into training, validation and test subsets, why the split must be random (and sometimes stratified), and how train_test_split works."
tags: [machine-learning, foundations, data-splitting, scikit-learn]
lang: python
topic: machine-learning
---

# Train, validation and test sets

A model that is graded on the same data it learned from will always look better than it really is. Splitting the data into separate, non-overlapping subsets is the simplest defence.

---

## Intuition

Think of a student preparing for an exam:

- **Training set** — the textbook exercises. The student (model) studies these and adjusts until they get them right.
- **Validation set** — mock exams. Used to decide *how* to study (which hyperparameters, which model), but never studied directly.
- **Test set** — the real exam, opened exactly once at the end. It gives the most honest estimate of performance on unseen data.

```mermaid
flowchart LR
    D["Full dataset"] --> TR["Training set<br/>fit parameters"]
    D --> VA["Validation set<br/>choose hyperparameters"]
    D --> TE["Test set<br/>final, one-time evaluation"]
```

| Subset | Used to… | Updates weights? | Typical share |
|---|---|---|---|
| Training | fit parameters (e.g. OLS coefficients, network weights) | Yes | 60–80 % |
| Validation | compare models and tune hyperparameters | No | 10–20 % (or replaced by cross-validation) |
| Test | estimate generalization once at the end | No | 10–30 % |

In practice the validation set is often replaced by [k-fold cross-validation](./04-cross-validation-and-tuning) on the training portion, which is what most of the course experiments do.

---

## Why split randomly?

Raw files are frequently **ordered**: by date, by class, by region. Iris, for example, is stored as 50 setosa, then 50 versicolor, then 50 virginica. Taking the first 80 % as training would leave *only virginica* in the test set. Random shuffling makes both subsets samples from the **same distribution**, so the test score reflects the population rather than an artefact of row order.

**Stratification** goes one step further for classification: it preserves the class proportions in both subsets. A stratified 70/30 split of Iris gives exactly 35 + 35 + 35 training and 15 + 15 + 15 test flowers.

---

## The `train_test_split` function

```python
train_test_split(*arrays, test_size=None, train_size=None,
                 random_state=None, shuffle=True, stratify=None)
```

| Argument | Meaning |
|---|---|
| `*arrays` | One or more arrays with the same first dimension (usually `X` and `y`). |
| `test_size` | Float in $(0, 1)$ = fraction for the test set; int = exact number of test samples. Defaults to 0.25 if neither size is given. |
| `train_size` | The complement; normally left unset. |
| `random_state` | Seed for the shuffle, so the split is reproducible. |
| `shuffle` | Shuffle before splitting (default `True`). Must be `True` to stratify. |
| `stratify` | Class labels to preserve proportions, usually `stratify=y`. |

It returns the arrays in the order `X_train, X_test, y_train, y_test`.

---

## Worked example

```python
import numpy as np
from sklearn.model_selection import train_test_split

X, y = np.arange(10).reshape((5, 2)), range(5)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.33, random_state=42
)
print(X_train.shape, X_test.shape)   # (3, 2) (2, 2)
```

A stratified split of Iris:

```python
from sklearn.datasets import load_iris
import numpy as np

X, y = load_iris(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(
    X, y, test_size=0.3, random_state=42, stratify=y
)
print(np.bincount(y_tr), np.bincount(y_te))
```

```text
[35 35 35] [15 15 15]
```

---

## In the coursework

- **Boston Housing**, `test_size=0.33`, `random_state=42` → 339 training rows and 167 test rows for the first linear regression model.
- **Regularized regression** reused the Boston data with an 80/20 split and fitted the `StandardScaler` on the training rows only.
- **Iris** classification experiments always used `stratify=y` (80/20 for logistic regression, 70/30 for SVMs and trees).
- A dedicated experiment varied `test_size` from 0.1 to 0.9 to see how the split ratio itself changes the error — see [Effect of test size](/topics/machine-learning/regression/03-test-size-experiment).

---

## Pitfalls

- **Data leakage through preprocessing.** Fitting a scaler, imputer or encoder on the *whole* dataset lets test-set statistics leak into training. Fit on `X_train`, then `transform` both — or put the step in a [`Pipeline`](/languages/python/scikit-learn/03-pipelines-and-column-transformer).
- **Re-using the test set for tuning.** Once you pick hyperparameters by looking at test scores, the test set has become a validation set and its score is optimistic.
- **Tiny test sets.** With 30 Iris test flowers, one mistake moves accuracy by 3.3 percentage points. Prefer cross-validated estimates for small datasets.
- **Forgetting `random_state`.** Results change on every run, which makes comparisons between models meaningless.

---

## See also

- [Cross-validation and hyperparameter tuning](./04-cross-validation-and-tuning)
- [Effect of test size on error](/topics/machine-learning/regression/03-test-size-experiment)
- [scikit-learn model selection](/languages/python/scikit-learn/04-model-selection)
