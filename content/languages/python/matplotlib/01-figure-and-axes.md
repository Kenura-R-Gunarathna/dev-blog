---
title: "Matplotlib Figure & Axes"
date: 2026-12-02
description: "The Figure/Axes object model, pyplot versus the object-oriented interface, axis labels, limits, ticks and grids, illustrated with a predicted-versus-actual regression plot."
tags: [python, matplotlib, basics]
lang: python
topic: matplotlib
---

# Matplotlib Figure & Axes

Every Matplotlib chart is a tree of objects:

```mermaid
flowchart TD
    F[Figure - the whole canvas] --> A1[Axes - one plot area]
    F --> A2[Axes - another plot]
    A1 --> X[XAxis - ticks and label]
    A1 --> Y[YAxis - ticks and label]
    A1 --> L[Artists - lines, points, bars, text]
```

An **Axes** is one plot (not to be confused with an *axis*). Most methods you call — `plot`, `scatter`, `set_xlabel` — live on the Axes.

---

## Two interfaces

### pyplot (implicit "current axes")

```python
import matplotlib.pyplot as plt
import numpy as np

x = np.linspace(0, 10, 100)
plt.figure(figsize=(8, 4.5))
plt.plot(x, np.sin(x))
plt.xlabel("x")
plt.ylabel("sin(x)")
plt.title("pyplot style")
plt.show()
```

Quick for single plots; `plt.*` functions act on whatever Axes is "current".

### Object-oriented (explicit)

```python
fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(x, np.sin(x))
ax.set(xlabel="x", ylabel="sin(x)", title="OO style")
plt.show()
```

Prefer the OO style for anything with more than one Axes, inside functions, or when passing `ax=ax` to pandas, seaborn or scikit-learn display helpers. Note the naming shift: `plt.xlabel` becomes `ax.set_xlabel`, `plt.xlim` becomes `ax.set_xlim`.

---

## Example: predicted vs actual

The standard regression diagnostic from the Boston Housing model: if predictions were perfect every point would lie on $y = x$.

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import fetch_california_housing
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split

X, y = fetch_california_housing(return_X_y=True)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.33, random_state=42)
y_pred = LinearRegression().fit(X_tr, y_tr).predict(X_te)

fig, ax = plt.subplots(figsize=(8, 6))
ax.scatter(y_te, y_pred, color="blue", alpha=0.3, edgecolors="k", label="Predictions")

lo = min(y_te.min(), y_pred.min())
hi = max(y_te.max(), y_pred.max())
ax.plot([lo, hi], [lo, hi], color="red", linestyle="--", linewidth=2, label="Ideal fit (y = x)")

ax.set_xlabel("Actual value", fontsize=14)
ax.set_ylabel("Predicted value", fontsize=14)
ax.set_title("Actual vs Predicted", fontsize=16)
ax.legend(fontsize=12)
ax.grid(True, linestyle=":", alpha=0.6)
fig.tight_layout()
plt.show()
```

![Actual vs predicted Boston housing prices](/ml/boston-pred-vs-actual.png)

In the coursework version (Boston, $R^2 \approx 0.726$) the points hugged the diagonal but the homes capped at 50 (thousand dollars) formed a horizontal band of under-predictions at the right edge — something a single metric never shows.

---

## Limits, ticks and grids

```python
ax.set_xlim(0, 5.2)
ax.set_ylim(0, 5.2)
ax.set_aspect("equal")                       # one unit in x == one unit in y
ax.set_xticks([0.1, 0.2, 0.3, 0.4, 0.5])     # e.g. the test_size values
ax.tick_params(axis="x", rotation=45, labelsize=9)
ax.grid(True, linestyle="--", alpha=0.5)
ax.grid(axis="x", linestyle=":")             # only vertical grid lines (good for barh)
ax.set_xscale("log")                         # alpha / C sweeps span decades
```

A log x-axis is the right choice for regularisation sweeps such as $\alpha \in \lbrace 0.01, \dots, 2\rbrace$ or $C \in \lbrace 0.01, \dots, 100\rbrace$.

---

## Getting hold of existing objects

```python
fig = plt.gcf()        # current figure
ax = plt.gca()         # current axes
ax = df["weight"].plot(kind="hist")   # pandas returns the Axes it drew on
fig = ax.figure
```

---

## Pitfalls

- **Mixing interfaces** — calling `plt.title` after creating several Axes titles only the last one.
- **Figures accumulate** in long scripts; call `plt.close(fig)` after saving inside loops.
- **`plt.show()` before `savefig`** can leave you saving an empty canvas in scripts; save first, then show.
- **Forgetting `tight_layout`** clips long labels.

## See also

- [Plot types](./02-plot-types)
- [Subplots & layouts](./04-subplots-and-layouts)
- [Residual analysis concepts](/topics/machine-learning/regression/07-residual-analysis)
