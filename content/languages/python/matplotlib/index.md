---
title: "Matplotlib: Getting Started & Installation"
date: 2026-12-02
description: "What Matplotlib is, how to install it with uv or pixi, how to verify it in a script or Jupyter, and a learning path from the Figure/Axes model to publication-quality figures."
tags: [python, matplotlib, visualization, data-science]
lang: python
topic: matplotlib
---

# Matplotlib: Getting Started & Installation

**Matplotlib** is Python's foundational plotting library. pandas `.plot()`, seaborn and scikit-learn's `ConfusionMatrixDisplay` all draw onto Matplotlib objects, so understanding its **Figure / Axes** model lets you customise any chart they produce.

| Property | Value |
|---|---|
| **Core objects** | `Figure` (the canvas) containing one or more `Axes` (plots) |
| **Two interfaces** | `pyplot` state machine (`plt.plot`) and object-oriented (`ax.plot`) |
| **Import convention** | `import matplotlib.pyplot as plt` |
| **Outputs** | interactive windows, inline Jupyter, PNG/SVG/PDF files |

---

## Install

::: code-group

```bash [uv]
uv add matplotlib
```

```bash [pixi (conda-forge)]
pixi add matplotlib
```

```bash [pip]
python -m pip install matplotlib
```

:::

In Jupyter (`uv add jupyterlab` / `pixi add jupyterlab`), figures render inline automatically.

## Verify

```python
import matplotlib
import matplotlib.pyplot as plt
import numpy as np

print(matplotlib.__version__, matplotlib.get_backend())

x = np.linspace(-8, 8, 200)
fig, ax = plt.subplots(figsize=(5, 3))
ax.plot(x, 1 / (1 + np.exp(-x)))
ax.set_title("Sigmoid")
fig.savefig("check.png", dpi=150)
```

If `check.png` contains an S-curve, the install works (in a headless environment the backend will be `agg`, which is fine for saving files).

---

## Learning path

| # | Page | You learn |
|---|---|---|
| 1 | [Figure & Axes](./01-figure-and-axes) | pyplot vs OO interface, anatomy of a plot, axes limits and labels |
| 2 | [Plot types](./02-plot-types) | line, scatter, bar/barh, histogram, box plot, `fill_between` |
| 3 | [Styling & annotation](./03-styling-and-annotation) | colours, markers, legends, reference lines, LaTeX labels, text |
| 4 | [Subplots & layouts](./04-subplots-and-layouts) | grids, shared axes, `tight_layout`, figure-level titles |
| 5 | [Heatmaps & saving figures](./05-heatmaps-and-saving-figures) | `imshow` matrices with annotations, colorbars, custom legends, export |

## Where it appeared in the coursework

- **Diagnostics** — predicted vs actual scatter plots with a dashed $y = x$ line for every regression model.
- **Experiments** — train/test MSE and $R^2$ against `test_size`; Ridge/Lasso MSE against `alpha` with the minimum highlighted.
- **Theory figures** — sigmoid with shaded decision regions (`fill_between`), cross-entropy loss vs $z$.
- **Matrices** — hand-built `imshow` heatmaps for Elastic Net grids and confusion matrices with per-cell text.
- **Trees & training** — `plot_tree` with a custom `mpatches` legend; Keras loss/MAE curves.

## See also

- [seaborn](/languages/python/seaborn/) — statistical plots on top of Matplotlib
- [pandas](/languages/python/pandas/) — `DataFrame.plot` uses Matplotlib
- [Data visualization concepts](/topics/machine-learning/data-preparation/06-data-visualization)
- [Course hub](/projects/ml-neural-computation-coursework/)
