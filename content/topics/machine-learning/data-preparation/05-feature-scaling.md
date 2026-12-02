---
title: "Feature scaling: standardization and normalization"
date: 2026-12-02
description: "Z-score standardization, min-max normalization and robust scaling, which models need them, and how to apply them without data leakage."
tags: [machine-learning, data-preparation, scaling, standardization, normalization]
lang: python
topic: machine-learning
---

# Feature scaling: standardization and normalization

Features measured in pounds (thousands) and features measured in inches or ratios (single digits) cannot be compared directly. Any model that uses distances, dot products, gradients or penalties on coefficient size will be dominated by the large-scale columns unless you rescale them.

---

## The three scalers used in the course

| Method | Formula | Result | Sensitive to outliers? |
|---|---|---|---|
| **Z-score standardization** (`StandardScaler`) | $z = \dfrac{x - \mu}{\sigma}$ | mean 0, std 1 | Somewhat (uses mean and std) |
| **Min-max normalization** (`MinMaxScaler`) | $x' = \dfrac{x - x_{\min} }{x_{\max} - x_{\min} }$ | range $[0, 1]$ | Very (one extreme value squashes everything else) |
| **Robust scaling** (`RobustScaler`) | $x' = \dfrac{x - \text{median} }{\text{IQR} }$ | median 0, IQR 1 | No |

Here $\mu$ and $\sigma$ are the column mean and (population) standard deviation, and the IQR is $Q_3 - Q_1$.

After standardization, a value of $z = 1.09$ means "1.09 standard deviations above the average" — a unit-free statement you can compare across columns.

---

## Which models need scaling?

| Needs scaling | Why |
|---|---|
| Ridge, Lasso, Elastic Net | The penalty $\sum \beta_j^2$ or $\sum \lvert\beta_j\rvert$ would unfairly punish features measured on small scales (they need large coefficients). |
| Logistic regression with regularization | Same reason, plus faster solver convergence. |
| SVM / SVR | Kernels compute distances and dot products. |
| k-NN, k-means, PCA | Distance or variance based. |
| Neural networks | Gradient descent converges much faster on similarly scaled inputs. |

| Does **not** need scaling | Why |
|---|---|
| Decision trees, random forests, gradient boosting | Splits compare one feature against a threshold; monotonic rescaling changes nothing. |
| Plain OLS (for predictions) | Predictions are identical; only coefficient magnitudes change. Standardizing still helps *interpret* coefficients. |

---

## Worked example: fit on train, apply to test

```python
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

scaler = StandardScaler()
X_train_s = scaler.fit_transform(X_train)   # learn mu and sigma from training data only
X_test_s = scaler.transform(X_test)         # reuse the same mu and sigma

print(X_train_s.mean(axis=0).round(3), X_train_s.std(axis=0).round(3))
```

Better still, put the scaler inside a pipeline so cross-validation refits it in every fold:

```python
from sklearn.pipeline import Pipeline
from sklearn.svm import SVR
from sklearn.preprocessing import MinMaxScaler, RobustScaler

for scaler in (None, MinMaxScaler(), RobustScaler(), StandardScaler()):
    steps = [("svr", SVR(kernel="rbf", C=1.0))]
    if scaler is not None:
        steps.insert(0, ("scaler", scaler))
    model = Pipeline(steps).fit(X_train[:2500], y_train[:2500])
    print(type(scaler).__name__, round(model.score(X_test, y_test), 4))
```

---

## In the coursework

**Auto MPG (standardization for interpretable regression)**. Every column of the mean-imputed frame was z-scored. The first car (a 1970 Chevrolet Chevelle) ended up with displacement $+1.09\sigma$ and mpg $-0.71\sigma$ — typical of early-70s American V8s. Because inputs and target were standardized, the linear-regression coefficients became directly comparable: `weight` (−0.73) dominated, followed by `model_year` (+0.38).

**Boston Housing (regularization)**. Features were standardized with statistics from the training split only before Ridge, Lasso and Elastic Net, so the penalty treats all 13 predictors fairly.

**California Housing (SVR)**. The raw features differ by four orders of magnitude (`Population` up to 35,682 versus `MedInc` up to 15) and have extreme outliers (`AveOccup` max 1,243 vs median 2.8). On a 2,500-sample training subset with an RBF SVR:

| Scaling | Test RMSE | Test $R^2$ |
|---|---|---|
| None | 1.1623 | −0.031 |
| Min-max | 0.6338 | 0.694 |
| Robust (IQR) | 0.6297 | 0.697 |
| **Standard (z-score)** | **0.5915** | **0.733** |

Without scaling the SVR was worse than predicting the mean. Min-max was hurt by outliers that compress most values into a narrow band. The tuned, standardized RBF SVR trained on the full training set later reached RMSE 0.5757 and $R^2 = 0.747$.

**Iris (logistic regression)**. The scaler itself was a hyperparameter in the grid search; StandardScaler and RobustScaler tied for the best CV accuracy.

---

## Pitfalls

- **Fitting the scaler on all data** (leakage). Always `fit` on training data.
- **Scaling the target and forgetting to invert** — predictions come back in standardized units; use `scaler.inverse_transform` or `TransformedTargetRegressor`. (Conversely, *not* scaling a large target hurt the tanh/SGD network in the [DNN case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study).)
- **Scaling one-hot columns** is harmless for most models but destroys their 0/1 readability.
- **"Normalization" is ambiguous** — some texts mean min-max, some mean z-score, some mean scaling each *row* to unit length. Say which one.

---

## See also

- [Correlation analysis](./04-correlation-analysis)
- [Regularization and Ridge](/topics/machine-learning/regression/04-regularization-and-ridge)
- [Support vector regression](/topics/machine-learning/kernel-methods/03-support-vector-regression)
- [scikit-learn preprocessing](/languages/python/scikit-learn/02-preprocessing)
