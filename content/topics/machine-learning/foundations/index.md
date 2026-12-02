---
title: "ML Foundations"
date: 2026-12-02
description: "The ideas every later topic depends on: what machine learning is, data splits, bias and variance, cross-validation, loss functions and gradient descent."
tags: [machine-learning, foundations, theory]
lang: python
topic: machine-learning
---

# ML Foundations

Before fitting any model you need a vocabulary for *what* is being learned, *how well* it generalizes and *how* the parameters are found. These six pages build that vocabulary.

```mermaid
flowchart LR
    A["What is ML"] --> B["Train, validation, test"]
    B --> C["Bias and variance"]
    C --> D["Cross-validation and tuning"]
    A --> E["Loss functions"]
    E --> F["Gradient descent"]
    D -.-> F
```

| # | Page | Key question |
|---|---|---|
| 1 | [What is machine learning?](./01-what-is-machine-learning) | What does it mean for a program to learn from data? |
| 2 | [Train, validation and test sets](./02-train-validation-test-split) | How do we measure performance honestly? |
| 3 | [Bias, variance, underfitting and overfitting](./03-bias-variance-tradeoff) | Why does a model fail on new data? |
| 4 | [Cross-validation and hyperparameter tuning](./04-cross-validation-and-tuning) | How do we choose settings without fooling ourselves? |
| 5 | [Loss functions](./05-loss-functions) | What exactly is being minimised? |
| 6 | [Gradient descent](./06-gradient-descent) | How are parameters found when there is no formula? |

Next section: [Data preparation](/topics/machine-learning/data-preparation/).
