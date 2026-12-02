---
title: "Confusion matrix and classification metrics"
date: 2026-12-02
description: "TP, TN, FP and FN, accuracy, precision, recall and F1 computed by hand, classification reports with macro and weighted averages, and a note on ROC-AUC."
tags: [machine-learning, classification, metrics, confusion-matrix]
lang: python
topic: machine-learning
---

# Confusion matrix and classification metrics

Accuracy alone hides *which* mistakes a classifier makes. The confusion matrix counts every combination of actual and predicted class, and precision, recall and F1 summarise it from different angles.

---

## Naming the four outcomes

Pick a **positive** class. Each prediction gets a two-word label:

- The **second word** (Positive / Negative) is what the model **predicted**.
- The **first word** (True / False) says whether that prediction was **correct**.

With **Car** as positive and **Van** as negative:

| Actual | Predicted | Outcome |
|---|---|---|
| Car | Van | **FN** — false negative (missed a car) |
| Car | Car | **TP** — true positive |
| Van | Car | **FP** — false positive (false alarm) |
| Van | Van | **TN** — true negative |

---

## The metrics

$$
\text{Accuracy} = \frac{TP + TN}{TP + TN + FP + FN}
\qquad
\text{Precision} = \frac{TP}{TP + FP}
\qquad
\text{Recall} = \frac{TP}{TP + FN}
$$

$$
F_1 = 2\cdot\frac{\text{Precision}\cdot\text{Recall} }{\text{Precision} + \text{Recall} } = \frac{2\,TP}{2\,TP + FP + FN}
$$

| Metric | Question it answers | Prioritise when… |
|---|---|---|
| Accuracy | What fraction is right overall? | Classes are balanced and errors cost the same |
| Precision | When it says positive, how often is it right? | False alarms are expensive (spam filter deleting real mail) |
| Recall (sensitivity) | Of the real positives, how many did it find? | Misses are expensive (disease screening) |
| F1 | Harmonic balance of the two | You need one number and both errors matter |

**Multiclass**: compute the metrics per class (one-vs-rest), then average. *Macro* average weights every class equally; *weighted* average weights by class support.

**ROC-AUC** (not used in the coursework, but the natural next step): sweep the decision threshold, plot recall (TPR) against FPR $= FP/(FP + TN)$, and measure the area under the curve — 0.5 is random, 1.0 is perfect ranking.

---

## Worked example: the assignment's matrix

```python
import numpy as np
TP, FP, FN, TN = 80, 8, 6, 75

accuracy = (TP + TN) / (TP + TN + FP + FN)
precision = TP / (TP + FP)
recall = TP / (TP + FN)
f1 = 2 * precision * recall / (precision + recall)
print(f"acc {accuracy:.4f}  prec {precision:.4f}  rec {recall:.4f}  f1 {f1:.4f}")
```

```text
acc 0.9172  prec 0.9091  rec 0.9302  f1 0.9195
```

By hand: accuracy $= 155/169$, precision $= 80/88 = 10/11$, recall $= 80/86 = 40/43$, $F_1 = 160/174 = 80/87$.

With scikit-learn on real predictions:

```python
from sklearn.metrics import confusion_matrix, classification_report, ConfusionMatrixDisplay

cm = confusion_matrix(y_test, y_pred)       # rows = actual, columns = predicted
print(cm)
print(classification_report(y_test, y_pred, target_names=target_names, digits=3))
ConfusionMatrixDisplay(cm, display_labels=target_names).plot(cmap="Blues")
```

---

## In the coursework

- **Hand-computed example** (169 samples): all four metrics above 90 %. Recall (93.0 %) beats precision (90.9 %) because there are fewer false negatives (6) than false positives (8) — the classifier rarely misses a positive but occasionally raises a false alarm.
- **Iris confusion matrices** told the same story for every model: *setosa* is always perfect, and every error is a versicolor ↔ virginica confusion. For example the linear SVM:

| Actual \ Predicted | setosa | versicolor | virginica |
|---|---|---|---|
| setosa | 15 | 0 | 0 |
| versicolor | 0 | 15 | 0 |
| virginica | 0 | 3 | 12 |

giving versicolor precision 0.83 / recall 1.00 and virginica precision 1.00 / recall 0.80.
- **Decision tree vs gradient boosting** had identical accuracy (93.3 %) but different error *placement*: the tree misclassified 3 versicolor, boosting split its 3 errors 1/2 between the classes, giving a slightly higher macro F1 (0.9332 vs 0.9327).

---

## Pitfalls

- **Accuracy on imbalanced data** — a 99 %-negative dataset gives 99 % accuracy to a model that always says "negative".
- **Matrix orientation** — scikit-learn puts *actual* on rows and *predicted* on columns; some textbooks (and the assignment figure) transpose it. Label your axes.
- **Choosing the positive class** changes precision and recall; state it.
- **Tiny test sets** — with 45 test flowers, each error is 2.2 percentage points.

---

## See also

- [Logistic regression and the sigmoid](./01-logistic-regression)
- [Multiclass strategies](./04-multiclass-strategies)
- [scikit-learn metrics](/languages/python/scikit-learn/08-metrics)
