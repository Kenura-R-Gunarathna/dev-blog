---
title: "Impurity and choosing splits"
date: 2026-12-02
description: "Gini impurity, entropy and information gain, how a tree evaluates candidate thresholds, and a worked calculation on the Iris root split."
tags: [machine-learning, decision-trees, gini, entropy, information-gain]
lang: python
topic: machine-learning
---

# Impurity and choosing splits

A good split produces children that are each dominated by one class. **Impurity** measures how mixed a node is; the tree picks the split that reduces it most.

---

## Impurity measures

For a node whose samples have class proportions $p_1, \dots, p_K$:

$$
\text{Gini} = 1 - \sum_{k=1}^{K} p_k^2
\qquad
\text{Entropy} = -\sum_{k=1}^{K} p_k \log_2 p_k
$$

| Node | Gini | Entropy |
|---|---|---|
| Pure (one class) | 0 | 0 |
| 50/50 of two classes | 0.5 | 1 bit |
| Uniform over 3 classes | 0.667 | 1.585 bits |

Gini is the probability that two randomly drawn samples from the node have different labels; entropy is the average information (bits) needed to identify a sample's class. They almost always choose the same split; Gini is slightly cheaper (no logarithm) and is scikit-learn's default.

## Information gain

For a parent node $P$ split into left $L$ and right $R$ with $n_L$ and $n_R$ samples:

$$
\Delta I = I(P) - \frac{n_L}{n} I(L) - \frac{n_R}{n} I(R)
$$

With entropy this is called **information gain**. The tree evaluates every feature and every threshold (midpoints between sorted unique values) and keeps the split with the largest $\Delta I$.

For **regression trees** the impurity is the variance (MSE) of the targets in the node, and leaves predict the mean.

---

## Worked example: the Iris root split

The 105 training flowers are 35/35/35, so the root impurity is

$$
\text{Gini}(P) = 1 - 3\left(\tfrac{1}{3}\right)^2 = 0.667
$$

Split on `petal length <= 2.45`: the left child has 35 setosa (Gini 0); the right child has 35 versicolor + 35 virginica (Gini $1 - 2(0.5)^2 = 0.5$):

$$
\Delta\text{Gini} = 0.667 - \tfrac{35}{105}(0) - \tfrac{70}{105}(0.5) = 0.333
$$

```python
import numpy as np
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split

def gini(labels):
    _, counts = np.unique(labels, return_counts=True)
    p = counts / counts.sum()
    return 1 - np.sum(p ** 2)

def entropy(labels):
    _, counts = np.unique(labels, return_counts=True)
    p = counts / counts.sum()
    return -np.sum(p * np.log2(p))

def best_split(x, y, impurity=gini):
    parent = impurity(y)
    values = np.unique(x)
    best = (None, -1.0)
    for thr in (values[:-1] + values[1:]) / 2:
        left, right = y[x <= thr], y[x > thr]
        gain = parent - len(left) / len(y) * impurity(left) - len(right) / len(y) * impurity(right)
        if gain > best[1]:
            best = (thr, gain)
    return best

iris = load_iris()
X_tr, _, y_tr, _ = train_test_split(iris.data, iris.target, test_size=0.3,
                                    random_state=42, stratify=iris.target)
for j, name in enumerate(iris.feature_names):
    thr, gain = best_split(X_tr[:, j], y_tr)
    print(f"{name:<18} threshold {thr:.2f}  Gini gain {gain:.3f}")
```

Petal length and petal width both achieve the maximal gain of 0.333 (they each isolate setosa perfectly); scikit-learn picked petal length.

---

## In the coursework

The fitted Iris tree reports the Gini value of every node: 0.667 at the root, 0.5 after setosa is removed, 0.057 and 0.105 in the nearly pure versicolor and virginica branches, and 0 at every leaf. The `criterion` parameter (`"gini"`, `"entropy"`, `"log_loss"`) was left at its Gini default.

---

## Pitfalls

- **Greedy ≠ optimal** — the best first split does not guarantee the best tree.
- **Information gain favours many-valued features** (each value can become its own pure branch); C4.5's gain ratio corrects for this.
- **Ties** between equally good features are broken by feature order and `random_state`.

---

## See also

- [Decision trees](./01-decision-trees)
- [Bagging and random forests](./03-bagging-and-random-forest)
- [scikit-learn trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles)
