---
title: "scikit-learn: Metrics for Regression and Classification"
date: 2026-12-02
description: "mean_squared_error, root_mean_squared_error, mean_absolute_error and r2_score for regression, and accuracy_score, confusion_matrix, ConfusionMatrixDisplay and classification_report for classification."
tags: [python, scikit-learn, metrics, confusion-matrix, evaluation]
lang: python
topic: scikit-learn
---

# Metrics

`sklearn.metrics` functions all take `(y_true, y_pred)` **in that order**.

---

## 1. Regression metrics

```python
from sklearn.metrics import (
    mean_squared_error, root_mean_squared_error, mean_absolute_error, r2_score)

mse = mean_squared_error(y_test, y_pred)
rmse = root_mean_squared_error(y_test, y_pred)   # scikit-learn 1.4+
mae = mean_absolute_error(y_test, y_pred)
r2 = r2_score(y_test, y_pred)
```

| Function | Formula | Units |
|---|---|---|
| `mean_squared_error` | $\frac{1}{n}\sum (y_i - \hat{y}_i)^2$ | target squared |
| `root_mean_squared_error` | $\sqrt{\text{MSE} }$ | target |
| `mean_absolute_error` | $\frac{1}{n}\sum \lvert y_i - \hat{y}_i\rvert$ | target |
| `r2_score` | $1 - \frac{SS_{res} }{SS_{tot} }$ | unitless, can be negative |

On older versions, `np.sqrt(mean_squared_error(...))` replaces `root_mean_squared_error` (the `squared=False` argument was removed).

### Training vs test error

```python
mse_train = mean_squared_error(y_train, model.predict(X_train))
mse_test = mean_squared_error(y_test, model.predict(X_test))
```

Boston OLS gave about 22.09 train and 20.72 test: no gap, so no overfitting, but the level itself suggests mild underfitting.

## 2. Classification: accuracy and the confusion matrix

```python
from sklearn.metrics import accuracy_score, confusion_matrix

print(accuracy_score(y_test, y_pred))
cm = confusion_matrix(y_test, y_pred)   # rows = true class, columns = predicted
print(cm)
```

```text
[[15  0  0]
 [ 0 15  0]
 [ 0  3 12]]
```

(Tuned linear SVM on iris: three virginica predicted as versicolor.) For binary problems, `tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()` unpacks the four counts.

### Plotting it

```python
import matplotlib.pyplot as plt
from sklearn.metrics import ConfusionMatrixDisplay

fig, ax = plt.subplots(figsize=(6, 5))
ConfusionMatrixDisplay(cm, display_labels=iris.target_names).plot(cmap="Blues", ax=ax)
plt.tight_layout()

# or directly from a fitted model
ConfusionMatrixDisplay.from_estimator(best_model, X_test, y_test, cmap="Greens")
```

`normalize="true"` shows per-class recall instead of counts.

## 3. `classification_report`

```python
from sklearn.metrics import classification_report

print(classification_report(y_test, y_pred, target_names=iris.target_names, digits=3))
```

```text
              precision    recall  f1-score   support

      setosa       1.00      1.00      1.00        15
  versicolor       0.83      1.00      0.91        15
   virginica       1.00      0.80      0.89        15

    accuracy                           0.93        45
   macro avg       0.94      0.93      0.93        45
weighted avg       0.94      0.93      0.93        45
```

- **macro avg** averages classes equally; **weighted avg** weights by support.
- `output_dict=True` returns a nested dict you can load into a DataFrame with `pd.DataFrame(report).T`.

## 4. Individual scores and averaging

```python
from sklearn.metrics import precision_score, recall_score, f1_score

f1_score(y_test, y_pred, average="macro")   # "micro", "weighted", None (per class)
```

For a binary hand-check, the coursework verified a given matrix with TP=80, FP=8, FN=6, TN=75:

```python
TP, FP, FN, TN = 80, 8, 6, 75
print(f"accuracy  {(TP + TN) / (TP + TN + FP + FN):.4f}")
print(f"precision {TP / (TP + FP):.4f}")
print(f"recall    {TP / (TP + FN):.4f}")
```

```text
accuracy  0.9172
precision 0.9091
recall    0.9302
```

## 5. Scorer strings for CV and grid search

| String | Notes |
|---|---|
| `"accuracy"`, `"f1_macro"`, `"roc_auc_ovr"` | classification |
| `"r2"` | regression |
| `"neg_mean_squared_error"`, `"neg_root_mean_squared_error"`, `"neg_mean_absolute_error"` | negated so that larger is better |

`sklearn.metrics.get_scorer_names()` lists them all; `make_scorer` wraps a custom function.

---

## Pitfalls

- **Swapped arguments.** `confusion_matrix(y_pred, y_test)` transposes the matrix and swaps precision with recall.
- **Accuracy on imbalanced data.** Always look at per-class recall too.
- **Tiny test sets.** One iris flower is 2.2% of a 45-sample test set, so differences of one or two errors are noise.
- **Negative R².** It means the model is worse than predicting the mean, as happened with unscaled SVR and with the badly configured DNN.

## See also

- [Regression metrics theory](/topics/machine-learning/regression/02-regression-metrics)
- [Confusion matrix and classification metrics](/topics/machine-learning/classification/03-confusion-matrix-and-metrics)
- [Model selection](/languages/python/scikit-learn/04-model-selection)
