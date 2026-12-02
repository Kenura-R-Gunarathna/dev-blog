---
title: "Multiclass strategies: one-vs-rest, one-vs-one and softmax"
date: 2026-12-02
description: "How binary classifiers are combined for K classes with one-vs-rest and one-vs-one, how many models each needs, and the native softmax alternative."
tags: [machine-learning, classification, multiclass, softmax]
lang: python
topic: machine-learning
---

# Multiclass strategies: one-vs-rest, one-vs-one and softmax

The sigmoid answers a yes/no question. To choose among $K > 2$ classes you either **combine several binary classifiers** or use a model that is natively multiclass.

---

## One-vs-rest (OvR)

Train **one classifier per class**: class $k$ is positive, all other classes are negative.

$$
N_\text{OvR} = K
$$

Prediction: run all $K$ classifiers and pick the most confident one,

$$
\hat{y} = \arg\max_{k} \sigma(\mathbf{w}_k^\top\mathbf{x} + b_k)
$$

- Each model trains on the **full** dataset with relabelled targets.
- Each sub-problem is **imbalanced** (one class against $K-1$), and independently trained scores are not guaranteed to be calibrated against one another.

## One-vs-one (OvO)

Train **one classifier per pair** of classes, using only the samples of those two classes.

$$
N_\text{OvO} = \binom{K}{2} = \frac{K(K-1)}{2}
$$

Prediction: **majority vote** — every pairwise classifier votes for its winner; each class can collect at most $K - 1$ votes; ties are broken by summed confidence.

- Each model is small and balanced, so it trains fast.
- The number of models grows as $O(K^2)$. scikit-learn's `SVC` uses OvO internally.

## Softmax (multinomial) regression

A single model with one weight vector per class and a **softmax** output:

$$
P(y = k \mid \mathbf{x}) = \frac{e^{z_k} }{\sum_{j=1}^{K} e^{z_j} }, \qquad z_k = \mathbf{w}_k^\top\mathbf{x} + b_k
$$

trained with categorical cross-entropy $-\sum_k y_k\log\hat{y}_k$. The probabilities sum to 1 by construction. This is what modern `LogisticRegression` (lbfgs, newton-cg, saga) does for multiclass targets, and what a neural network's output layer does.

---

## Worked example: the star-classification question

```python
from itertools import combinations

stars = ["White dwarf", "Brown dwarf", "Red dwarf", "Blue Giant", "Red Giant"]
K = len(stars)
print("OvR classifiers:", K)
for s in stars:
    print(f"  {s} vs rest")

pairs = list(combinations(stars, 2))
print("OvO classifiers:", len(pairs))     # K*(K-1)/2 = 10
for a, b in pairs:
    print(f"  {a} vs {b}")
```

With scikit-learn wrappers:

```python
from sklearn.datasets import load_iris
from sklearn.multiclass import OneVsRestClassifier, OneVsOneClassifier
from sklearn.linear_model import LogisticRegression

X, y = load_iris(return_X_y=True)
ovr = OneVsRestClassifier(LogisticRegression(max_iter=1000)).fit(X, y)
ovo = OneVsOneClassifier(LogisticRegression(max_iter=1000)).fit(X, y)
soft = LogisticRegression(max_iter=1000).fit(X, y)          # multinomial softmax
print(len(ovr.estimators_), len(ovo.estimators_))           # 3 3  (K = 3, so K = K(K-1)/2)
print(soft.predict_proba(X[:1]).round(3), soft.predict_proba(X[:1]).sum())
```

---

## In the coursework

For a dataset of stars with five classes — white dwarf, brown dwarf, red dwarf, blue giant, red giant:

| Strategy | Classifiers | Example |
|---|---|---|
| One-vs-rest | **5** | "Blue Giant vs all others"; outputs (0.10, 0.05, 0.20, 0.85, 0.30) → Blue Giant |
| One-vs-one | **10** | "Red dwarf vs Red Giant", each class appearing in 4 duels |

On Iris, the `liblinear` solver has no multinomial mode, so it had to be wrapped explicitly in `OneVsRestClassifier`. It scored slightly lower (95.8 % CV accuracy) than the multinomial solvers (96.7 %).

---

## Pitfalls

- **Comparing OvR scores** from independently trained models as if they were calibrated probabilities.
- **OvO cost** explodes for many classes (100 classes → 4,950 models).
- **Softmax overflow** — subtract $\max_k z_k$ before exponentiating (libraries do this for you).

---

## See also

- [Logistic regression and the sigmoid](./01-logistic-regression)
- [Tuning logistic regression on Iris](./05-tuning-logistic-regression)
- [SVM maximum margin](/topics/machine-learning/kernel-methods/01-svm-maximum-margin)
- [DNN classification](/topics/machine-learning/neural-networks/05-dnn-classification)
