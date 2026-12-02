---
title: "Trees & Ensembles"
date: 2026-12-02
description: "Decision trees, impurity-based splitting, and the two ensemble families - bagging with random forests and boosting with AdaBoost and gradient boosting - compared on Iris."
tags: [machine-learning, decision-trees, ensembles, random-forest, boosting]
lang: python
topic: machine-learning
---

# Trees & Ensembles

A decision tree asks a sequence of yes/no questions about the features. One tree is easy to read but unstable; **ensembles** combine many trees to cut variance (bagging) or bias (boosting).

```mermaid
flowchart TD
    T["Decision tree"] --> I["Impurity - Gini, entropy"]
    T --> E["Ensembles"]
    E --> BA["Bagging - parallel, reduces variance"]
    E --> BO["Boosting - sequential, reduces bias"]
    BA --> RF["Random forest"]
    BO --> AB["AdaBoost - reweights samples"]
    BO --> GB["Gradient boosting - fits residuals"]
```

| # | Page | Key idea |
|---|---|---|
| 1 | [Decision trees](./01-decision-trees) | Nodes, leaves, depth, overfitting and pruning |
| 2 | [Impurity and choosing splits](./02-impurity-and-splitting) | Gini, entropy, information gain |
| 3 | [Bagging and random forests](./03-bagging-and-random-forest) | Bootstrap samples + random feature subsets |
| 4 | [AdaBoost](./04-adaboost) | Re-weighting hard samples, weighted vote of stumps |
| 5 | [Gradient boosting](./05-gradient-boosting) | Functional gradient descent on the loss |

## Results on Iris (stratified 70/30 split, 45 test flowers)

| Model | Tuned parameters | CV accuracy | Test accuracy | Macro F1 |
|---|---|---|---|---|
| Decision tree | defaults (depth 5) | — | **93.33 %** | 0.9327 |
| AdaBoost | 10 stumps, lr 0.5 | 96.19 % | 88.89 % | 0.8878 |
| Gradient boosting | 10 trees, depth 2, lr 0.01 | 96.19 % | **93.33 %** | **0.9332** |
| Random forest | 10 trees, depth 3, `sqrt` | 96.19 % | 91.11 % | 0.9107 |

![Test accuracy of tree-based models](/ml/tree-ensemble-comparison.png)

All three ensembles tied at 96.19 % in cross-validation yet differed by up to 4.4 points on the test set — with 45 test samples each error is worth 2.2 points, so the ranking is fragile. On such a small, low-variance dataset a single tree is already competitive.
