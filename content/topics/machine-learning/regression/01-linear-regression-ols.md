---
title: "Linear regression and the OLS closed form"
date: 2026-12-02
description: "The linear model, the least-squares objective, the derivation of the normal equations, and fitting Boston Housing with scikit-learn and NumPy."
tags: [machine-learning, regression, linear-regression, ols]
lang: python
topic: machine-learning
---

# Linear regression and the OLS closed form

Linear regression models the target as a weighted sum of the features plus an intercept. Ordinary least squares (OLS) chooses the weights that make the squared prediction errors as small as possible — and, unusually in ML, it has an exact formula.

---

## Intuition

In one dimension it is the best-fit straight line through a scatter plot. In $p$ dimensions it is the best-fit **hyperplane**. Each coefficient $\beta_j$ says: "holding the other features fixed, increasing $x_j$ by one unit changes the prediction by $\beta_j$".

---

## The model

$$
\hat{y} = \beta_0 + \beta_1 x_1 + \dots + \beta_p x_p = \mathbf{x}^\top \boldsymbol{\beta}
$$

where a leading 1 is appended to $\mathbf{x}$ so that $\beta_0$ is part of $\boldsymbol{\beta}$. For all $n$ samples at once, with design matrix $X \in \mathbb{R}^{n \times (p+1)}$:

$$
\hat{\mathbf{y} } = X\boldsymbol{\beta}
$$

## The objective

OLS minimises the residual sum of squares:

$$
\text{RSS}(\boldsymbol{\beta}) = \sum_{i=1}^{n} (y_i - \mathbf{x}_i^\top\boldsymbol{\beta})^2 = (\mathbf{y} - X\boldsymbol{\beta})^\top(\mathbf{y} - X\boldsymbol{\beta})
$$

## Derivation of the normal equations

Expand the quadratic form:

$$
\text{RSS} = \mathbf{y}^\top\mathbf{y} - 2\boldsymbol{\beta}^\top X^\top\mathbf{y} + \boldsymbol{\beta}^\top X^\top X \boldsymbol{\beta}
$$

Take the gradient with respect to $\boldsymbol{\beta}$ and set it to zero:

$$
\nabla_{\boldsymbol{\beta} }\,\text{RSS} = -2X^\top\mathbf{y} + 2X^\top X\boldsymbol{\beta} = \mathbf{0}
\quad\Longrightarrow\quad
X^\top X\,\boldsymbol{\beta} = X^\top \mathbf{y}
$$

If $X^\top X$ is invertible:

$$
\boxed{\hat{\boldsymbol{\beta} } = (X^\top X)^{-1} X^\top \mathbf{y} }
$$

The Hessian $2X^\top X$ is positive semi-definite, so this stationary point is the global minimum. In practice libraries solve the system with a QR or SVD decomposition (`np.linalg.lstsq`) rather than forming the inverse, which is numerically safer.

**When does it break?** If features are perfectly collinear or $p > n$, $X^\top X$ is singular and there is no unique solution; if they are *nearly* collinear, the solution exists but is unstable. That is what [regularization](./04-regularization-and-ridge) fixes.

---

## Worked example: Boston Housing

The `load_boston` loader was removed from scikit-learn, so the course read the original StatLib file, which stores each record over two lines:

```python
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_squared_error, r2_score

raw = pd.read_csv("http://lib.stat.cmu.edu/datasets/boston",
                  sep=r"\s+", skiprows=22, header=None)
data = np.hstack([raw.values[::2, :], raw.values[1::2, :2]])
target = raw.values[1::2, 2]
names = ["CRIM", "ZN", "INDUS", "CHAS", "NOX", "RM", "AGE",
         "DIS", "RAD", "TAX", "PTRATIO", "B", "LSTAT"]
X = pd.DataFrame(data, columns=names)
y = pd.Series(target, name="MEDV")

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.33, random_state=42)

model = LinearRegression().fit(X_train, y_train)
y_pred = model.predict(X_test)
print(f"MSE {mean_squared_error(y_test, y_pred):.3f}  R2 {r2_score(y_test, y_pred):.3f}")
```

```text
MSE 20.724  R2 0.726
```

The same coefficients from the closed form:

```python
Xb = np.c_[np.ones(len(X_train)), X_train.values]
beta, *_ = np.linalg.lstsq(Xb, y_train.values, rcond=None)
print(np.allclose(beta[0], model.intercept_), np.allclose(beta[1:], model.coef_))
```

---

## In the coursework

The Boston Housing data have 506 census tracts, 13 predictors (crime rate, zoning, industry share, river dummy, NOX, rooms, age, distance to employment centres, highway access, tax, pupil–teacher ratio, a demographic index and % lower-status population) and the target `MEDV`, median home value in \$1000s. The dataset is now deprecated in scikit-learn because of ethical concerns about the `B` variable; it is used here purely as a historical teaching benchmark.

- With a 67/33 split (339 train, 167 test) the model reached **test MSE 20.72** (RMSE ≈ 4.55, i.e. about \$4.5k) and **$R^2 = 0.726$**.
- Training MSE was ≈ 22.1, *higher* than test MSE → no overfitting. The persistent error points to mild **underfitting**: a strictly linear model cannot capture non-linear socio-economic effects.
- Predictions are systematically too low at the \$50k ceiling, an artefact of capped census values.
- With standardized features, the largest OLS coefficients were `LSTAT` (−3.61), `RM` (+3.15) and `DIS` (−3.08).

---

## Pitfalls

- **Interpreting raw coefficients** across features on different scales — standardize first if you want to compare importance.
- **Extrapolating** beyond the training range (or past a capped target).
- **Assuming linearity** without looking at residuals.
- **Multicollinearity** inflates coefficient variance and can flip signs (see Auto MPG's `displacement`).

---

## See also

- [Regression metrics](./02-regression-metrics)
- [Regularization and Ridge regression](./04-regularization-and-ridge)
- [Gradient descent](/topics/machine-learning/foundations/06-gradient-descent)
- [NumPy linear algebra and polyfit](/languages/python/numpy/04-linear-algebra-and-polyfit)
- [scikit-learn linear models](/languages/python/scikit-learn/05-linear-models)
