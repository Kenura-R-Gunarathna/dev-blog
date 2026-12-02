---
title: "Matplotlib Heatmaps & Saving Figures"
date: 2026-12-02
description: "Drawing annotated heatmaps and confusion matrices with imshow, colorbars and colormaps, custom legends with patches, plotting decision trees, and exporting publication-quality figures with savefig."
tags: [python, matplotlib, heatmap, export, advanced]
lang: python
topic: matplotlib
---

# Matplotlib Heatmaps & Saving Figures

Matrices — correlation tables, hyperparameter grids, confusion matrices — are best read as colour. Matplotlib's `imshow` plus a loop of `ax.text` calls gives full control without extra libraries.

---

## Annotated heatmap from a pivot table

The Elastic Net grid (rows = `alpha`, columns = `l1_ratio`, values = test MSE):

```python
import numpy as np
import matplotlib.pyplot as plt

heat = table_2.pivot(index="alpha (α)", columns="l1_ratio", values="MSE")
vals = heat.to_numpy()

fig, ax = plt.subplots(figsize=(8, 7))
im = ax.imshow(vals, cmap="viridis_r", aspect="auto")     # reversed: dark = low (good)

ax.set_xticks(range(len(heat.columns)), heat.columns)
ax.set_yticks(range(len(heat.index)), heat.index)

for i in range(vals.shape[0]):
    for j in range(vals.shape[1]):
        v = vals[i, j]
        ax.text(j, i, f"{v:.3f}", ha="center", va="center", fontsize=8,
                color="white" if v < vals.mean() else "black")

fig.colorbar(im, ax=ax, label="Test MSE")
ax.set(title="Elastic Net MSE across alpha and l1_ratio",
       xlabel="l1_ratio (0 = pure Ridge, 1 = pure Lasso)", ylabel="alpha")
fig.tight_layout()
```

![Elastic Net heatmap](/ml/elastic-net-heatmap.png)

- `imshow` puts row 0 at the **top**; pass `origin="lower"` to flip.
- `aspect="auto"` lets cells be non-square.
- Switching text colour on the cell value keeps labels readable on dark and light cells.

### Correlation matrix

```python
corr = df_m.corr()
fig, ax = plt.subplots(figsize=(10, 8))
im = ax.imshow(corr, cmap="coolwarm", vmin=-1, vmax=1)
ax.set_xticks(range(len(corr)), corr.columns, rotation=90)
ax.set_yticks(range(len(corr)), corr.columns)
fig.colorbar(im)
```

Use a **diverging** colormap (`coolwarm`, `RdBu_r`) centred on zero with `vmin=-1, vmax=1`, so the colour of 0 is neutral. Use a **sequential** one (`viridis`, `Blues`) for one-directional quantities such as error or counts.

---

## Confusion matrices

```python
TP, FP, FN, TN = 80, 8, 6, 75
cm = np.array([[TP, FP], [FN, TN]])
labels = np.array([["TP\n80", "FP\n8"], ["FN\n6", "TN\n75"]])

fig, ax = plt.subplots(figsize=(5.5, 4.5))
im = ax.imshow(cm, cmap="Blues")
for i in range(2):
    for j in range(2):
        ax.text(j, i, labels[i, j], ha="center", va="center", fontsize=14, weight="bold",
                color="white" if cm[i, j] > cm.max() / 2 else "black")
ax.set_xticks([0, 1], ["Actual\nPositive", "Actual\nNegative"])
ax.set_yticks([0, 1], ["Predicted\nPositive", "Predicted\nNegative"])
fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
```

For multi-class models, scikit-learn's helper draws onto your Axes:

```python
from sklearn.metrics import ConfusionMatrixDisplay
fig, ax = plt.subplots(figsize=(5.5, 4.5))
ConfusionMatrixDisplay.from_predictions(y_test, y_pred, display_labels=target_names,
                                        cmap="Blues", ax=ax, colorbar=False)
```

Note which axis is "actual": scikit-learn puts **true labels on rows** and predictions on columns — the hand-drawn version above uses the transpose, so always label both axes.

---

## Custom legends with patches

`plot_tree` draws boxes but no legend; build one from `matplotlib.patches`:

```python
import matplotlib.patches as mpatches
from sklearn.tree import plot_tree

fig, ax = plt.subplots(figsize=(14, 9))
plot_tree(dt_model, feature_names=iris.feature_names, class_names=iris.target_names,
          filled=True, rounded=True, ax=ax)
handles = [
    mpatches.Patch(facecolor="lightgrey", edgecolor="black", label="Decision node: has a split rule"),
    mpatches.Patch(facecolor="purple", edgecolor="black", label="Leaf node: final class"),
]
ax.legend(handles=handles, loc="upper right", title="Node types")
```

![Iris decision tree](/ml/iris-decision-tree.png)

`Line2D([0], [0], color=..., marker=...)` from `matplotlib.lines` works the same way for line/marker legend entries.

---

## Saving figures

```python
fig.savefig("pred_vs_actual.png", dpi=300, bbox_inches="tight")
fig.savefig("pred_vs_actual.svg", bbox_inches="tight")              # vector for web
fig.savefig("pred_vs_actual.pdf", bbox_inches="tight")              # vector for LaTeX/Typst
fig.savefig("figure.png", dpi=200, transparent=True, facecolor="white")
```

| Option | Why |
|---|---|
| `dpi=200`–`300` | sharp raster output for reports and slides |
| `bbox_inches="tight"` | crop whitespace, keep labels and outside legends |
| `.svg` / `.pdf` | infinitely scalable lines and text |
| `transparent=True` | blend into coloured slides or dark-mode pages |

### Publication checklist

1. Set the final physical size with `figsize` (inches) so fonts are the size you expect.
2. Label axes with units; title states the conclusion or setup.
3. Use consistent colours for the same model across all figures.
4. Save **before** `plt.show()`; then `plt.close(fig)` in loops.
5. Batch-export all figures from a script so they can be regenerated.

```python
from pathlib import Path
out = Path("figures"); out.mkdir(exist_ok=True)
for name, fig in figures.items():
    fig.savefig(out / f"{name}.png", dpi=300, bbox_inches="tight")
    plt.close(fig)
```

---

## Pitfalls

- **Diverging colormap without `vmin`/`vmax`** shifts the neutral colour away from zero.
- **Rainbow colormaps** (`jet`) distort perception; prefer `viridis`, `coolwarm`, `Blues`.
- **Row/column orientation** of confusion matrices differs between tools — label them.
- **Low DPI PNGs** look blurry when scaled; prefer SVG/PDF for documents.

## See also

- [seaborn heatmaps & pair plots](/languages/python/seaborn/02-heatmaps-and-pairplots) — the one-line alternative
- [pandas reshape (pivot)](/languages/python/pandas/06-reshape-merge-and-encode)
- [Correlation analysis concepts](/topics/machine-learning/data-preparation/04-correlation-analysis)
