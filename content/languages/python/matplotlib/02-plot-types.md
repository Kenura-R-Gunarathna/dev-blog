---
title: "Matplotlib Plot Types"
date: 2026-12-02
description: "Line plots for experiment curves, scatter plots, horizontal bar charts of model coefficients, histograms, box plots and shaded regions with fill_between, each with an ML use case."
tags: [python, matplotlib, plots]
lang: python
topic: matplotlib
---

# Matplotlib Plot Types

Five plot types cover nearly every ML figure. Pick by question:

| Question | Plot |
|---|---|
| How does a metric change with a parameter? | **line** (`ax.plot`) |
| How do two variables relate? Are predictions right? | **scatter** (`ax.scatter`) |
| How big is each coefficient / score? | **bar / barh** (`ax.barh`) |
| What does one variable's distribution look like? | **histogram** (`ax.hist`) |
| How do distributions compare across groups? | **box plot** (`ax.boxplot`) |

---

## Line plots: metric vs parameter

```python
import matplotlib.pyplot as plt

test_size = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
mse_train = [22.738, 21.641, 22.545, 22.557, 19.977, 20.889, 19.447, 19.537, 19.861]
mse_test  = [14.996, 24.291, 21.517, 21.833, 25.175, 24.249, 25.692, 25.564, 28.014]

fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(test_size, mse_train, marker="o", linewidth=2, color="blue", label="MSE (Train)")
ax.plot(test_size, mse_test,  marker="s", linewidth=2, color="red",  label="MSE (Test)")
ax.set(title="MSE vs test_size", xlabel="test_size", ylabel="Mean Squared Error")
ax.set_xticks(test_size)
ax.legend()
ax.grid(True, linestyle=":", alpha=0.6)
plt.show()
```

![MSE vs test size](/ml/mse-vs-test-size.png)

These are the real Boston Housing numbers: test error climbs once the training set becomes small (0.7–0.9), and the unusually low value at 0.1 is an artefact of a 51-sample test set.

### Training curves

```python
fig, ax = plt.subplots()
ax.plot(history.history["loss"], label="Training loss", color="b", lw=2)
ax.plot(history.history["val_loss"], label="Validation loss", color="r", lw=2)
ax.set(xlabel="Epochs", ylabel="Loss (MSE)")
ax.legend()
```

---

## Scatter plots

```python
ax.scatter(x, y, s=30, c="indigo", alpha=0.7, edgecolors="none")
ax.scatter(y_test, y_pred, alpha=0.15, s=16)      # many points -> low alpha
ax.scatter(x, y, c=labels, cmap="viridis")        # colour by class
```

With 4,000+ California Housing test points, `alpha=0.15` reveals density where opaque markers would form a solid blob.

---

## Bar charts of coefficients

Horizontal bars suit long feature names. Sorting makes magnitude obvious:

```python
import pandas as pd

coefs = pd.Series({"CRIM": -0.92, "ZN": 0.55, "INDUS": 0.08, "NOX": -1.75,
                   "RM": 3.19, "DIS": -2.76, "LSTAT": -3.50})

fig, ax = plt.subplots(figsize=(9, 5))
coefs.sort_values().plot(kind="barh", color="salmon", edgecolor="black", ax=ax)
ax.axvline(0, color="black", linestyle="--", linewidth=0.8)
ax.set(title="Ridge coefficients (alpha = 10)", xlabel="Coefficient value")
ax.grid(axis="x", linestyle=":", alpha=0.6)
```

Plotting a two-column DataFrame instead (`comparison.plot(kind="barh", ax=ax, width=0.75)`) gives side-by-side bars — the "OLS before / regularised after" comparison:

![OLS vs Lasso coefficients](/ml/lasso-vs-ols-coefs.png)

For vertical bars with value labels:

```python
bars = ax.bar(["DT", "AdaBoost", "GB", "RF"], [93.33, 88.89, 93.33, 91.11])
ax.bar_label(bars, fmt="%.2f%%")
ax.set_ylim(80, 102)
```

---

## Histograms

```python
import numpy as np

fig, ax = plt.subplots(figsize=(9, 5))
bins = np.arange(1500, 5500, 250)             # explicit, readable bin edges
n, edges, patches = ax.hist(df_m["weight"], bins=bins, color="skyblue", edgecolor="black")
ax.set(xlabel="Weight (lbs)", ylabel="Frequency")
```

`hist` returns the counts, bin edges and bar artists; `max(n)` is handy for setting `ylim`. Choose bins deliberately — the default 10 can hide skew.

---

## Box plots

```python
from sklearn.datasets import load_iris
iris = load_iris()
fig, axes = plt.subplots(2, 2, figsize=(9, 6))
for i, ax in enumerate(axes.ravel()):
    groups = [iris.data[iris.target == k, i] for k in range(3)]
    ax.boxplot(groups, tick_labels=iris.target_names)
    ax.set_title(iris.feature_names[i])
fig.tight_layout()
```

![Iris box plots](/ml/iris-boxplots.png)

Petal measurements separate the species with almost no overlap; sepal width overlaps heavily — the same ranking the ANOVA F-test gave. (Older Matplotlib versions spell the argument `labels=`.)

---

## Shaded regions: `fill_between`

```python
z = np.linspace(-8, 8, 500)
sigma = 1 / (1 + np.exp(-z))

fig, ax = plt.subplots(figsize=(9, 5))
ax.plot(z, sigma, color="blue", linewidth=2.5)
ax.fill_between(z, 0, 1, where=z >= 0, color="green", alpha=0.08, label="Predict class 1")
ax.fill_between(z, 0, 1, where=z < 0,  color="red",   alpha=0.08, label="Predict class 0")
ax.legend(loc="upper left")
```

`fill_between` also draws uncertainty bands: `ax.fill_between(x, mean - std, mean + std, alpha=0.2)` around a cross-validation curve.

---

## Pitfalls

- **Line plots of unsorted x** zig-zag; sort by x first (or use scatter).
- **Too many bars/lines** — beyond about 8 series, split into subplots.
- **Default histogram bins** can mislead; try a few widths.
- **Bar charts not starting at zero** exaggerate differences; if you zoom (as with 80–100% accuracy), say so in the axis label or title.

## See also

- [Styling & annotation](./03-styling-and-annotation)
- [seaborn distribution & relational plots](/languages/python/seaborn/01-distribution-and-relational-plots)
