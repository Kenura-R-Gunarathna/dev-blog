---
title: "Data Preparation"
date: 2026-12-02
description: "Exploratory data analysis, missing values, duplicates, one-hot encoding, correlation analysis, feature scaling and visualization, as practised on the Automobile and Auto MPG datasets."
tags: [machine-learning, data-preparation, eda, pandas]
lang: python
topic: machine-learning
---

# Data Preparation

Models only ever see numbers. Turning a raw CSV full of `?` placeholders, text categories and wildly different scales into a clean numeric matrix is most of the practical work in machine learning.

```mermaid
flowchart LR
    A["Raw file"] --> B["EDA and statistics"]
    B --> C["Missing values and duplicates"]
    C --> D["One-hot encoding"]
    D --> E["Correlation analysis"]
    E --> F["Feature scaling"]
    F --> G["Model-ready matrix"]
    B -.-> V["Visualization at every step"]
```

| # | Page | Dataset used |
|---|---|---|
| 1 | [EDA and descriptive statistics](./01-eda-and-descriptive-statistics) | Automobile (1985 imports) |
| 2 | [Missing values and duplicates](./02-missing-values-and-duplicates) | Automobile |
| 3 | [One-hot encoding](./03-one-hot-encoding) | Automobile |
| 4 | [Correlation analysis](./04-correlation-analysis) | Auto MPG |
| 5 | [Feature scaling](./05-feature-scaling) | Auto MPG, California Housing |
| 6 | [Data visualization](./06-data-visualization) | Auto MPG, Iris |

The pandas mechanics behind these pages are in the [pandas section](/languages/python/pandas/); plotting mechanics are in [Matplotlib](/languages/python/matplotlib/) and [seaborn](/languages/python/seaborn/).

Next section: [Regression](/topics/machine-learning/regression/).
