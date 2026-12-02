---
title: "Matplotlib Styling & Annotation"
date: 2026-12-02
description: "Colours, markers and line styles, legends, reference lines for mean, median and mode, LaTeX math in labels, text annotations, highlighting the best point, and style sheets."
tags: [python, matplotlib, styling, annotation]
lang: python
topic: matplotlib
---

# Matplotlib Styling & Annotation

A plot becomes an explanation once it carries reference lines, labelled optima and readable math.

---

## Format options

| Keyword | Examples |
|---|---|
| `color` | `"red"`, `"#1f77b4"`, `"tab:orange"`, `"C0"` |
| `linestyle` / `ls` | `"-"`, `"--"`, `":"`, `"-."` |
| `linewidth` / `lw` | `2` |
| `marker` | `"o"`, `"s"`, `"^"`, `"x"` |
| `alpha` | `0.0`–`1.0` transparency |
| `zorder` | draw order (higher is on top) |

Shorthand format strings combine them: `ax.plot(x, y, "r--")` is a red dashed line.

---

## Reference lines

```python
ax.axhline(0.5, color="gray", linestyle=":", alpha=0.8)   # horizontal: threshold
ax.axvline(0, color="gray", linestyle=":")                 # vertical: decision boundary z = 0
ax.axhline(0, color="red", linestyle="--")                 # residual plots: zero error
```

### Mean, median and mode on a histogram

```python
import numpy as np
import matplotlib.pyplot as plt

data = df_m["weight"]
mean_val, median_val, mode_val = data.mean(), data.median(), data.mode()[0]

fig, ax = plt.subplots(figsize=(9, 5))
n, _, _ = ax.hist(data, bins=np.arange(1500, 5500, 250), color="skyblue", edgecolor="black")
ax.axvline(mean_val,   color="red",    linestyle="--", linewidth=1.5, label=f"Mean: {mean_val:.2f}")
ax.axvline(median_val, color="green",  linestyle="-",  linewidth=1.5, label=f"Median: {median_val:.2f}")
ax.axvline(mode_val,   color="purple", linestyle=":",  linewidth=2,   label=f"Mode: {mode_val:.2f}")
ax.set_xlim(1500, 5500)
ax.set_ylim(0, max(n) + 5)
ax.legend()
```

![Weight histogram with mean, median and mode](/ml/weight-histogram.png)

For Auto MPG weights the lines fall in the order mode (1985) `<` median (2803.5) `<` mean (2970.42) — the signature of a right-skewed distribution.

---

## Legends

```python
ax.legend()                                   # uses label= from each artist
ax.legend(loc="upper center", fontsize=11, frameon=True)
ax.legend(bbox_to_anchor=(1.02, 1), loc="upper left")   # outside the axes
```

Artists without a `label` (or with a label starting with `_`) are skipped.

---

## LaTeX-style math

Matplotlib's built-in *mathtext* renders `$...$` in any text; use raw strings so backslashes survive:

```python
ax.plot(z, sigma, label=r"$\sigma(z) = 1 / (1 + e^{-z})$")
ax.set_xlabel(r"Weighted sum: $z = \mathbf{w}^T \mathbf{x} + b$")
ax.set_ylabel(r"$\hat{y} = P(y = 1 \mid \mathbf{x})$")
```

No LaTeX installation is needed. (Set `plt.rcParams["text.usetex"] = True` only if you want a full TeX engine.)

---

## Text and highlighted points

```python
ln2 = np.log(2)
ax.scatter([0], [ln2], color="black", s=60, zorder=5)
ax.text(0.15, ln2 + 0.1, r"$z = 0$, Loss $= \ln 2 \approx 0.693$", fontsize=10, weight="bold")
```

![Cross-entropy loss vs z](/ml/cross-entropy-vs-z.png)

### Marking the best hyperparameter

```python
best = table.loc[table["Lasso MSE"].idxmin()]
ax.plot(table["alpha (α)"], table["Lasso MSE"], marker="s", linestyle="--", color="#d62728", label="Lasso MSE")
ax.scatter(best["alpha (α)"], best["Lasso MSE"], s=130, color="#d62728", edgecolor="black", zorder=5,
           label=f"Best Lasso (α = {best['alpha (α)']}, MSE = {best['Lasso MSE']:.3f})")
```

![Ridge and Lasso MSE vs alpha](/ml/ridge-lasso-mse-vs-alpha.png)

### Arrows

```python
ax.annotate("capped at 50", xy=(50, 41), xytext=(35, 48),
            arrowprops=dict(arrowstyle="->", color="black"))
```

---

## Titles and fonts

```python
ax.set_title("Error Analysis: Ridge vs Lasso", fontsize=13, fontweight="bold", pad=15)
plt.rcParams.update({"font.size": 11, "axes.titlesize": 13})
```

## Style sheets

```python
print(plt.style.available)
plt.style.use("seaborn-v0_8-whitegrid")
with plt.style.context("ggplot"):
    fig, ax = plt.subplots()       # style applies only inside the block
```

`sns.set_theme()` also changes global Matplotlib defaults — call `plt.style.use("default")` to reset.

---

## Pitfalls

- **Unescaped backslashes**: `"$\sigma$"` works by accident, `"$\theta$"` does not (`\t` is a tab) — always use `r"..."`.
- **Colour alone** distinguishing series fails for colour-blind readers and in grayscale; add markers or line styles.
- **Legend covering data** — use `loc="best"` or move it outside.
- **f-strings with math braces**: a literal brace in an f-string needs doubling; build such labels with `%` formatting or concatenation instead.

## See also

- [Plot types](./02-plot-types)
- [Heatmaps & saving figures](./05-heatmaps-and-saving-figures)
