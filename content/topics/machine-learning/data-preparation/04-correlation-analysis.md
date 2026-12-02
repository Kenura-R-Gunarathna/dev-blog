---
title: "Correlation analysis"
date: 2026-12-02
description: "Pearson correlation, reading a correlation heatmap, finding strongly positive and negative pairs, multicollinearity, and when to prefer Spearman."
tags: [machine-learning, data-preparation, correlation, statistics]
lang: python
topic: machine-learning
---

# Correlation analysis

A correlation matrix is the fastest way to see which variables move together, which ones predict the target, and which ones are redundant copies of each other.

---

## Intuition

Correlation measures how well a **straight line** describes the joint behaviour of two variables:

- $r \approx +1$ — when one goes up, the other goes up, almost linearly.
- $r \approx -1$ — when one goes up, the other goes down.
- $r \approx 0$ — no *linear* relationship (there may still be a curved one).

---

## The maths

The **Pearson correlation coefficient** between columns $x$ and $y$:

$$
r_{xy} = \frac{\sum_i (x_i - \bar{x})(y_i - \bar{y})}{\sqrt{\sum_i (x_i - \bar{x})^2}\,\sqrt{\sum_i (y_i - \bar{y})^2} }
$$

It is the covariance divided by the product of standard deviations, so it is **unit-free** and lies in $[-1, 1]$. Equivalently, it is the average product of z-scores: $r = \frac{1}{n}\sum_i z_{x,i}\, z_{y,i}$.

With $p$ columns there are $\binom{p}{2}$ distinct pairs — the upper triangle of the matrix. For Auto MPG, $p = 8$ gives 28 pairs.

**Spearman's rank correlation** $\rho$ is Pearson applied to the *ranks* of the data. It captures any monotonic relationship (not just linear) and is robust to outliers: `df.corr(method="spearman")`.

**Multicollinearity**: when features are strongly correlated with *each other*, $X^\top X$ becomes nearly singular and linear-regression coefficients become unstable, sometimes with physically wrong signs.

---

## Worked example: Auto MPG

```python
import numpy as np
import pandas as pd
import seaborn as sns
import matplotlib.pyplot as plt
from ucimlrepo import fetch_ucirepo

auto = fetch_ucirepo(id=9)
df = pd.concat([auto.data.features, auto.data.targets], axis=1)
df_m = df.fillna(df.mean())

corr = df_m.corr()                      # Pearson by default
sns.heatmap(corr, annot=True, fmt=".2f", cmap="coolwarm", linewidths=0.5)
plt.title("Correlation matrix")
plt.show()

# list every pair once (upper triangle), sorted by r
pairs = []
cols = corr.columns
for i in range(len(cols)):
    for j in range(i + 1, len(cols)):
        pairs.append((cols[i], cols[j], corr.iloc[i, j]))
pairs = pd.DataFrame(pairs, columns=["col1", "col2", "r"]).sort_values("r")

print("strong negative:\n", pairs[pairs.r < -0.8])
print("strong positive:\n", pairs[pairs.r > 0.8])
```

To check whether a strong pair is really linear, fit straight-line and quadratic curves and compare their RMSE:

```python
x, y = df_m["weight"].values, df_m["mpg"].values
for deg in (1, 2):
    coeffs = np.polyfit(x, y, deg)
    rmse = np.sqrt(np.mean((y - np.polyval(coeffs, x)) ** 2))
    print(f"degree {deg}: RMSE {rmse:.3f}")
```

---

## In the coursework

![Correlation heatmap of Auto MPG](/ml/auto-mpg-corr-heatmap.png)

Of the 28 pairs, **12 were positive and 16 negative**.

| Strongest positive | $r$ | Strongest negative | $r$ |
|---|---|---|---|
| displacement – cylinders | 0.951 | weight – mpg | −0.832 |
| displacement – weight | 0.933 | displacement – mpg | −0.804 |
| cylinders – weight | 0.896 | cylinders – mpg | −0.775 |
| displacement – horsepower | 0.894 | horsepower – mpg | −0.771 |
| horsepower – weight | 0.861 | horsepower – acceleration | −0.684 |
| cylinders – horsepower | 0.839 | | |

Insights from the analysis:

- The six pairs above 0.8 are all **engine/vehicle size** variables — more cylinders means bigger displacement, more power and more weight. They carry largely *redundant* information.
- A quadratic fit improved RMSE by at most about 7 % for those pairs, so they are predominantly linear. Plots involving `cylinders` look like vertical stripes because it only takes the values 3, 4, 5, 6, 8.
- The two pairs below −0.8 both involve the target `mpg`, and they are clearly **non-linear**: mpg falls steeply for light cars and levels off for heavy ones. For `weight` vs `mpg` the quadratic RMSE was 4.169 versus 4.334 for a line. Physically, fuel *consumption* (1/mpg) is closer to linear in weight.
- The spread of mpg is much larger for light cars (≈ 18–46 mpg) than heavy ones (≈ 10–17 mpg) — the data are **heteroscedastic**.
- Multicollinearity showed up later: plain OLS gave `displacement` a counter-intuitive **positive** coefficient, which Elastic Net shrank and flipped.
- `origin` is a nominal code; its correlations (e.g. −0.61 with displacement) should be read only as "non-US cars tend to be smaller", not as a linear trend.

![Weight vs mpg with linear and quadratic fits](/ml/weight-vs-mpg.png)

---

## Pitfalls

- **Correlation is not causation** — `model_year` correlates with mpg because of changing regulations and technology, not because the calendar improves engines.
- **Pearson misses curves** — always look at the scatter plot. $r = 0$ can hide a perfect U-shape.
- **Outliers** can create or destroy a correlation on their own; check Spearman as well.
- **Correlating category codes** produces numbers that depend on the arbitrary coding.

---

## See also

- [Feature scaling](./05-feature-scaling)
- [Data visualization](./06-data-visualization)
- [Regularization and Ridge](/topics/machine-learning/regression/04-regularization-and-ridge)
- [seaborn heatmaps and pair plots](/languages/python/seaborn/02-heatmaps-and-pairplots)
