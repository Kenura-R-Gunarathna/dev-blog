---
title: "seaborn Heatmaps & Pair Plots"
date: 2026-12-02
description: "Correlation and grid-search heatmaps with sns.heatmap, masking the redundant triangle, and pair plots coloured by class with sns.pairplot and pandas scatter_matrix."
tags: [python, seaborn, heatmap, pairplot, advanced]
lang: python
topic: seaborn
---

# seaborn Heatmaps & Pair Plots

Two seaborn functions do most of the multivariate EDA work: `heatmap` to read a whole matrix of numbers at once, and `pairplot` to see every pairwise relationship and per-class distribution.

---

## Correlation heatmap

```python
import seaborn as sns
import matplotlib.pyplot as plt

corr = df_m.corr()                     # Auto MPG, 8 numeric columns

plt.figure(figsize=(10, 8))
sns.heatmap(corr, annot=True, cmap="coolwarm", fmt=".2f", linewidths=0.5)
plt.title("Correlation matrix heatmap")
plt.show()
```

![Auto MPG correlation heatmap](/ml/auto-mpg-corr-heatmap.png)

Read it in blocks: `cylinders`, `displacement`, `horsepower` and `weight` correlate strongly with each other (all above 0.83) and negatively with `mpg` (about −0.77 to −0.83). That block is the multicollinearity that made OLS give `displacement` a counter-intuitive positive coefficient.

### Cleaner: mask the upper triangle and centre the colours

```python
import numpy as np

mask = np.triu(np.ones_like(corr, dtype=bool))      # hide the mirror image and diagonal
fig, ax = plt.subplots(figsize=(9, 7))
sns.heatmap(corr, mask=mask, annot=True, fmt=".2f", cmap="RdBu_r",
            vmin=-1, vmax=1, center=0, square=True, cbar_kws=dict(shrink=0.8), ax=ax)
```

`vmin=-1, vmax=1, center=0` pins white to zero correlation, so colour intensity means the same thing in every heatmap you make.

| Argument | Effect |
|---|---|
| `annot=True`, `fmt=".2f"` | write values in cells |
| `cmap` | diverging for signed values, sequential for errors/counts |
| `mask` | hide cells where the mask is `True` |
| `linewidths` | grid lines between cells |
| `cbar_kws` | colorbar label/size |

---

## Hyperparameter grid heatmap

Pivot `GridSearchCV` results into an `alpha` × `l1_ratio` matrix and plot it:

```python
import pandas as pd

cv = pd.DataFrame(grid_search.cv_results_)
cv["mean_test_rmse"] = np.sqrt(-cv["mean_test_score"])       # scoring was neg MSE
pivot = cv.pivot(index="param_alpha", columns="param_l1_ratio", values="mean_test_rmse")

plt.figure(figsize=(10, 6))
sns.heatmap(pivot, annot=True, fmt=".4f", cmap="viridis_r",
            cbar_kws=dict(label="Mean cross-validation RMSE"))
plt.xlabel("l1_ratio (L1 vs L2 mix)")
plt.ylabel("alpha (regularisation strength)")
plt.title("Grid search: mean CV RMSE")
plt.tight_layout()
```

For the standardised Auto MPG data, the top rows (small `alpha`) were flat at about 0.448 for every `l1_ratio`, and the bottom-right (large `alpha`, mostly L1) climbed to about 1.02 — the model collapsing to predicting the mean.

### Confusion matrix

```python
from sklearn.metrics import confusion_matrix
cm = confusion_matrix(y_test, y_pred)
sns.heatmap(cm, annot=True, fmt="d", cmap="Blues",
            xticklabels=target_names, yticklabels=target_names)
plt.xlabel("Predicted")
plt.ylabel("Actual")
```

`fmt="d"` prints integers.

---

## Pair plots

`pairplot` draws a scatter plot for every pair of numeric columns and a distribution on the diagonal.

```python
from sklearn.datasets import load_iris

iris = load_iris()
df = pd.DataFrame(iris.data, columns=iris.feature_names)
df["species"] = [iris.target_names[i] for i in iris.target]

g = sns.pairplot(df, hue="species", diag_kind="kde")
g.figure.suptitle("Pairwise feature distributions", y=1.02)
plt.show()
```

What it showed in the coursework: setosa sits in its own cluster in every petal panel, while versicolor and virginica overlap slightly — exactly where every classifier (logistic regression, trees, SVM) later made its few mistakes.

### Larger datasets

```python
sns.set_theme(style="ticks")
g = sns.pairplot(df_m, diag_kind="kde",
                 plot_kws=dict(alpha=0.6, s=30, edgecolor="none"))
```

With 8 columns this is a 64-panel figure; small, transparent markers keep it readable. Restrict columns with `vars=[...]`, or show only the lower triangle with `corner=True`.

### Customising the grid

```python
g = sns.PairGrid(df, hue="species", vars=iris.feature_names[2:])
g.map_lower(sns.scatterplot, alpha=0.6)
g.map_diag(sns.histplot, element="step")
g.map_upper(sns.kdeplot, levels=4)
g.add_legend()
```

### pandas alternative: `scatter_matrix`

No seaborn? pandas has a basic version:

```python
colors = dict(enumerate(["tab:blue", "tab:orange", "tab:green"]))
pd.plotting.scatter_matrix(df[iris.feature_names], c=[colors[i] for i in iris.target],
                           figsize=(9, 9), diagonal="hist", alpha=0.8)
plt.suptitle("Iris pairwise feature plots", y=0.92)
```

---

## Saving figure-level plots

```python
g = sns.pairplot(df, hue="species")
g.savefig("iris_pairplot.png", dpi=200, bbox_inches="tight")
```

Figure-level functions return a grid object (`PairGrid`, `FacetGrid`) — use its `.savefig` or `.figure`, not `plt.gca()`.

---

## Pitfalls

- **Pair plots on large data** are slow and huge (an 8-column pair plot exported at 2000 × 2000 px was close to 1 MB); sample rows or limit `vars`.
- **Correlation heatmaps include coded categoricals** like `origin`; their correlations depend on arbitrary codes.
- **Annotations on big matrices** become unreadable; drop `annot` beyond about 15 × 15.
- **Figure-level functions ignore `ax=`** — they create their own figure.

## See also

- [Distribution & relational plots](./01-distribution-and-relational-plots)
- [Matplotlib heatmaps & saving figures](/languages/python/matplotlib/05-heatmaps-and-saving-figures)
- [Correlation analysis concepts](/topics/machine-learning/data-preparation/04-correlation-analysis)
