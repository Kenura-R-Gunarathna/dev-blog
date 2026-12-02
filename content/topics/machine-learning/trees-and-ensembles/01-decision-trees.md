---
title: "Decision trees"
date: 2026-12-02
description: "How a decision tree partitions feature space, decision and leaf nodes, tree depth, why fully grown trees overfit, and pre- and post-pruning."
tags: [machine-learning, decision-trees, classification]
lang: python
topic: machine-learning
---

# Decision trees

A decision tree classifies a sample by walking from the root to a leaf, answering one question of the form "is feature $x_j \le \theta$?" at each step. The result is a set of axis-aligned boxes in feature space, each labelled with a class.

---

## Anatomy

- **Root node** — the first split, applied to every sample.
- **Decision (internal) nodes** — test a condition $x_j \le \theta$ and route samples left (true) or right (false).
- **Leaf (terminal) nodes** — no further split; output the majority class (or class proportions) of the training samples that reached them.
- **Depth** — the number of edges on the longest root-to-leaf path:

$$
\text{depth} = \max_{\ell \in \text{leaves} }\ \text{length}(\text{path}(\text{root}, \ell))
$$

A binary tree in which every decision node has two children always has exactly one more leaf than decision nodes.

---

## How it is grown

Greedy, top-down recursion (CART):

1. At the current node, try every feature and every candidate threshold.
2. Choose the split that most reduces **impurity** (see [Impurity and choosing splits](./02-impurity-and-splitting)).
3. Recurse on the two children.
4. Stop when a node is pure or a stopping rule fires.

Trees need **no feature scaling**, handle mixed feature types and interactions naturally, and are easy to explain.

---

## Overfitting and pruning

Grown until every leaf is pure, a tree memorises the training data — leaves containing a single sample are a red flag. Small changes in the data can then produce a completely different tree (high variance).

| Technique | scikit-learn parameter | Idea |
|---|---|---|
| Pre-pruning | `max_depth`, `min_samples_split`, `min_samples_leaf`, `max_leaf_nodes` | Stop growing early |
| Post-pruning (cost-complexity) | `ccp_alpha` | Grow fully, then cut branches whose impurity gain does not justify their size: minimise $R(T) + \alpha\lvert T\rvert$ |
| Ensembling | random forests, boosting | Average away variance |

---

## Worked example

```python
import matplotlib.pyplot as plt
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier, plot_tree, export_text
from sklearn.metrics import classification_report

iris = load_iris()
X_train, X_test, y_train, y_test = train_test_split(
    iris.data, iris.target, test_size=0.3, random_state=42, stratify=iris.target)

tree = DecisionTreeClassifier(random_state=42).fit(X_train, y_train)
print("depth:", tree.get_depth(), " leaves:", tree.get_n_leaves())

t = tree.tree_
is_leaf = t.children_left == t.children_right      # both -1 for leaves
print("nodes:", t.node_count, " decision:", (~is_leaf).sum(), " leaf:", is_leaf.sum())

print(export_text(tree, feature_names=iris.feature_names))
plot_tree(tree, feature_names=iris.feature_names, class_names=iris.target_names,
          filled=True, rounded=True)
plt.show()

print(classification_report(y_test, tree.predict(X_test), target_names=iris.target_names))

# pruning path
path = tree.cost_complexity_pruning_path(X_train, y_train)
print(path.ccp_alphas.round(4))
```

---

## In the coursework

![Decision tree fitted to Iris](/ml/iris-decision-tree.png)

The unconstrained Gini tree on 105 training flowers had **15 nodes: 7 decision nodes and 8 leaves**, and **depth 5**.

- **Root**: `petal length <= 2.45` sends all 35 setosa to a pure leaf (Gini 0.667 → 0).
- **Next**: `petal width <= 1.55` splits versicolor from virginica (Gini 0.5), followed by finer thresholds on petal length (4.95, 4.85) and sepal width (2.85, 3.0).
- The longest path, root → node 2 → node 6 → node 10 → node 11 → leaves 12/13, has 5 edges.
- Several leaves hold **a single sample** — the deepest branches are memorising a handful of borderline flowers, the classic sign of an overfit tree.

Test results (45 flowers): **93.33 %** accuracy. Setosa perfect; 3 versicolor predicted as virginica (versicolor recall 0.80, virginica precision 0.83), because the two species overlap around petal lengths of 4.85–4.95 cm. Despite its single-sample leaves, this tree matched the best ensemble on this small test set.

---

## Pitfalls

- **Instability** — re-split the data and the tree can change shape completely.
- **Axis-aligned boundaries** need many steps to approximate a diagonal boundary.
- **Default parameters grow to purity** — always consider `max_depth`, `min_samples_leaf` or `ccp_alpha`.
- **Impurity-based feature importances** (`feature_importances_`) favour high-cardinality features; check with permutation importance.

---

## See also

- [Impurity and choosing splits](./02-impurity-and-splitting)
- [Bagging and random forests](./03-bagging-and-random-forest)
- [Bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff)
- [scikit-learn trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles)
