---
title: "One-hot encoding"
date: 2026-12-02
description: "Why nominal categories must not be mapped to integers, how one-hot encoding turns them into independent binary columns, and its cost in width."
tags: [machine-learning, data-preparation, encoding, categorical-data]
lang: python
topic: machine-learning
---

# One-hot encoding

Linear models, SVMs, k-NN and neural networks compute weighted sums and distances, so they need numbers. One-hot encoding converts a categorical column into numbers **without inventing an order** that does not exist.

---

## Intuition

Suppose `body-style` is mapped to integers: convertible = 0, hardtop = 1, hatchback = 2, sedan = 3, wagon = 4. A linear model now believes a wagon is "four times" a hardtop and that the gap between sedan and wagon equals the gap between convertible and hardtop. That is nonsense for **nominal** categories.

One-hot encoding instead creates one 0/1 column per category:

| body-style | body-style_convertible | body-style_hatchback | body-style_sedan | … |
|---|---|---|---|---|
| sedan | 0 | 0 | 1 | … |
| hatchback | 0 | 1 | 0 | … |

Each category gets its own independent coefficient, and every category contributes on equal terms.

---

## The maths

For a feature with categories $\lbrace c_1, \dots, c_K \rbrace$, the encoding is

$$
x \mapsto \big(\mathbb{1}[x = c_1],\ \mathbb{1}[x = c_2],\ \dots,\ \mathbb{1}[x = c_K]\big) \in \lbrace 0, 1 \rbrace^K
$$

Exactly one entry is 1. Because the $K$ columns always sum to 1, they are perfectly collinear with an intercept (the *dummy-variable trap*). Unregularized linear regression therefore often uses $K-1$ columns (`drop_first=True` / `drop="first"`); regularized models and trees are fine with all $K$.

| Encoding | Use when |
|---|---|
| One-hot | Nominal categories with modest cardinality |
| Ordinal (integers) | Genuinely ordered categories (e.g. small < medium < large), or tree models |
| Text-to-number mapping | Words that *are* numbers, e.g. `num-of-cylinders` "four" → 4 |

---

## Worked example

```python
import pandas as pd

cat_cols = df_new.select_dtypes(exclude="number").columns.tolist()

# dtype=int gives 0/1 instead of True/False
df_encoded = pd.get_dummies(df_new, columns=cat_cols, dtype=int)

new_cols = [c for c in df_encoded.columns if c not in df_new.columns]
print(len(new_cols))          # 60
print(df_encoded.shape)       # (204, 76)
```

In a scikit-learn pipeline, prefer `OneHotEncoder`, which remembers the categories seen during `fit` and can ignore unseen ones at prediction time:

```python
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler

pre = ColumnTransformer([
    ("num", StandardScaler(), num_cols),
    ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
])
```

---

## In the coursework

- **Automobile dataset**: the 10 categorical columns expanded into **60** binary columns, so the frame grew from 26 to **76** columns (16 numeric + 60 encoded). `make` alone produced 22 columns, `fuel-system` 8, `engine-type` and `num-of-cylinders` 7 each, `body-style` 5. Each new column is named `<column>_<value>`, e.g. `make_alfa-romero`.
- **Extended Iris (Kaggle)**: the categorical `soil_type` column was one-hot encoded inside a `ColumnTransformer` alongside 19 scaled numeric features before logistic regression.
- **Auto MPG**: `origin` (1 = USA, 2 = Europe, 3 = Japan) was left as an integer. The report noted this makes its correlations and linear coefficient depend on an arbitrary ordering, and listed one-hot encoding `origin` as a possible improvement.

---

## Pitfalls

- **High cardinality** — thousands of categories create thousands of sparse columns; consider grouping rare levels or target/frequency encoding.
- **`get_dummies` on train and test separately** produces mismatched columns when a category appears in only one split. Use `OneHotEncoder` fitted on training data.
- **Encoding numeric-looking words as categories** — `num-of-cylinders` is really a count; mapping "four" → 4 keeps useful order.
- **Dummy trap** with plain OLS — drop one level or rely on regularization.

---

## See also

- [Missing values and duplicates](./02-missing-values-and-duplicates)
- [Feature scaling](./05-feature-scaling)
- [pandas: reshape, merge and encode](/languages/python/pandas/06-reshape-merge-and-encode)
- [scikit-learn pipelines and ColumnTransformer](/languages/python/scikit-learn/03-pipelines-and-column-transformer)
