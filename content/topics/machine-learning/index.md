---
title: "Machine Learning & Neural Computation"
date: 2026-12-02
description: "A structured path through classical machine learning and neural networks: foundations, data preparation, regression, classification, kernel methods, tree ensembles and deep neural networks, each explained with maths and scikit-learn / Keras code."
tags: [machine-learning, python, scikit-learn, theory, neural-networks]
lang: python
topic: machine-learning
---

# Machine Learning & Neural Computation

These notes turn a full university course on machine learning into a reference you can actually reuse. Every page explains **one concept** in the same order:

1. **Intuition** — what problem the idea solves, in plain words.
2. **Maths** — the definitions and, where it matters, the derivation.
3. **Worked example** — runnable Python (NumPy, pandas, scikit-learn, Keras).
4. **In the coursework** — what happened when the idea was applied to a real dataset, with the actual numbers.
5. **Pitfalls** and **See also**.

The library mechanics (how `GridSearchCV`, `Pipeline`, `pd.get_dummies` or `keras.Sequential` work) live separately under [Python libraries](#libraries-used), so these pages can stay focused on the *ideas*.

---

## Concept map

```mermaid
flowchart TD
    F["Foundations<br/>splits, bias-variance,<br/>CV, loss, gradient descent"]
    D["Data preparation<br/>EDA, missing values,<br/>encoding, correlation, scaling"]
    R["Regression<br/>OLS, metrics,<br/>Ridge, Lasso, Elastic Net"]
    C["Classification<br/>logistic regression,<br/>cross-entropy, confusion matrix"]
    K["Kernel methods<br/>SVM, kernel trick, SVR"]
    T["Trees and ensembles<br/>decision tree, random forest,<br/>AdaBoost, gradient boosting"]
    N["Neural networks<br/>neurons, backprop,<br/>optimizers, DNNs"]

    F --> D
    D --> R
    R --> C
    C --> K
    C --> T
    R --> N
    C --> N
    F -. "bias-variance" .-> T
    F -. "gradient descent" .-> N
    R -. "regularization" .-> K
```

---

## Learning path

| Step | Section | What you will be able to do |
|---|---|---|
| 1 | [Foundations](/topics/machine-learning/foundations/) | Split data honestly, recognise under/overfitting, tune with cross-validation, understand loss functions and gradient descent. |
| 2 | [Data preparation](/topics/machine-learning/data-preparation/) | Explore a raw dataset, deal with missing values and duplicates, one-hot encode categories, read a correlation heatmap, standardize features. |
| 3 | [Regression](/topics/machine-learning/regression/) | Fit and evaluate linear regression, then control it with Ridge, Lasso and Elastic Net. |
| 4 | [Classification](/topics/machine-learning/classification/) | Build logistic regression classifiers, compute precision/recall/F1 from a confusion matrix, extend binary models to many classes. |
| 5 | [Kernel methods](/topics/machine-learning/kernel-methods/) | Use maximum-margin SVMs and kernels for non-linear classification and regression. |
| 6 | [Trees and ensembles](/topics/machine-learning/trees-and-ensembles/) | Read a decision tree, and compare bagging (random forest) with boosting (AdaBoost, gradient boosting). |
| 7 | [Neural networks](/topics/machine-learning/neural-networks/) | Explain forward and backward propagation, choose activations, optimizers, epochs and batch size, and diagnose a network that fails to learn. |

---

## The typical supervised-learning workflow

Almost every experiment in these notes follows the same skeleton:

```mermaid
flowchart LR
    A["Load data"] --> B["Explore and clean"]
    B --> C["Split train and test"]
    C --> D["Fit scaler on train only"]
    D --> E["Fit model"]
    E --> F["Tune with CV on train"]
    F --> G["Evaluate once on test"]
    G --> H["Interpret and report"]
```

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split, GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=42
)

pipe = Pipeline([("scaler", StandardScaler()),
                 ("clf", LogisticRegression(max_iter=5000))])
grid = GridSearchCV(pipe, {"clf__C": [0.01, 0.1, 1, 10, 100]}, cv=5)
grid.fit(X_train, y_train)

print(grid.best_params_)
print(classification_report(y_test, grid.predict(X_test)))
```

---

## Datasets used throughout

| Dataset | Task | Size | Where it appears |
|---|---|---|---|
| Boston Housing (CMU StatLib copy) | Regression, target `MEDV` | 506 × 13 | Linear and regularized regression, cross-validation |
| Automobile (UCI, 1985 imports) | EDA | 208 × 26 | Missing values, duplicates, one-hot encoding, statistics |
| Auto MPG (UCI id 9) | Regression, target `mpg` | 398 × 7 | Correlation, scaling, Elastic Net tuning, residuals |
| Iris | 3-class classification | 150 × 4 | Logistic regression, SVM, trees and ensembles |
| California Housing | Regression | 20,640 × 8 | Support vector regression, scaling comparison |
| Diabetes (scikit-learn) | Regression | 442 × 10 | Deep neural network regression |

---

## Libraries used

| Library | Role in the course |
|---|---|
| [NumPy](/languages/python/numpy/) | Arrays, vectorised maths, `polyfit`, sigmoid and loss curves |
| [pandas](/languages/python/pandas/) | Loading, cleaning, encoding, summary statistics, result tables |
| [Matplotlib](/languages/python/matplotlib/) | Every plot: scatter, line, histogram, bar, heatmap, tree drawings |
| [seaborn](/languages/python/seaborn/) | Correlation heatmaps, pair plots, residual histograms, box plots |
| [scikit-learn](/languages/python/scikit-learn/) | Models, preprocessing, pipelines, cross-validation, metrics |
| [TensorFlow / Keras](/languages/python/tensorflow/) | Deep neural networks |
| [Dataset loaders](/languages/python/dataset-loaders/) | `sklearn.datasets`, `ucimlrepo`, `kagglehub` |

The coursework itself is summarised on the [course hub page](/projects/ml-neural-computation-coursework/).
