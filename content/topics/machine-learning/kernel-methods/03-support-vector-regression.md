---
title: "Support vector regression"
date: 2026-12-02
description: "The epsilon-insensitive tube behind SVR, its hyperparameters, why it needs standardized inputs, and the California Housing results."
tags: [machine-learning, svr, regression, kernel-methods]
lang: python
topic: machine-learning
---

# Support vector regression

Support vector regression (SVR) turns the margin idea around: instead of keeping points *outside* a margin, it tries to fit as many points as possible *inside* a tube of width $\varepsilon$ around the prediction, while keeping the function as flat as possible.

---

## The maths

Errors smaller than $\varepsilon$ are free; larger ones cost linearly (the **$\varepsilon$-insensitive loss**):

$$
L_\varepsilon(y, f(\mathbf{x})) = \max\big(0,\ \lvert y - f(\mathbf{x})\rvert - \varepsilon\big)
$$

The primal problem, with slack above ($\xi_i$) and below ($\xi_i^*$) the tube:

$$
\min_{\mathbf{w}, b, \xi, \xi^*}\ \frac{1}{2}\lVert\mathbf{w}\rVert^2 + C\sum_i(\xi_i + \xi_i^*)
\quad\text{s.t.}\quad
\begin{cases}
y_i - f(\mathbf{x}_i) \le \varepsilon + \xi_i \\
f(\mathbf{x}_i) - y_i \le \varepsilon + \xi_i^* \\
\xi_i, \xi_i^* \ge 0
\end{cases}
$$

Only points **on or outside** the tube become support vectors. As with classification, the dual uses only dot products, so any kernel can be plugged in:

$$
f(\mathbf{x}) = \sum_i (\alpha_i - \alpha_i^*)\,K(\mathbf{x}_i, \mathbf{x}) + b
$$

| Hyperparameter | Effect |
|---|---|
| `C` | Penalty for points outside the tube; large → follow the data closely |
| `epsilon` | Tube half-width (default 0.1, in target units); larger → fewer support vectors, smoother fit |
| `kernel`, `gamma`, `degree` | As for SVC |

---

## Is standardization required? Yes.

The RBF kernel depends on $\lVert\mathbf{x} - \mathbf{x}'\rVert^2$. If one feature spans tens of thousands while another spans single digits, the distance — and therefore every kernel value — is determined almost entirely by the large one. A fixed `epsilon` and `gamma` also only make sense on a known scale.

---

## Worked example

```python
from sklearn.datasets import fetch_california_housing
from sklearn.model_selection import train_test_split, GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from sklearn.metrics import root_mean_squared_error, r2_score

X, y = fetch_california_housing(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

pipe = Pipeline([("scaler", StandardScaler()), ("svr", SVR())])
param_grid = [
    {"svr__kernel": ["rbf"], "svr__C": [1, 10, 50], "svr__gamma": ["scale", 0.1, 0.5]},
    {"svr__kernel": ["linear"], "svr__C": [0.1, 1.0]},
    {"svr__kernel": ["poly"], "svr__C": [1, 10], "svr__degree": [2, 3]},
    {"svr__kernel": ["sigmoid"], "svr__C": [0.1, 1.0]},
]
search = GridSearchCV(pipe, param_grid, cv=3, scoring="neg_root_mean_squared_error")
search.fit(X_train[:2500], y_train[:2500])          # SVR is O(n^2)+: tune on a subset
print(search.best_params_, -search.best_score_)

final = Pipeline([("scaler", StandardScaler()),
                  ("svr", SVR(kernel="rbf", C=10.0, gamma=0.1))]).fit(X_train, y_train)
y_pred = final.predict(X_test)
print(root_mean_squared_error(y_test, y_pred), r2_score(y_test, y_pred))
```

---

## In the coursework

California Housing: 20,640 block groups, 8 numeric features (median income, house age, average rooms and bedrooms, population, average occupancy, latitude, longitude), target = median house value in \$100k. No missing values, but extreme skew — `AveOccup` reaches 1,243 against a median of 2.8, `AveRooms` 141.9 against 5.2.

**Scaling comparison** (RBF SVR, $C = 1$, trained on 2,500 samples): raw features gave $R^2 = -0.03$ (worse than predicting the mean), min-max 0.694, robust 0.697, standard 0.733.

**Kernel comparison** (3-fold CV on a 2,500-sample subset, then the full training set):

| Kernel | Best parameters | CV RMSE | Test RMSE |
|---|---|---|---|
| **rbf** | $C = 10$, $\gamma = 0.1$ | **0.580** | **0.576** |
| poly | $C = 10$, degree 2 | 0.654 | 0.648 |
| linear | $C = 1$ | 0.729 | 0.723 |
| sigmoid | $C = 1$ | 0.892 | 0.888 |

**Final model**, retrained on all 16,512 training rows: **RMSE 0.5757** (≈ \$57.6k typical error) and **$R^2 = 0.747$** on 4,128 test rows. The non-linear interaction of location and income is why RBF wins so clearly.

![California SVR predictions vs actual](/ml/california-svr-predictions.png)

The scatter hugs the diagonal, but a vertical band at the \$500k cap is under-predicted — the target was censored at that value in the census data (the same ceiling effect seen with Boston at \$50k).

---

## Pitfalls

- **Training time** — kernel SVR scales roughly between $O(n^2)$ and $O(n^3)$; tune on a subsample and refit once, or use `LinearSVR` / kernel approximation.
- **`epsilon` units** — it is in target units; a target in dollars needs a very different value from one in \$100k.
- **No scaling** → useless model, as the $R^2 = -0.03$ result showed.
- **Capped targets** distort both training and evaluation.

---

## See also

- [The kernel trick and kernels](./02-kernel-trick-and-kernels)
- [Feature scaling](/topics/machine-learning/data-preparation/05-feature-scaling)
- [Regression metrics](/topics/machine-learning/regression/02-regression-metrics)
- [scikit-learn support vector machines](/languages/python/scikit-learn/06-support-vector-machines)
