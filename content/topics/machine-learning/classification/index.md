---
title: "Classification"
date: 2026-12-02
description: "Logistic regression, the sigmoid and cross-entropy, confusion-matrix metrics, one-vs-rest and one-vs-one multiclass strategies, and tuning on Iris."
tags: [machine-learning, classification, logistic-regression, metrics]
lang: python
topic: machine-learning
---

# Classification

Classification predicts a **category**. Logistic regression is the reference model: a linear score squashed into a probability, trained with cross-entropy and judged with a confusion matrix.

```mermaid
flowchart LR
    A["Linear score z"] --> B["Sigmoid gives probability"]
    B --> C["Threshold gives class"]
    B --> D["Cross-entropy loss trains w and b"]
    C --> E["Confusion matrix"]
    E --> F["Accuracy, precision, recall, F1"]
    C --> G["Many classes - OvR, OvO, softmax"]
```

| # | Page | Key idea |
|---|---|---|
| 1 | [Logistic regression and the sigmoid](./01-logistic-regression) | From linear score to probability and decision boundary |
| 2 | [Cross-entropy loss](./02-cross-entropy-loss) | Why confident mistakes are punished hardest |
| 3 | [Confusion matrix and metrics](./03-confusion-matrix-and-metrics) | TP/TN/FP/FN, accuracy, precision, recall, F1, ROC-AUC |
| 4 | [Multiclass strategies](./04-multiclass-strategies) | One-vs-rest, one-vs-one and softmax |
| 5 | [Tuning logistic regression on Iris](./05-tuning-logistic-regression) | Penalty, $C$, solver and scaler search |

Other classifiers: [support vector machines](/topics/machine-learning/kernel-methods/), [trees and ensembles](/topics/machine-learning/trees-and-ensembles/) and [DNN classification](/topics/machine-learning/neural-networks/05-dnn-classification).
