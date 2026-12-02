---
title: "scikit-learn: Pipelines and ColumnTransformer"
date: 2026-12-02
description: "Chaining preprocessing and models with Pipeline and make_pipeline, addressing nested parameters with step__param, and preprocessing mixed column types with ColumnTransformer."
tags: [python, scikit-learn, pipeline, column-transformer, data-leakage]
lang: python
topic: scikit-learn
---

# Pipelines and ColumnTransformer

A `Pipeline` glues transformers and a final model into **one estimator**. Calling `fit` runs `fit_transform` on every step and `fit` on the last one; calling `predict` runs `transform` then `predict`. Because the whole chain behaves like a single model, cross-validation re-fits the scaler **inside each fold**, which removes the most common form of data leakage.

```mermaid
flowchart LR
    X[raw X] --> S[scaler fit_transform]
    S --> M[model fit]
    Xt[raw X_test] --> S2[scaler transform]
    S2 --> P[model predict]
```

---

## 1. `make_pipeline` (auto-named steps)

```python
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression

lr_pipeline = make_pipeline(StandardScaler(), LinearRegression())
lr_pipeline.fit(X_train, y_train)
print(lr_pipeline.named_steps)      # 'standardscaler', 'linearregression'
```

Step names are the lowercased class names, so a parameter is addressed as `linearregression__fit_intercept`.

## 2. `Pipeline` (explicit names)

```python
from sklearn.pipeline import Pipeline
from sklearn.svm import SVC

pipe = Pipeline([
    ("scaler", StandardScaler()),
    ("svm", SVC(random_state=42)),
])
pipe.fit(X_train, y_train)
print(pipe.score(X_test, y_test))
print(pipe.named_steps["svm"].n_support_)   # reach into a fitted step
print(pipe["scaler"].mean_)                  # indexing by name also works
```

On the iris 70/30 stratified split this default RBF pipeline scored 93.33% (42 of 45).

## 3. The `step__param` naming rule

Double underscore separates a step name from its parameter. That is how you tune a model sitting inside a pipeline:

```python
pipe.set_params(svm__C=10, svm__kernel="rbf", svm__gamma=0.1)

param_grid = {
    "svm__C": [0.1, 1, 10, 100],
    "svm__gamma": ["scale", "auto", 0.01, 0.1, 1],
}
```

Nesting goes deeper with more underscores, for example `classifier__estimator__C` for a `LogisticRegression` wrapped in a `OneVsRestClassifier` that is itself a pipeline step.

## 4. Swapping whole steps during a search

A step name can itself be a parameter. The logistic-regression assignment let `GridSearchCV` try three scalers by listing estimator objects:

```python
from sklearn.preprocessing import StandardScaler, RobustScaler, MinMaxScaler
from sklearn.linear_model import LogisticRegression

pipeline = Pipeline([
    ("scaler", StandardScaler()),                       # placeholder
    ("classifier", LogisticRegression(max_iter=5000, random_state=42)),
])

param_grid = {
    "scaler": [StandardScaler(), RobustScaler(), MinMaxScaler()],
    "classifier__C": [0.01, 0.1, 1.0, 10.0, 100.0],
}
```

You can also set a step to `"passthrough"` to skip it, which is handy for asking "does scaling help at all?".

## 5. `ColumnTransformer` for mixed data

Real tables mix numbers and strings. The extended iris dataset (1,200 rows) had 19 numeric columns plus a categorical `soil_type`. A `ColumnTransformer` applies a different transformer to each column group and concatenates the results:

```python
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder

num_cols = X_train_ext.select_dtypes(include=["float64", "int64"]).columns.tolist()
cat_cols = X_train_ext.select_dtypes(include=["object", "category"]).columns.tolist()

preprocessor = ColumnTransformer(
    transformers=[
        ("num", StandardScaler(), num_cols),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
    ]
)

pipeline_ext = Pipeline([
    ("preprocessor", preprocessor),
    ("classifier", LogisticRegression(max_iter=2500, random_state=42)),
])

param_grid_ext = [
    {
        "preprocessor__num": [StandardScaler(), RobustScaler()],
        "classifier__solver": ["lbfgs", "newton-cg"],
        "classifier__penalty": ["l2"],
        "classifier__C": [0.1, 1.0, 10.0],
    },
]
```

Note the path `preprocessor__num`: pipeline step `preprocessor`, then the transformer named `num` inside the `ColumnTransformer`. The tuned pipeline classified the 240 held-out rows with about 1.00 accuracy (one versicolor/virginica slip per class at most).

`remainder="passthrough"` keeps columns you did not list; the default `"drop"` discards them. `make_column_selector(dtype_include="number")` selects columns by dtype at fit time instead of hard-coding lists.

## 6. Feature names after transformation

```python
pipeline_ext.fit(X_train_ext, y_train_ext)
names = pipeline_ext[:-1].get_feature_names_out()
print(names[:5])   # e.g. 'num__elevation', ...
```

`pipeline[:-1]` slices off the model, leaving only the preprocessing.

---

## Pitfalls

- **Scaling outside the pipeline and then cross-validating.** The scaler has already seen every fold, so CV scores are optimistic. Put it inside.
- **Wrong prefix in the grid.** `C` instead of `svm__C` raises "Invalid parameter". Run `pipe.get_params().keys()` to see every valid name.
- **Passing scaled data to a pipeline that already scales.** You scale twice. Give pipelines the **raw** `X_test`.
- **Forgetting `handle_unknown="ignore"`.** A category that only appears in the test fold crashes prediction.

## See also

- [Model selection and GridSearchCV](/languages/python/scikit-learn/04-model-selection)
- [Cross-validation and tuning theory](/topics/machine-learning/foundations/04-cross-validation-and-tuning)
- [One-hot encoding](/topics/machine-learning/data-preparation/03-one-hot-encoding)
