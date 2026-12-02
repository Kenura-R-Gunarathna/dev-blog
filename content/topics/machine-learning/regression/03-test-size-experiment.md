---
title: "Effect of test size on error"
date: 2026-12-02
description: "An experiment varying test_size from 0.1 to 0.9 on Boston Housing to show sample starvation, optimistic small test sets and the stable middle ground."
tags: [machine-learning, regression, data-splitting, experiment]
lang: python
topic: machine-learning
---

# Effect of test size on error

How much data should you hold back for testing? Too little and the test score is noisy; too much and the model is starved of training data. Sweeping `test_size` makes the trade-off visible.

---

## Intuition

Two forces act in opposite directions as the test fraction grows:

1. **Less training data** → noisier parameter estimates → higher variance → worse generalization.
2. **More test data** → a more reliable (less noisy) estimate of that generalization.

With a small test set the *estimate* is unreliable; with a small training set the *model* is unreliable.

For OLS the variance of each coefficient scales roughly like $\sigma^2 / n_\text{train}$, so with $p = 13$ features and only ~50 training rows the coefficients become noticeably unstable.

---

## Worked example

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

def evaluate(split):
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=split, random_state=42)
    m = LinearRegression().fit(X_tr, y_tr)
    return {
        "MSE (Train)": mean_squared_error(y_tr, m.predict(X_tr)),
        "MSE (Test)": mean_squared_error(y_te, m.predict(X_te)),
        "R2 (Train)": r2_score(y_tr, m.predict(X_tr)),
        "R2 (Test)": r2_score(y_te, m.predict(X_te)),
    }

splits = [round(s, 1) for s in np.arange(0.1, 1.0, 0.1)]
results = pd.DataFrame({s: evaluate(s) for s in splits}).T
print(results.round(3))

results[["MSE (Train)", "MSE (Test)"]].plot(marker="o")
plt.xlabel("test_size"); plt.ylabel("MSE"); plt.grid(True, linestyle=":")
plt.show()
```

---

## In the coursework

| `test_size` | MSE train | MSE test | $R^2$ train | $R^2$ test |
|---|---|---|---|---|
| 0.1 | 22.74 | **15.00** | 0.738 | 0.760 |
| 0.2 | 21.64 | 24.29 | 0.751 | 0.669 |
| 0.3 | 22.55 | 21.52 | 0.743 | 0.711 |
| 0.4 | 22.56 | 21.83 | 0.747 | 0.713 |
| 0.5 | 19.98 | 25.18 | 0.772 | 0.690 |
| 0.6 | 20.89 | 24.25 | 0.763 | 0.703 |
| 0.7 | 19.45 | 25.69 | 0.759 | 0.701 |
| 0.8 | 19.54 | 25.56 | 0.728 | 0.708 |
| 0.9 | 19.86 | **28.01** | 0.701 | 0.676 |

![MSE vs test size](/ml/mse-vs-test-size.png)

Insights:

- **Sample starvation at 0.7–0.9.** At `test_size = 0.9` only ~50 rows remain for training. Training MSE *falls* (it is easy to fit few points) while test MSE rises to 28.0 — the beginning of overfitting through high parameter variance.
- **Optimistic estimate at 0.1.** The 51-sample test set happened to be easy, giving an unusually low MSE of 15.0. That is luck, not better learning.
- **Stable middle.** Between about 0.2 and 0.4 the train and test errors stay close (≈ 21–24), which is the sensible range for a dataset of this size.
- The curves are jagged because each point uses one random split; averaging several seeds or using cross-validation would smooth them.

These conclusions are specific to this dataset and a linear model; a more flexible model would suffer from small training sets even sooner.

---

## Pitfalls

- **Reading too much into one seed.** Repeat with several `random_state` values or use cross-validation.
- **Picking the split that gives the best test score** — that is tuning on the test set.
- **Ignoring absolute sizes.** A 20 % test set is 4,128 samples for California Housing but only 30 for Iris.

---

## See also

- [Train, validation and test sets](/topics/machine-learning/foundations/02-train-validation-test-split)
- [Cross-validation and tuning](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [Bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff)
