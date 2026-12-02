---
title: "scikit-learn: Decision Trees and Ensembles"
date: 2026-12-02
description: "DecisionTreeClassifier with plot_tree and the low-level tree_ structure, plus AdaBoostClassifier, GradientBoostingClassifier and RandomForestClassifier with their tuning grids on iris."
tags: [python, scikit-learn, decision-tree, random-forest, adaboost, gradient-boosting]
lang: python
topic: scikit-learn
---

# Decision Trees and Ensembles

Trees live in `sklearn.tree`; ensembles in `sklearn.ensemble`. None of them need feature scaling.

---

## 1. `DecisionTreeClassifier`

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

iris = load_iris()
X, y = iris.data, iris.target
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.3, random_state=42, stratify=y)

dt_model = DecisionTreeClassifier(random_state=42)   # criterion="gini" by default
dt_model.fit(X_train, y_train)
print("depth:", dt_model.get_depth(), "leaves:", dt_model.get_n_leaves())
print("test accuracy:", round(dt_model.score(X_test, y_test), 4))
```

```text
depth: 5 leaves: 8
test accuracy: 0.9333
```

Main hyperparameters: `criterion` (`"gini"`, `"entropy"`, `"log_loss"`), `max_depth`, `min_samples_split`, `min_samples_leaf`, `max_features`, and `ccp_alpha` for cost-complexity pruning.

### Drawing the tree

```python
import matplotlib.pyplot as plt
from sklearn.tree import plot_tree, export_text

fig, ax = plt.subplots(figsize=(14, 9))
plot_tree(dt_model, feature_names=iris.feature_names, class_names=iris.target_names,
          filled=True, rounded=True, ax=ax)
plt.tight_layout()

print(export_text(dt_model, feature_names=iris.feature_names))   # text version
```

### The low-level `tree_` arrays

Every fitted tree exposes parallel arrays indexed by node id. A node is a leaf when it has no children, which scikit-learn encodes as `children_left == children_right == -1`:

```python
tree = dt_model.tree_
is_leaf = tree.children_left == tree.children_right
print("total:", tree.node_count, "decision:", tree.node_count - is_leaf.sum(), "leaf:", is_leaf.sum())
print(tree.feature[0], tree.threshold[0], tree.impurity[0], tree.n_node_samples[0])
```

```text
total: 15 decision: 7 leaf: 8
```

The root split was `petal length (cm) <= 2.45` with Gini 0.667 on 105 samples. `feature`, `threshold`, `impurity`, `n_node_samples` and `value` let you rebuild any table of the tree.

`dt_model.feature_importances_` gives the total impurity decrease contributed by each feature.

## 2. `AdaBoostClassifier` with decision stumps

```python
from sklearn.ensemble import AdaBoostClassifier
from sklearn.model_selection import GridSearchCV

stump = DecisionTreeClassifier(max_depth=1, random_state=42)
ada = AdaBoostClassifier(estimator=stump, random_state=42)   # 'estimator', formerly 'base_estimator'

grid = GridSearchCV(ada, {"n_estimators": [10, 50, 100, 200],
                          "learning_rate": [0.01, 0.05, 0.1, 0.5, 1.0]},
                    cv=5, scoring="accuracy", n_jobs=-1)
grid.fit(X_train, y_train)
print(grid.best_params_, f"{grid.best_score_ * 100:.2f}%")
```

```text
{'learning_rate': 0.5, 'n_estimators': 10} 96.19%
```

Test accuracy was 88.89%. After fitting, `estimator_weights_` and `estimator_errors_` show each stump's vote and weighted error.

## 3. `GradientBoostingClassifier`

```python
from sklearn.ensemble import GradientBoostingClassifier

gb_grid = GridSearchCV(
    GradientBoostingClassifier(random_state=42),
    {"n_estimators": [10, 50, 100],
     "learning_rate": [0.01, 0.05, 0.1, 0.2],
     "max_depth": [2, 3, 4]},
    cv=5, scoring="accuracy", n_jobs=-1)
gb_grid.fit(X_train, y_train)
print(gb_grid.best_params_)
```

```text
{'learning_rate': 0.01, 'max_depth': 2, 'n_estimators': 10}
```

Test accuracy 93.33%. Other useful knobs: `subsample` (stochastic boosting), `n_iter_no_change` with `validation_fraction` (early stopping). For larger tabular data, `HistGradientBoostingClassifier` is much faster and handles missing values natively.

## 4. `RandomForestClassifier`

```python
from sklearn.ensemble import RandomForestClassifier

rf_grid = GridSearchCV(
    RandomForestClassifier(random_state=42),
    {"n_estimators": [10, 50, 100, 200],
     "max_depth": [3, 4, 5, None],
     "max_features": ["sqrt", "log2", None]},
    cv=5, scoring="accuracy", n_jobs=-1)
rf_grid.fit(X_train, y_train)
print(rf_grid.best_params_)
```

```text
{'max_depth': 3, 'max_features': 'sqrt', 'n_estimators': 10}
```

Test accuracy 91.11%. Set `oob_score=True` to get a free out-of-bag validation score, and use `n_jobs=-1` to grow trees in parallel.

## 5. Comparing the four on the same split

```python
from sklearn.metrics import accuracy_score

models = {
    "Decision tree": dt_model,
    "AdaBoost": grid.best_estimator_,
    "Gradient boosting": gb_grid.best_estimator_,
    "Random forest": rf_grid.best_estimator_,
}
for name, m in models.items():
    print(f"{name:<18} {accuracy_score(y_test, m.predict(X_test)) * 100:.2f}%")
```

```text
Decision tree      93.33%
AdaBoost           88.89%
Gradient boosting  93.33%
Random forest      91.11%
```

All three ensembles tied at 96.19% CV accuracy, yet differed on the 45-sample test set. That spread (1 to 2 flowers) is mostly test-set noise.

---

## Pitfalls

- **Unconstrained trees memorize.** The default tree grows until leaves are pure; limit `max_depth` or prune with `ccp_alpha` on noisy data.
- **Impurity importances are biased** toward high-cardinality features; `sklearn.inspection.permutation_importance` is more reliable.
- **Ties in grid search.** When many settings share the best CV score, scikit-learn picks the first in grid order, often the smallest `n_estimators`.
- **`base_estimator` is gone.** Use `estimator=` in current releases.

## See also

- [Decision tree theory](/topics/machine-learning/trees-and-ensembles/01-decision-trees)
- [Bagging and random forest](/topics/machine-learning/trees-and-ensembles/03-bagging-and-random-forest)
- [AdaBoost](/topics/machine-learning/trees-and-ensembles/04-adaboost) and [gradient boosting](/topics/machine-learning/trees-and-ensembles/05-gradient-boosting)
- [Metrics](/languages/python/scikit-learn/08-metrics)
