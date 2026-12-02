---
title: "seaborn: Getting Started & Installation"
date: 2026-12-02
description: "What seaborn is, how to install it with uv or pixi, how to verify it, and how it relates to Matplotlib and pandas for statistical plots in machine-learning EDA."
tags: [python, seaborn, visualization, eda]
lang: python
topic: seaborn
---

# seaborn: Getting Started & Installation

**seaborn** is a statistical plotting library on top of Matplotlib. It understands pandas DataFrames: you pass `data=df` and column names, and it handles grouping, colouring by category (`hue=`), kernel density estimates and legends for you. The result is still Matplotlib, so every Axes it returns can be customised with the usual methods.

| Property | Value |
|---|---|
| **Import convention** | `import seaborn as sns` |
| **Input** | tidy (long) DataFrames + column names |
| **Axes-level functions** | `scatterplot`, `histplot`, `boxplot`, `heatmap` — draw on one `ax` |
| **Figure-level functions** | `pairplot`, `relplot`, `displot`, `catplot` — build their own grid |

---

## Install

::: code-group

```bash [uv]
uv add seaborn
```

```bash [pixi (conda-forge)]
pixi add seaborn
```

```bash [pip]
python -m pip install seaborn
```

:::

seaborn pulls in pandas, NumPy and Matplotlib as dependencies.

## Verify

```python
import seaborn as sns
import matplotlib.pyplot as plt
from sklearn.datasets import load_iris

print(sns.__version__)
iris = load_iris(as_frame=True).frame
ax = sns.scatterplot(data=iris, x="petal length (cm)", y="petal width (cm)", hue="target")
plt.show()
```

---

## Learning path

| # | Page | You learn |
|---|---|---|
| 1 | [Distribution & relational plots](./01-distribution-and-relational-plots) | `histplot` with KDE, `boxplot`, `scatterplot`, `regplot`, themes |
| 2 | [Heatmaps & pair plots](./02-heatmaps-and-pairplots) | `heatmap` for correlations and grid search, `pairplot` with `hue` |

## Where it appeared in the coursework

- **Correlation heatmap** of the Auto MPG dataset (`sns.heatmap(corr, annot=True, cmap="coolwarm")`).
- **Pair plots** of Auto MPG and iris (`sns.pairplot(df, hue="species", diag_kind="kde")`) to judge class separability.
- **Box plots** of each iris feature by species.
- **Grid-search heatmap** of mean CV RMSE across `alpha` and `l1_ratio`.
- **Residual analysis** with `scatterplot` and `histplot(kde=True)`.
- **Scatter plots** with overlaid polynomial fits for strongly correlated pairs.

## See also

- [Matplotlib](/languages/python/matplotlib/) — the layer underneath
- [pandas](/languages/python/pandas/) — the data format seaborn expects
- [Data visualization concepts](/topics/machine-learning/data-preparation/06-data-visualization)
- [Course hub](/projects/ml-neural-computation-coursework/)
