---
title: "Regression"
date: 2026-12-02
description: "Linear regression from the closed-form OLS solution to regularized Ridge, Lasso and Elastic Net models, with metrics, split-size experiments and residual diagnostics."
tags: [machine-learning, regression, linear-regression, regularization]
lang: python
topic: machine-learning
---

# Regression

Regression predicts a **continuous** target. The course built it up in layers: a plain least-squares line, honest evaluation, then penalties that tame the coefficients.

```mermaid
flowchart TD
    A["Linear regression - OLS"] --> B["Metrics - MSE, RMSE, MAE, R2"]
    B --> C["Effect of test size"]
    A --> D["Regularization and Ridge - L2"]
    D --> E["Lasso - L1"]
    D --> F["Elastic Net - L1 plus L2"]
    E --> F
    B --> G["Residual analysis"]
```

| # | Page | Dataset |
|---|---|---|
| 1 | [Linear regression and the OLS closed form](./01-linear-regression-ols) | Boston Housing |
| 2 | [Regression metrics](./02-regression-metrics) | Boston Housing |
| 3 | [Effect of test size](./03-test-size-experiment) | Boston Housing |
| 4 | [Regularization and Ridge regression](./04-regularization-and-ridge) | Boston Housing |
| 5 | [Lasso regression](./05-lasso-regression) | Boston Housing |
| 6 | [Elastic Net](./06-elastic-net) | Boston Housing, Auto MPG |
| 7 | [Residual analysis](./07-residual-analysis) | Auto MPG |

Non-linear regressors appear later: [support vector regression](/topics/machine-learning/kernel-methods/03-support-vector-regression) and the [DNN regression case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study).

Next section: [Classification](/topics/machine-learning/classification/).
