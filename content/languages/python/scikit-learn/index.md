---
title: "scikit-learn: Getting Started & Installation"
date: 2026-12-02
description: "What scikit-learn is, how to install it with uv or pixi, how to verify the install, and a basics-to-advanced learning path grounded in real coursework experiments."
tags: [python, scikit-learn, machine-learning, setup]
lang: python
topic: scikit-learn
---

# scikit-learn: Getting Started & Installation

**scikit-learn** (imported as `sklearn`) is the standard Python library for classical machine learning. It gives every algorithm, from linear regression to random forests and support vector machines, the **same small interface** (`fit`, `predict`, `transform`, `score`). That shared interface is what makes pipelines, cross-validation and grid search work with any model.

| Property | Value |
|---|---|
| **Import name** | `sklearn` |
| **Built on** | NumPy, SciPy, joblib, threadpoolctl |
| **Input format** | NumPy arrays or pandas DataFrames, shape `(n_samples, n_features)` |
| **Covers** | preprocessing, linear models, SVMs, trees and ensembles, model selection, metrics, built-in datasets |
| **Not for** | deep learning on GPUs (use [TensorFlow/Keras](/languages/python/tensorflow/)) |

---

## Install

::: code-group

```bash [uv (project)]
uv init ml-course && cd ml-course
uv add scikit-learn pandas matplotlib
```

```bash [uv (one-off script)]
uv run --with scikit-learn --with pandas python train.py
```

```bash [pixi (conda-forge)]
pixi init ml-course && cd ml-course
pixi add scikit-learn numpy pandas matplotlib jupyterlab
pixi run jupyter lab
```

:::

The coursework used a pixi workspace with `numpy`, `pandas`, `matplotlib`, `scikit-learn` and `jupyterlab` from conda-forge. pixi is handy when you want JupyterLab and compiled scientific libraries pinned together in one lock file.

## Verify

```python
import sklearn
from sklearn.datasets import load_iris
from sklearn.linear_model import LogisticRegression

print(sklearn.__version__)
X, y = load_iris(return_X_y=True)
model = LogisticRegression(max_iter=1000).fit(X, y)
print("train accuracy:", round(model.score(X, y), 3))
```

`sklearn.show_versions()` prints the full dependency report (useful in bug reports).

---

## Learning path

```mermaid
flowchart LR
    A[Estimator API] --> B[Preprocessing]
    B --> C[Pipelines and ColumnTransformer]
    C --> D[Model selection and GridSearchCV]
    D --> E[Linear models]
    D --> F[SVMs]
    D --> G[Trees and ensembles]
    E --> H[Metrics]
    F --> H
    G --> H
    H --> I[Advanced patterns]
```

1. [The estimator API](/languages/python/scikit-learn/01-estimator-api): `fit`, `predict`, `score`, learned attributes ending in `_`.
2. [Preprocessing](/languages/python/scikit-learn/02-preprocessing): `StandardScaler`, `MinMaxScaler`, `RobustScaler`, `OneHotEncoder`.
3. [Pipelines and ColumnTransformer](/languages/python/scikit-learn/03-pipelines-and-column-transformer): leak-free preprocessing.
4. [Model selection](/languages/python/scikit-learn/04-model-selection): `train_test_split`, `KFold`, `cross_validate`, `GridSearchCV`.
5. [Linear models](/languages/python/scikit-learn/05-linear-models): `LinearRegression`, `Ridge`, `Lasso`, `ElasticNet`, `LogisticRegression`.
6. [Support vector machines](/languages/python/scikit-learn/06-support-vector-machines): `SVC`, `SVR`.
7. [Trees and ensembles](/languages/python/scikit-learn/07-trees-and-ensembles): decision trees, AdaBoost, gradient boosting, random forest.
8. [Metrics](/languages/python/scikit-learn/08-metrics): regression errors, confusion matrix, classification report.
9. [Advanced patterns](/languages/python/scikit-learn/09-advanced-patterns): `clone`, `OneVsRestClassifier`, `f_classif`, custom transformers, warnings.

---

## Where it was used in the coursework

| Assignment | scikit-learn pieces |
|---|---|
| Linear regression (Boston) | `train_test_split`, `LinearRegression`, `mean_squared_error`, `r2_score` |
| Regularized regression | `StandardScaler`, `Ridge`, `Lasso`, `ElasticNet`, `KFold`, `cross_validate`, `make_pipeline` |
| Correlation and normalization (Auto MPG) | `StandardScaler`, `ElasticNet`, `GridSearchCV` |
| Logistic regression (iris) | `Pipeline`, `LogisticRegression`, `OneVsRestClassifier`, `ColumnTransformer`, `OneHotEncoder`, `f_classif` |
| Trees and ensembles (iris) | `DecisionTreeClassifier`, `plot_tree`, `AdaBoostClassifier`, `GradientBoostingClassifier`, `RandomForestClassifier` |
| Kernel methods | `SVC`, `SVR`, `fetch_california_housing`, `root_mean_squared_error` |
| DNN | `load_diabetes`, `train_test_split`, `StandardScaler` feeding a Keras model |

The full write-up is on the [coursework hub](/projects/ml-neural-computation-coursework/), and the theory is in [Machine Learning topics](/topics/machine-learning/).

## See also

- [Dataset loaders](/languages/python/dataset-loaders/): where the iris, diabetes, California and Auto MPG data came from.
- [pandas](/languages/python/pandas/) and [NumPy](/languages/python/numpy/): the data containers scikit-learn consumes.
- [Matplotlib](/languages/python/matplotlib/) and [seaborn](/languages/python/seaborn/): plotting results.
