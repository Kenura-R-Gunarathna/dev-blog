---
title: "Data visualization for ML"
date: 2026-12-02
description: "Which plot answers which question: histograms, box plots, scatter plots with fitted curves, pair plots, heatmaps, predicted-vs-actual and residual plots."
tags: [machine-learning, data-preparation, visualization, matplotlib, seaborn]
lang: python
topic: machine-learning
---

# Data visualization for ML

Summary statistics can hide almost anything — skew, clusters, curved relationships, outliers, capped values. A handful of standard plots reveals them in seconds.

---

## Which plot for which question

| Question | Plot | Course example |
|---|---|---|
| How is one variable distributed? Is it skewed? | Histogram (+ mean/median/mode lines, KDE) | Auto MPG `weight` |
| How does a feature differ across classes? | Box plot per class | Iris features by species |
| Are two variables related? Linear or curved? | Scatter plot + fitted line/curve | `weight` vs `mpg` |
| All pairwise relationships at once? | Pair plot / scatter matrix | Auto MPG, Iris |
| Which variables are correlated? | Correlation heatmap | Auto MPG |
| How does performance depend on two hyperparameters? | Annotated heatmap of scores | Elastic Net $\alpha$ × `l1_ratio` |
| How good are regression predictions? | Predicted vs actual with $y = x$ line | Boston, California, Diabetes |
| Is the model systematically wrong? | Residuals vs predicted, residual histogram | Auto MPG Elastic Net |
| Is training converging or overfitting? | Loss curves (train and validation) | Diabetes DNN |
| Where does a classifier confuse classes? | Confusion matrix | Iris models |

---

## Worked example: histogram with centre lines

```python
import numpy as np
import matplotlib.pyplot as plt

w = df_m["weight"]
mean, median, mode = w.mean(), w.median(), w.mode()[0]

plt.figure(figsize=(9, 5))
plt.hist(w, bins=np.arange(1500, 5500, 250), color="skyblue", edgecolor="black")
plt.axvline(mean, color="red", linestyle="--", label=f"Mean: {mean:.0f}")
plt.axvline(median, color="green", label=f"Median: {median:.0f}")
plt.axvline(mode, color="purple", linestyle=":", label=f"Mode: {mode:.0f}")
plt.xlabel("Weight (lb)"); plt.ylabel("Frequency"); plt.legend()
plt.show()
```

![Histogram of Auto MPG weight](/ml/weight-histogram.png)

The weight distribution is **right-skewed** — mostly light compacts around 2,000–2,500 lb with a long tail of heavy American cars up to 5,140 lb — so mode (1,985) < median (2,803.5) < mean (2,970.4).

## Worked example: predicted vs actual

```python
plt.scatter(y_test, y_pred, alpha=0.6, edgecolors="k")
lo, hi = min(y_test.min(), y_pred.min()), max(y_test.max(), y_pred.max())
plt.plot([lo, hi], [lo, hi], "r--", label="Ideal fit (y = x)")
plt.xlabel("Actual"); plt.ylabel("Predicted"); plt.legend(); plt.show()
```

![Boston Housing predicted vs actual](/ml/boston-pred-vs-actual.png)

Points hugging the diagonal mean good predictions. On Boston Housing the cloud follows the line ($R^2 = 0.726$) but a vertical column of points at 50 is systematically under-predicted: prices were **capped at \$50k** when the census data were collected, so the model cannot learn what lies above.

## Worked example: class-wise box plots

```python
import seaborn as sns

fig, axes = plt.subplots(2, 2, figsize=(10, 6))
for ax, col in zip(axes.ravel(), iris_df.columns[:4]):
    sns.boxplot(data=iris_df, x="species", y=col, hue="species", ax=ax, legend=False)
    ax.set_title(col)
plt.tight_layout(); plt.show()
```

![Iris features by species](/ml/iris-boxplots.png)

Petal length and width separate the three species almost perfectly (setosa does not overlap at all), while sepal width overlaps heavily — the same ranking the ANOVA F-test produced (petal length F ≈ 1180, sepal width F ≈ 49).

---

## In the coursework

- **Auto MPG**: correlation heatmap, an 8 × 8 seaborn pair plot with KDE diagonals, scatter plots with linear and quadratic fits for every pair with $\lvert r\rvert > 0.8$, and a weight histogram with mean/median/mode markers.
- **Regression assignments**: predicted-vs-actual plots for Boston, the three regularized models side by side, California SVR and both diabetes networks; MSE/$R^2$ vs `test_size` line plots; MSE vs $\alpha$ curves; Elastic Net heatmap; coefficient bar charts comparing OLS with regularized fits.
- **Classification**: sigmoid and loss-vs-$z$ curves, Iris pair plots and box plots, confusion matrices for every model, a drawn decision tree, and a bar chart comparing tree-based models.

---

## Pitfalls

- **Overplotting** large datasets (California has 20,640 points) — use small markers and low `alpha`.
- **Misleading axes** — the tree comparison chart starts at 80 %, which exaggerates gaps; say so or start at zero.
- **Colour maps** — use diverging maps (`coolwarm`) for correlations centred at 0 and sequential maps (`viridis`) for errors.
- **Forgetting the reference line** on predicted-vs-actual plots.

---

## See also

- [Correlation analysis](./04-correlation-analysis)
- [Residual analysis](/topics/machine-learning/regression/07-residual-analysis)
- [Matplotlib plot types](/languages/python/matplotlib/02-plot-types)
- [seaborn distribution and relational plots](/languages/python/seaborn/01-distribution-and-relational-plots)
