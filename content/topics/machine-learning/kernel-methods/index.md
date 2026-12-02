---
title: "Kernel Methods & SVMs"
date: 2026-12-02
description: "Maximum-margin classifiers, soft margins and the C parameter, the kernel trick with linear, polynomial, RBF and sigmoid kernels, and support vector regression."
tags: [machine-learning, svm, kernel-methods, svr]
lang: python
topic: machine-learning
---

# Kernel Methods & SVMs

Support vector machines find the separating boundary with the **widest safety margin**, and kernels let that linear idea draw curved boundaries without ever computing high-dimensional features.

```mermaid
flowchart LR
    A["Hyperplane and margin"] --> B["Hard margin"]
    B --> C["Soft margin, slack, C, hinge loss"]
    C --> D["Dual form uses only dot products"]
    D --> E["Kernel trick"]
    E --> F["Linear, poly, RBF, sigmoid kernels"]
    E --> G["Support vector regression"]
```

| # | Page | Coursework dataset |
|---|---|---|
| 1 | [SVM: optimal hyperplane, margin and C](./01-svm-maximum-margin) | Iris |
| 2 | [The kernel trick and kernel functions](./02-kernel-trick-and-kernels) | Iris |
| 3 | [Support vector regression](./03-support-vector-regression) | California Housing |

Prerequisites: [bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff), [feature scaling](/topics/machine-learning/data-preparation/05-feature-scaling) and [logistic regression](/topics/machine-learning/classification/01-logistic-regression).
