---
title: "AdaBoost"
date: 2026-12-02
description: "Adaptive boosting step by step: sample weights, weighted error, learner weight alpha, exponential re-weighting, the weighted vote, SAMME for multiclass, and the Iris results."
tags: [machine-learning, ensembles, boosting, adaboost]
lang: python
topic: machine-learning
---

# AdaBoost

AdaBoost (adaptive boosting, Freund & Schapire) turns a committee of **weak learners** — models only slightly better than guessing, usually one-split *decision stumps* — into a strong classifier. Each new learner concentrates on the samples the previous ones got wrong.

---

## The algorithm (binary, $y_i \in \lbrace -1, +1 \rbrace$)

1. **Initialise weights** uniformly: $w_i^{(1)} = 1/N$.
2. For $t = 1, \dots, T$:
   1. Fit weak learner $h_t$ to the data **weighted** by $w^{(t)}$.
   2. Compute its **weighted error**

      $$
      \epsilon_t = \frac{\sum_{i: h_t(\mathbf{x}_i) \ne y_i} w_i^{(t)} }{\sum_i w_i^{(t)} }
      $$

   3. Give it a **voting weight**

      $$
      \alpha_t = \frac{1}{2}\ln\frac{1 - \epsilon_t}{\epsilon_t}
      $$

      ($\epsilon_t \to 0$ gives a huge vote; $\epsilon_t = 0.5$, a coin flip, gives $\alpha_t = 0$.)
   4. **Re-weight** the samples:

      $$
      w_i^{(t+1)} = \frac{w_i^{(t)}\exp(-\alpha_t\, y_i\, h_t(\mathbf{x}_i))}{Z_t}
      $$

      Misclassified samples ($y_i h_t = -1$) are multiplied by $e^{\alpha_t}$, correct ones by $e^{-\alpha_t}$; $Z_t$ renormalises the weights to sum to 1.
3. **Final classifier** — weighted vote:

$$
H(\mathbf{x}) = \text{sign}\Big(\sum_{t=1}^{T}\alpha_t h_t(\mathbf{x})\Big)
$$

AdaBoost can be shown to minimise the **exponential loss** $e^{-y f(\mathbf{x})}$ stage by stage. For multiclass problems scikit-learn uses **SAMME**, which adds $\ln(K - 1)$ to $\alpha_t$ so that a learner only needs to beat random guessing among $K$ classes.

The `learning_rate` $\nu$ shrinks each contribution ($\nu\alpha_t$), trading more estimators for smoother learning.

```mermaid
flowchart LR
    W1["Equal weights"] --> H1["Stump 1"]
    H1 --> U1["Up-weight its mistakes"]
    U1 --> H2["Stump 2"]
    H2 --> U2["Up-weight its mistakes"]
    U2 --> H3["Stump T"]
    H1 --> V["Weighted vote"]
    H2 --> V
    H3 --> V
```

---

## Worked example

```python
from sklearn.ensemble import AdaBoostClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.model_selection import GridSearchCV
from sklearn.metrics import confusion_matrix, classification_report

stump = DecisionTreeClassifier(max_depth=1, random_state=42)
ada = AdaBoostClassifier(estimator=stump, random_state=42)

grid = {"n_estimators": [10, 50, 100, 200],
        "learning_rate": [0.01, 0.05, 0.1, 0.5, 1.0]}
search = GridSearchCV(ada, grid, cv=5, scoring="accuracy", n_jobs=-1).fit(X_train, y_train)
best = search.best_estimator_
print(search.best_params_, round(search.best_score_, 4))

y_pred = best.predict(X_test)
print(confusion_matrix(y_test, y_pred))
print(classification_report(y_test, y_pred, target_names=iris.target_names))
print("learner weights:", best.estimator_weights_.round(2))
```

---

## In the coursework

- Best settings: **10 stumps, learning rate 0.5** (96.19 % CV accuracy).
- Test: **88.89 %** (40/45), the weakest of the four tree models.

| Actual \ Predicted | setosa | versicolor | virginica |
|---|---|---|---|
| setosa | 15 | 0 | 0 |
| versicolor | 0 | 14 | 1 |
| virginica | 0 | 4 | 11 |

Why it trailed a single tree (93.33 %):

1. **Stump expressiveness** — each stump makes one axis-aligned cut. Separating the overlapping versicolor/virginica region needs combinations of cuts, and 10 stumps were not enough capacity.
2. **Exponential loss** — borderline or ambiguous training flowers receive ever larger weights, so on a 105-sample training set the ensemble over-adjusts to a few fringe points.

---

## Pitfalls

- **Noise and outliers** get exponentially up-weighted; AdaBoost is less robust than bagging.
- **`learning_rate` and `n_estimators` interact** — tune them together.
- **Stumps can be too weak** for problems that need feature interactions; try `max_depth=2` or 3.
- In recent scikit-learn the base learner argument is `estimator` (formerly `base_estimator`) and only the SAMME algorithm remains.

---

## See also

- [Gradient boosting](./05-gradient-boosting)
- [Bagging and random forests](./03-bagging-and-random-forest)
- [Loss functions](/topics/machine-learning/foundations/05-loss-functions)
- [scikit-learn trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles)
