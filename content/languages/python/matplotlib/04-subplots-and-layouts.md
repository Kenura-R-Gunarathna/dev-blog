---
title: "Matplotlib Subplots & Layouts"
date: 2026-12-02
description: "Grids of Axes with plt.subplots, shared axes for model comparisons, looping over axes, figure-level titles, constrained layouts and mosaic layouts."
tags: [python, matplotlib, subplots, layout]
lang: python
topic: matplotlib
---

# Matplotlib Subplots & Layouts

Comparing models side by side is clearer than flipping between figures. `plt.subplots(nrows, ncols)` returns a figure and a NumPy array of Axes.

---

## A row of comparable plots

Three regularised regressors with the same axes ranges, so differences are honest:

```python
import numpy as np
import matplotlib.pyplot as plt

models = [
    ("Ridge", y_pred_ridge, "#1f77b4"),
    ("Lasso", y_pred_lasso, "#d62728"),
    ("Elastic Net", y_pred_enet, "#2ca02c"),
]

fig, axes = plt.subplots(1, 3, figsize=(18, 5), sharex=True, sharey=True)

all_vals = np.concatenate([y_test, y_pred_ridge, y_pred_lasso, y_pred_enet])
lo, hi = np.floor(all_vals.min()) - 2, np.ceil(all_vals.max()) + 2

for ax, (name, pred, color) in zip(axes, models):
    ax.scatter(y_test, pred, alpha=0.6, color=color, edgecolors="k")
    ax.plot([lo, hi], [lo, hi], "k--", lw=1.5)
    ax.set_title(name)
    ax.set_xlabel("Actual")
    ax.grid(True, linestyle=":", alpha=0.6)

axes[0].set_ylabel("Predicted")
fig.suptitle("Optimum models: actual vs predicted", fontsize=14, y=1.02)
fig.tight_layout()
plt.show()
```

- `sharex` / `sharey` give identical scales and remove duplicate tick labels.
- `zip(axes, models)` is the idiomatic loop.
- `fig.suptitle` titles the whole figure; `y=1.02` lifts it above the subplot titles.

---

## 2-D grids

```python
fig, axes = plt.subplots(2, 2, figsize=(9, 6))
for ax, col in zip(axes.ravel(), iris.feature_names):   # ravel flattens the 2x2 array
    ax.hist(df[col], bins=15)
    ax.set_title(col)
fig.tight_layout()
```

`axes` has shape `(2, 2)`; index it as `axes[row, col]` or flatten with `.ravel()` / `.flat`.

### Hide unused panels

```python
fig, axes = plt.subplots(3, 3, figsize=(12, 10))
for ax, (c1, c2, r) in zip(axes.ravel(), strong_pairs):   # e.g. 8 pairs with |r| > 0.8
    ax.scatter(df_m[c1], df_m[c2], s=10)
    ax.set_title(f"{c1} vs {c2} (r = {r:.3f})")
for ax in axes.ravel()[len(strong_pairs):]:
    ax.set_visible(False)
```

---

## Two panels for one diagnostic

Residuals vs predictions on the left, residual distribution on the right:

```python
residuals = y_test - y_pred
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 5))

ax1.scatter(y_pred, residuals, alpha=0.8, edgecolor="black")
ax1.axhline(0, color="red", linestyle="--")
ax1.set(title="Residuals vs predicted", xlabel="Predicted", ylabel="Residual")

ax2.hist(residuals, bins=15, edgecolor="black")
ax2.axvline(0, color="red", linestyle="--")
ax2.set(title="Residual distribution", xlabel="Residual")

fig.tight_layout()
```

![Elastic Net residual analysis](/ml/elastic-net-residuals.png)

The U-shaped pattern on the left was the evidence that a linear model misses the curvature in the Auto MPG data.

---

## Layout engines

```python
fig, axes = plt.subplots(2, 3, layout="constrained")   # modern, handles colorbars and suptitles
fig.tight_layout()                                       # classic: call after drawing
fig.subplots_adjust(wspace=0.3, hspace=0.4)              # manual spacing
```

`layout="constrained"` is usually the best default; `tight_layout` remains common in older code.

---

## Uneven layouts

### `subplot_mosaic`

```python
fig, axd = plt.subplot_mosaic([["curve", "curve"],
                               ["cm",    "report"]], figsize=(10, 7), layout="constrained")
axd["curve"].plot(history.history["loss"])
axd["cm"].imshow(cm, cmap="Blues")
axd["report"].axis("off")
axd["report"].text(0, 0.5, report_text, family="monospace")
```

### `GridSpec` with spans

```python
import matplotlib.gridspec as gridspec
fig = plt.figure(figsize=(10, 6))
gs = gridspec.GridSpec(2, 3, figure=fig)
ax_big = fig.add_subplot(gs[:, :2])   # left two-thirds, full height
ax_top = fig.add_subplot(gs[0, 2])
ax_bot = fig.add_subplot(gs[1, 2])
```

### Twin axes

```python
ax2 = ax.twinx()          # second y-axis sharing x, e.g. loss and accuracy per epoch
```

---

## Pitfalls

- **`plt.subplots(1, 1)` returns a single Axes**, not an array — code that indexes `axes[0]` breaks. Pass `squeeze=False` to always get a 2-D array.
- **Independent scales** across comparison panels mislead; share axes when comparing models.
- **Overlapping labels** — use `layout="constrained"` or `tight_layout()`.
- **Huge grids** (e.g. a 72-panel pair plot) are slow; use seaborn `pairplot` or sample the data.

## See also

- [Figure & Axes](./01-figure-and-axes)
- [seaborn heatmaps & pair plots](/languages/python/seaborn/02-heatmaps-and-pairplots)
- [Residual analysis concepts](/topics/machine-learning/regression/07-residual-analysis)
