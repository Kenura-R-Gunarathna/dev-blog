---
title: "seaborn Distribution & Relational Plots"
date: 2026-12-02
description: "Histograms with KDE, box plots by class, scatter plots with hue, regression overlays and themes in seaborn, applied to residual analysis, iris separability and Auto MPG correlations."
tags: [python, seaborn, histogram, scatter, boxplot]
lang: python
topic: seaborn
---

# seaborn Distribution & Relational Plots

Axes-level seaborn functions take `data=`, column names and an optional `ax=`, so they slot into any Matplotlib layout.

---

## Themes

```python
import seaborn as sns
import matplotlib.pyplot as plt

sns.set_theme(style="ticks")          # also: "whitegrid", "darkgrid", "white"
sns.set_context("notebook")           # "paper", "talk", "poster" scale fonts
```

`set_theme` changes Matplotlib's global defaults for everything drawn afterwards, including plain `plt` plots.

---

## Histograms with a density curve

```python
residuals = y_test - y_pred_opt

fig, ax = plt.subplots(figsize=(8, 5))
sns.histplot(residuals, kde=True, color="purple", edgecolor="black", bins=15, ax=ax)
ax.axvline(0, color="red", linestyle="--", linewidth=1.5)
ax.set(title="Distribution of residuals", xlabel="Residual", ylabel="Frequency")
```

`kde=True` overlays a smoothed kernel density estimate — an easy check that residuals are roughly bell-shaped and centred near zero. Other options:

```python
sns.histplot(data=iris, x="petal length (cm)", hue="species", element="step", stat="density")
sns.kdeplot(data=iris, x="petal length (cm)", hue="species", fill=True)
sns.ecdfplot(data=df_m, x="weight")      # cumulative distribution, no bin choice needed
```

---

## Box plots by class

```python
from sklearn.datasets import load_iris
import pandas as pd

iris = load_iris()
df = pd.DataFrame(iris.data, columns=iris.feature_names)
df["species"] = [iris.target_names[i] for i in iris.target]

plt.figure(figsize=(10, 6))
for i, col in enumerate(iris.feature_names):
    plt.subplot(2, 2, i + 1)
    sns.boxplot(x="species", y=col, data=df, hue="species", palette="Set2", legend=False)
    plt.title(f"{col} by species")
plt.tight_layout()
```

![Iris feature box plots](/ml/iris-boxplots.png)

Passing `hue` equal to `x` together with `legend=False` is the current way to colour boxes by category without a redundant legend. Petal length and width show clean gaps between setosa and the rest; sepal width overlaps across all three species.

Alternatives with more shape information: `sns.violinplot`, `sns.stripplot`, `sns.swarmplot`.

---

## Scatter plots

```python
fig, ax = plt.subplots(figsize=(8, 6))
sns.scatterplot(data=df_m, x="weight", y="mpg", alpha=0.7, color="indigo", label="Data points", ax=ax)
```

### Overlaying fitted curves

seaborn draws the points; NumPy fits; Matplotlib draws the lines:

```python
import numpy as np

x, y = df_m["weight"].to_numpy(), df_m["mpg"].to_numpy()
p1, p2 = np.polyfit(x, y, 1), np.polyfit(x, y, 2)
xr = np.linspace(x.min(), x.max(), 100)
rmse1 = np.sqrt(np.mean((y - np.polyval(p1, x)) ** 2))
rmse2 = np.sqrt(np.mean((y - np.polyval(p2, x)) ** 2))

ax.plot(xr, np.polyval(p1, xr), color="red", label=f"Linear (RMSE {rmse1:.3f})")
ax.plot(xr, np.polyval(p2, xr), color="green", linestyle="--", label=f"Quadratic (RMSE {rmse2:.3f})")
ax.legend()
```

![Weight vs mpg with linear and quadratic fits](/ml/weight-vs-mpg.png)

The quadratic (RMSE 4.169) follows the convex shape better than the line (4.334), and the straight line heads toward implausibly low `mpg` for the heaviest cars.

### `regplot` / `lmplot`

```python
sns.regplot(data=df_m, x="weight", y="mpg", order=2, scatter_kws=dict(alpha=0.4))
sns.lmplot(data=df_m, x="weight", y="mpg", hue="origin", height=5)   # one fit per group
```

These fit and plot in one call (with a bootstrap confidence band), but do not return the coefficients or RMSE — use NumPy when you need numbers.

### Residuals vs predictions

```python
sns.scatterplot(x=y_pred_opt, y=residuals, alpha=0.8, color="teal", edgecolor="black", ax=ax)
ax.axhline(0, color="red", linestyle="--")
```

Look for structure: a curve means missing non-linearity, a funnel means heteroscedasticity. `sns.residplot(x=..., y=..., lowess=True)` adds a smoother automatically.

---

## Categorical bar charts

```python
acc = pd.DataFrame({"Model": ["Decision Tree", "AdaBoost", "Gradient Boosting", "Random Forest"],
                    "Accuracy": [93.33, 88.89, 93.33, 91.11]})
ax = sns.barplot(data=acc, x="Model", y="Accuracy", hue="Model", palette="viridis", legend=False)
ax.set_ylim(80, 102)
for c in ax.containers:
    ax.bar_label(c, fmt="%.2f%%")
```

![Test accuracy across tree and ensemble models](/ml/tree-ensemble-comparison.png)

---

## Pitfalls

- **`palette` without `hue`** triggers a deprecation warning in recent seaborn; set `hue` (and `legend=False`) explicitly.
- **KDE on tiny or bounded data** can extend below zero or past limits; use `cut=0` or skip the KDE.
- **Global theme side effects** — `set_theme` changes later Matplotlib plots too.
- **`regplot` hides the model** — no coefficients, no error metric.

## See also

- [Heatmaps & pair plots](./02-heatmaps-and-pairplots)
- [Matplotlib plot types](/languages/python/matplotlib/02-plot-types)
- [Residual analysis concepts](/topics/machine-learning/regression/07-residual-analysis)
