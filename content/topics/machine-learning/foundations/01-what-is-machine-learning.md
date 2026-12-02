---
title: "What is machine learning?"
date: 2026-12-02
description: "Supervised versus unsupervised learning, regression versus classification, features, targets, parameters and hyperparameters."
tags: [machine-learning, foundations, supervised-learning]
lang: python
topic: machine-learning
---

# What is machine learning?

Machine learning (ML) is the practice of letting a program **estimate a function from examples** instead of having a human write the rules. You show it inputs together with (usually) the desired outputs, it adjusts internal numbers until its outputs match, and then you use it on inputs it has never seen.

---

## Intuition

A house-price model is a good mental picture. You could try to write rules by hand ("add \$10k per room, subtract \$2k per unit of crime rate…"), but you would be guessing the numbers. ML keeps the *form* of the rule (for example "a weighted sum of the features") and lets an algorithm pick the numbers that best fit hundreds of real sales.

---

## The vocabulary

| Term | Meaning | Boston Housing example |
|---|---|---|
| **Sample / instance** | One row of data | One census tract |
| **Feature** $x_j$ | An input column | `RM` (rooms per dwelling), `LSTAT` (% lower-status population) |
| **Feature matrix** $X$ | All features, shape $n \times p$ | $506 \times 13$ |
| **Target / label** $y$ | The value to predict | `MEDV`, median home value in \$1000s |
| **Model** $\hat{f}$ | A function family with adjustable parameters | $\hat{y} = \beta_0 + \sum_j \beta_j x_j$ |
| **Parameters** | Numbers learned from data | The coefficients $\beta_j$ |
| **Hyperparameters** | Settings chosen *before* training | Ridge strength $\alpha$, tree depth, learning rate |
| **Training** | Searching for parameters that minimise a loss | Ordinary least squares |
| **Generalization** | Performance on unseen data | Test-set $R^2$ |

---

## Kinds of learning

```mermaid
flowchart TD
    ML["Machine learning"] --> S["Supervised<br/>labelled y available"]
    ML --> U["Unsupervised<br/>no labels"]
    S --> R["Regression<br/>y is a number"]
    S --> C["Classification<br/>y is a category"]
    U --> CL["Clustering"]
    U --> DR["Dimensionality reduction"]
```

- **Supervised learning** — each training sample comes with the correct answer. The model learns the mapping $f: X \to y$.
  - **Regression**: $y$ is continuous — house prices, fuel efficiency (`mpg`), disease progression.
  - **Classification**: $y$ is one of a fixed set of classes — iris species, spam / not spam.
- **Unsupervised learning** — there is no $y$; the goal is to discover structure (groups, low-dimensional patterns). The course concentrated on supervised learning, so these notes do too.

---

## Worked example: the same API for regression and classification

```python
from sklearn.datasets import load_diabetes, load_iris
from sklearn.linear_model import LinearRegression, LogisticRegression

# Regression: predict a continuous disease-progression score
X_r, y_r = load_diabetes(return_X_y=True)
reg = LinearRegression().fit(X_r, y_r)
print("regression prediction:", reg.predict(X_r[:1]))

# Classification: predict one of three iris species
X_c, y_c = load_iris(return_X_y=True)
clf = LogisticRegression(max_iter=1000).fit(X_c, y_c)
print("class prediction:", clf.predict(X_c[:1]))
print("class probabilities:", clf.predict_proba(X_c[:1]).round(3))
```

Both models follow the same pattern — `fit(X, y)` learns parameters, `predict(X)` applies them — which is why scikit-learn feels uniform across very different algorithms (see the [estimator API](/languages/python/scikit-learn/01-estimator-api)).

---

## In the coursework

The eight assignments cover the supervised spectrum end to end:

- **Regression**: Boston Housing (linear, Ridge, Lasso, Elastic Net), Auto MPG (linear and Elastic Net on standardized data), California Housing (support vector regression), Diabetes (deep neural network).
- **Classification**: Iris with logistic regression, SVMs, decision trees and ensembles.
- **Data work** that precedes both: exploratory analysis of the Automobile dataset and correlation/normalization of Auto MPG.

---

## Pitfalls

- **Confusing parameters with hyperparameters.** Coefficients are learned by `fit`; $\alpha$, $C$ or `max_depth` must be chosen by *you*, ideally with cross-validation.
- **Treating category codes as numbers.** Iris species stored as 0/1/2 are labels, not quantities — the same is true for features like `origin` in Auto MPG.
- **Assuming more complex is better.** Several experiments in these notes show a simple model matching or beating a sophisticated one on a small dataset.

---

## See also

- [Train, validation and test sets](./02-train-validation-test-split)
- [Bias, variance, underfitting and overfitting](./03-bias-variance-tradeoff)
- [Linear regression (OLS)](/topics/machine-learning/regression/01-linear-regression-ols)
- [Logistic regression](/topics/machine-learning/classification/01-logistic-regression)
