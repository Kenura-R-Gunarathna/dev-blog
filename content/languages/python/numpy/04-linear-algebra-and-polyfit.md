---
title: "NumPy Linear Algebra & Polynomial Fitting"
date: 2026-12-02
description: "Matrix products, solving linear systems, the OLS normal equations with lstsq, Ridge in closed form, and polyfit/polyval curve fitting with RMSE."
tags: [python, numpy, linear-algebra, regression]
lang: python
topic: numpy
---

# NumPy Linear Algebra & Polynomial Fitting

Linear regression is linear algebra. With NumPy you can implement OLS and Ridge in a few lines, which is the best way to understand what `LinearRegression` and `Ridge` are doing.

---

## Matrix products

```python
import numpy as np

A = np.array([[1, 2], [3, 4]])
x = np.array([1, 1])

print(A @ x)          # matrix-vector  -> [3 7]
print(A @ A)          # matrix-matrix
print(A * A)          # element-wise (NOT a matrix product)
print(np.dot(x, x))   # inner product  -> 2
print(np.linalg.norm(x))  # Euclidean length
```

Use `@` for matrix multiplication; `*` is always element-wise.

---

## Solving systems

```python
b = np.array([5, 6])
w = np.linalg.solve(A, b)     # solves A w = b
print(np.allclose(A @ w, b))  # True
```

Prefer `solve` (or `lstsq`) over `np.linalg.inv(A) @ b` — it is faster and numerically more stable.

---

## OLS closed form

For a design matrix $X$ with a column of ones for the intercept, minimising $\lVert y - X\beta\rVert^2$ gives the **normal equations**:

$$X^\top X\,\beta = X^\top y \quad\Rightarrow\quad \hat\beta = (X^\top X)^{-1}X^\top y$$

```python
from sklearn.datasets import fetch_california_housing
from sklearn.linear_model import LinearRegression

X, y = fetch_california_housing(return_X_y=True)
Xb = np.column_stack([np.ones(len(X)), X])        # add intercept column

beta_ne = np.linalg.solve(Xb.T @ Xb, Xb.T @ y)    # normal equations
beta_ls, *_ = np.linalg.lstsq(Xb, y, rcond=None)  # QR/SVD based, more robust

sk = LinearRegression().fit(X, y)
print(np.allclose(beta_ls[1:], sk.coef_), np.isclose(beta_ls[0], sk.intercept_))
```

```text
True True
```

`lstsq` handles rank-deficient or ill-conditioned $X$ (strong multicollinearity), where forming $X^\top X$ squares the condition number.

### Ridge in closed form

Ridge adds $\alpha\lVert\beta\rVert^2$, giving $\hat\beta = (X^\top X + \alpha I)^{-1}X^\top y$. With standardised features and a centred target the intercept is just the mean:

```python
Xs = (X - X.mean(0)) / X.std(0)
yc = y - y.mean()
alpha = 10.0
p = Xs.shape[1]
beta_ridge = np.linalg.solve(Xs.T @ Xs + alpha * np.eye(p), Xs.T @ yc)
```

Adding $\alpha I$ makes the matrix invertible even when $X^\top X$ is singular — the algebraic reason regularisation stabilises collinear problems.

---

## Polynomial fits: `polyfit` / `polyval`

`np.polyfit(x, y, deg)` returns least-squares polynomial coefficients (highest power first). `np.polyval(p, x)` evaluates them. The Auto MPG analysis used them to compare a straight line against a quadratic for every strongly correlated column pair:

```python
import numpy as np
from ucimlrepo import fetch_ucirepo

auto = fetch_ucirepo(id=9)
df = auto.data.features.join(auto.data.targets)
df = df.fillna(df.mean())

x, y = df["weight"].to_numpy(), df["mpg"].to_numpy()

p1 = np.polyfit(x, y, 1)                # [slope, intercept]
p2 = np.polyfit(x, y, 2)                # [a, b, c] for a x^2 + b x + c
rmse1 = np.sqrt(np.mean((y - np.polyval(p1, x)) ** 2))
rmse2 = np.sqrt(np.mean((y - np.polyval(p2, x)) ** 2))
print(f"linear RMSE {rmse1:.3f}, quadratic RMSE {rmse2:.3f}")

x_range = np.linspace(x.min(), x.max(), 100)  # smooth curves for plotting
line  = np.polyval(p1, x_range)
curve = np.polyval(p2, x_range)
```

```text
linear RMSE 4.334, quadratic RMSE 4.169
```

The quadratic wins for `weight` vs `mpg` because the true relation is curved (fuel consumption, roughly $1/\text{mpg}$, grows linearly with weight). For the engine-size pairs (`displacement` vs `cylinders`, etc.) the improvement was small, which says those relations are mostly linear.

The newer object API is `np.polynomial.Polynomial.fit(x, y, 2)`, which also rescales `x` internally for better conditioning.

---

## Other useful routines

| Function | Purpose |
|---|---|
| `np.linalg.eig`, `eigh` | eigen-decomposition (`eigh` for symmetric, e.g. covariance) |
| `np.linalg.svd` | singular value decomposition (PCA, pseudo-inverse) |
| `np.linalg.cond` | condition number — huge values mean multicollinearity |
| `np.corrcoef(a, b)` | Pearson correlation matrix |
| `np.cov(X, rowvar=False)` | covariance matrix of columns |

```python
print(np.corrcoef(x, y)[0, 1].round(3))   # -0.832 for weight vs mpg
```

---

## Pitfalls

- **`inv` then multiply** is slower and less accurate than `solve` / `lstsq`.
- **High-degree `polyfit` on raw large x** (e.g. weights near 5000) becomes ill-conditioned; scale `x` or use `Polynomial.fit`.
- **Forgetting the intercept column** in a hand-rolled OLS forces the fit through the origin.
- **`np.cov` default** treats rows as variables; pass `rowvar=False` for a samples-by-features matrix.

## See also

- [Linear regression (OLS) concepts](/topics/machine-learning/regression/01-linear-regression-ols)
- [Correlation analysis](/topics/machine-learning/data-preparation/04-correlation-analysis)
- [Random numbers & performance](./05-random-and-performance)
