---
title: "Bagging and random forests"
date: 2026-12-02
description: "Bootstrap aggregating, the 63.2 percent bootstrap fact and out-of-bag samples, random feature subspaces, the variance formula for averaged trees, and the tuned Iris forest."
tags: [machine-learning, ensembles, random-forest, bagging]
lang: python
topic: machine-learning
---

# Bagging and random forests

A single deep tree has low bias but high variance. **Bagging** trains many trees on resampled data and averages them; a **random forest** additionally decorrelates the trees by restricting which features each split may use.

---

## Ensemble learning in one table

| | Bagging (random forest) | Boosting (AdaBoost, gradient boosting) |
|---|---|---|
| Training | Parallel, independent | Sequential, each learner depends on the previous ones |
| Base learner | Deep, low-bias trees | Weak learners (stumps, shallow trees) |
| Main effect | Reduces **variance** | Reduces **bias** |
| Combination | Majority vote / average | Weighted sum |
| Sensitive to noise? | Robust | More sensitive |

---

## Bootstrap aggregating

Draw $B$ **bootstrap samples** $D_1, \dots, D_B$, each of size $N$, sampled **with replacement** from the training set, and train one tree on each.

The probability that a given sample appears at least once in a bootstrap sample is

$$
1 - \left(1 - \frac{1}{N}\right)^N \xrightarrow{N \to \infty} 1 - \frac{1}{e} \approx 63.2\%
$$

The remaining ≈ 36.8 % are that tree's **out-of-bag (OOB)** samples — a free validation set (`oob_score=True`).

## Random subspaces

At **every split**, a random forest considers only $m$ randomly chosen features out of $p$; for classification the default is $m = \lfloor\sqrt{p}\rfloor$ (for Iris, $\sqrt{4} = 2$). This stops one dominant feature (petal length) from being the root of every tree, making the trees less correlated.

## Why averaging works

For $B$ trees with individual variance $\sigma^2$ and pairwise correlation $\rho$, the variance of their average is

$$
\text{Var}(\bar{T}) = \rho\,\sigma^2 + \frac{1 - \rho}{B}\,\sigma^2
$$

Adding trees shrinks the second term; random feature selection shrinks $\rho$, attacking the first term. Bias stays about the same as one tree.

Prediction is a **majority vote** (or average of class probabilities):

$$
\hat{y} = \text{mode}\lbrace h_1(\mathbf{x}), \dots, h_B(\mathbf{x}) \rbrace
$$

---

## Worked example

```python
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GridSearchCV

rf_grid = {
    "n_estimators": [10, 50, 100, 200],
    "max_depth": [3, 4, 5, None],
    "max_features": ["sqrt", "log2", None],
}
search = GridSearchCV(RandomForestClassifier(random_state=42), rf_grid,
                      cv=5, scoring="accuracy", n_jobs=-1)
search.fit(X_train, y_train)          # Iris 70/30 stratified split
print(search.best_params_, round(search.best_score_, 4))

rf = RandomForestClassifier(n_estimators=200, oob_score=True, random_state=42).fit(X_train, y_train)
print("OOB accuracy:", round(rf.oob_score_, 3))
for name, imp in zip(iris.feature_names, rf.feature_importances_):
    print(f"{name:<18} {imp:.3f}")
```

---

## In the coursework

- Grid: `n_estimators` {10, 50, 100, 200} × `max_depth` {3, 4, 5, None} × `max_features` {sqrt, log2, None}, 5-fold CV.
- Best: **10 trees, `max_depth = 3`, `max_features = "sqrt"`** — 96.19 % CV accuracy.
- Test: **91.11 %** (41/45), macro F1 0.911. Versicolor recall 0.93, virginica recall 0.80.
- Why no win over a single tree? Random forests are **variance reducers**. Iris has only 4 features and low intrinsic variance, so there was little variance to remove, and the depth-3 limit kept each tree fairly simple.

---

## Pitfalls

- **More trees never hurt accuracy** but cost time; tune depth and `max_features`, not just `n_estimators`.
- **Impurity-based importances are biased** towards continuous/high-cardinality features — use `permutation_importance`.
- **Large memory footprint** for deep forests.
- **Extrapolation** — forests cannot predict beyond the range of training targets.

---

## See also

- [Decision trees](./01-decision-trees)
- [AdaBoost](./04-adaboost)
- [Gradient boosting](./05-gradient-boosting)
- [Bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff)
- [scikit-learn trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles)
