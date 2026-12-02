---
title: "NumPy Broadcasting & Vectorisation"
date: 2026-12-02
description: "Universal functions, axis reductions, broadcasting rules and how to replace Python loops with whole-array expressions for metrics and scaling."
tags: [python, numpy, broadcasting, vectorisation]
lang: python
topic: numpy
---

# NumPy Broadcasting & Vectorisation

**Vectorisation** means writing maths on whole arrays (`y - y_hat`) instead of looping over elements. **Broadcasting** is the rule set that lets arrays of different shapes combine, e.g. subtracting a per-column mean `(n_features,)` from a matrix `(n_samples, n_features)`.

---

## Universal functions (ufuncs)

```python
import numpy as np

z = np.linspace(-5, 5, 500)
loss_y1 = np.log(1 + np.exp(-z))   # cross-entropy loss when y = 1
loss_y0 = np.log(1 + np.exp(z))    # when y = 0
print(np.log(2).round(3))          # both curves meet here: 0.693
```

Every arithmetic operator and functions like `np.exp`, `np.log`, `np.sqrt`, `np.abs`, `np.tanh`, `np.maximum` act element-wise in compiled code.

```python
relu = np.maximum(0, z)
tanh = np.tanh(z)
softmax = lambda v: np.exp(v - v.max()) / np.exp(v - v.max()).sum()
print(softmax(np.array([2.0, 1.0, 0.1])).round(3))   # [0.659 0.242 0.099]
```

Subtracting `v.max()` before `exp` is the standard trick to avoid overflow — mathematically identical, numerically safe.

---

## Reductions along an axis

```python
X = np.array([[1.0, 200.0],
              [2.0, 400.0],
              [3.0, 600.0]])

print(X.mean(axis=0))   # per column  -> [  2. 400.]
print(X.mean(axis=1))   # per row
print(X.std(axis=0))    # population std (ddof=0)
print(X.std(axis=0, ddof=1))  # sample std, like pandas .std()
```

`axis=0` collapses the rows (you get one value per column). Note `np.std` defaults to the **population** formula ($\div n$) while pandas defaults to the **sample** formula ($\div (n-1)$).

---

## Metrics without loops

$$\text{MSE} = \frac{1}{n}\sum_{i=1}^{n}(y_i - \hat y_i)^2 \qquad R^2 = 1 - \frac{\sum (y_i-\hat y_i)^2}{\sum (y_i-\bar y)^2}$$

```python
def mse(y, y_hat):
    return np.mean((y - y_hat) ** 2)

def r2(y, y_hat):
    ss_res = np.sum((y - y_hat) ** 2)
    ss_tot = np.sum((y - y.mean()) ** 2)
    return 1 - ss_res / ss_tot

y     = np.array([24.0, 21.6, 34.7, 33.4, 36.2])
y_hat = np.array([25.1, 22.0, 30.9, 29.8, 31.0])
print(round(mse(y, y_hat), 3), round(np.sqrt(mse(y, y_hat)), 3), round(r2(y, y_hat), 3))
```

These match `sklearn.metrics.mean_squared_error` and `r2_score`. In the coursework RMSE was always `np.sqrt(mse)`.

---

## Broadcasting rules

Shapes are compared **from the right**. Two dimensions are compatible when they are equal or one of them is 1; missing leading dimensions count as 1.

| A shape | B shape | Result |
|---|---|---|
| `(398, 8)` | `(8,)` | `(398, 8)` — B repeated for every row |
| `(398, 8)` | `(398, 1)` | `(398, 8)` — B repeated across columns |
| `(5,)` | `(5, 1)` | `(5, 5)` — often an accident! |
| `(3, 4)` | `(3,)` | error — 4 vs 3 |

### Z-score standardisation by hand

$$z = \frac{x - \mu}{\sigma}$$

```python
rng = np.random.default_rng(0)
X = rng.normal(loc=[3000, 100], scale=[850, 38], size=(398, 2))  # weight, horsepower-like scales

mu    = X.mean(axis=0)          # shape (2,)
sigma = X.std(axis=0)           # population std, like StandardScaler
Z = (X - mu) / sigma            # (398, 2) - (2,) broadcasts per column

print(Z.mean(axis=0).round(6), Z.std(axis=0).round(6))
```

```text
[ 0. -0.] [1. 1.]
```

That is all `StandardScaler` does; the important part in ML is that `mu` and `sigma` come from the **training split only**.

### Pairwise differences (outer operations)

```python
a = np.array([1, 2, 3])
diff = a[:, None] - a[None, :]   # (3,1) - (1,3) -> (3,3)
```

`None` (or `np.newaxis`) inserts an axis of length 1 — the basis of distance matrices and RBF kernels: `np.exp(-gamma * ((A[:, None, :] - B[None, :, :]) ** 2).sum(-1))`.

---

## Replacing loops

```python
# slow: Python loop
out = [1 / (1 + np.exp(-v)) for v in z]
# fast: one vectorised call
out = 1 / (1 + np.exp(-z))

# conditional logic: np.where instead of if/else
labels = np.where(out >= 0.5, 1, 0)   # threshold sigmoid at 0.5
```

`np.where(cond, a, b)` is the vectorised `if`. For several branches use `np.select`.

---

## Pitfalls

- **Silent broadcasting** — `y_test - y_pred` where one is `(n,)` and the other `(n, 1)` gives an `(n, n)` matrix and a meaningless "MSE". Flatten first.
- **Overflow in `np.exp`** for large inputs; use `np.logaddexp(0, -z)` for $\ln(1+e^{-z})$ or subtract the max for softmax.
- **ddof mismatch** between NumPy (`0`) and pandas (`1`) when you compare standard deviations.

## See also

- [Linear algebra & polyfit](./04-linear-algebra-and-polyfit)
- [Feature scaling concepts](/topics/machine-learning/data-preparation/05-feature-scaling)
- [Logistic regression concepts](/topics/machine-learning/classification/01-logistic-regression)
