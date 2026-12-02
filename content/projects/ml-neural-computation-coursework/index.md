---
title: "Machine Learning & Neural Computation Coursework"
date: 2026-12-02
description: "A summary of eight machine-learning assignments - from linear regression to deep neural networks - with their goals, methods, key findings and links to the concept and library notes."
tags: [machine-learning, python, scikit-learn, keras, coursework]
lang: python
topic: machine-learning
---

# Machine Learning & Neural Computation Coursework

Eight assignments from a university course on machine learning and neural computation, worked in Jupyter notebooks with NumPy, pandas, Matplotlib, seaborn, scikit-learn and TensorFlow/Keras. Each summary below links to the concept pages that explain the theory in depth.

The environment was managed with **pixi** (conda-forge), with `numpy`, `pandas`, `matplotlib`, `scikit-learn` and `jupyterlab` as dependencies; `seaborn`, `tensorflow`, `ucimlrepo` and `kagglehub` were added where needed.

```mermaid
flowchart LR
    A1["1 Linear regression"] --> A2["2 Regularized regression"]
    A2 --> A3["3 EDA"]
    A3 --> A4["4 Correlation and normalization"]
    A4 --> A5["5 Logistic regression"]
    A5 --> A6["6 Trees and ensembles"]
    A6 --> A7["7 Kernel methods"]
    A7 --> A8["8 Deep neural networks"]
```

---

## At a glance

| # | Assignment | Dataset | Headline result |
|---|---|---|---|
| 1 | Linear regression & data partitioning | Boston Housing | Test $R^2$ 0.726; mild underfitting, no overfitting |
| 2 | Regularized linear regression & CV | Boston Housing | Lasso zeroed `INDUS`; regularization ≈ OLS because $n \gg p$ |
| 3 | Exploratory data analysis | Automobile (1985) | 58 missing cells, 4 duplicates, 26 → 76 columns after one-hot |
| 4 | Visualization, correlation & normalization | Auto MPG | `weight` strongest predictor; error is bias from curvature |
| 5 | Logistic regression | Iris | 96.7 % CV, 30/30 on test; 43-way tie in tuning |
| 6 | Decision trees & ensembles | Iris | Tree and gradient boosting 93.3 %, AdaBoost 88.9 % |
| 7 | Kernel methods & SVMs | Iris, California Housing | Linear SVM 93.3 %; RBF SVR RMSE 0.576, $R^2$ 0.747 |
| 8 | Deep neural networks | Diabetes | ReLU/Adam MAE 44; tanh/SGD/MAE variant collapsed ($R^2$ −3.49) |

---

## 1. Linear regression and dataset partitioning

**Goal.** Define training, validation and test sets; explain under- and overfitting; use `train_test_split`; fit and evaluate linear regression on Boston Housing; study the effect of `test_size`.

**Methods.** The Boston data were read from the CMU StatLib archive (the scikit-learn loader was removed), reshaped from two lines per record, split 67/33 and fitted with `LinearRegression`. `test_size` was then swept from 0.1 to 0.9.

**Findings.**
- Test MSE 20.72, $R^2$ 0.726; training MSE ≈ 22.1 → no overfitting, mild underfitting (bias) from a strictly linear model.
- Systematic under-prediction at the \$50k price cap.
- At `test_size` 0.9 (≈ 50 training rows) test MSE rose to 28.0; at 0.1 the 51-row test set gave an optimistic 15.0. Splits of roughly 0.2–0.33 were the stable middle.

![Boston predicted vs actual](/ml/boston-pred-vs-actual.png)

Read more: [train/validation/test](/topics/machine-learning/foundations/02-train-validation-test-split) · [bias and variance](/topics/machine-learning/foundations/03-bias-variance-tradeoff) · [OLS](/topics/machine-learning/regression/01-linear-regression-ols) · [metrics](/topics/machine-learning/regression/02-regression-metrics) · [test-size experiment](/topics/machine-learning/regression/03-test-size-experiment)

---

## 2. Regularized linear regression and cross-validation

**Goal.** Explain why regularization matters, compare Ridge, Lasso and Elastic Net, tune $\alpha$ and `l1_ratio`, and apply 3-fold cross-validation.

**Methods.** 80/20 split with training-only standardization; Ridge ($\alpha = 10$), Lasso ($\alpha = 0.05$) and Elastic Net ($\alpha = 0.1$, $\rho = 0.5$) compared coefficient-by-coefficient with OLS; MSE tables over 9 values of $\alpha$ and 5 of `l1_ratio`; `KFold(3)` with a `StandardScaler` pipeline.

**Findings.**
- Ridge shrank `INDUS` by 71 % but zeroed nothing; Lasso set `INDUS` exactly to zero; Elastic Net shrank hardest (`TAX` −65 %).
- Ridge MSE barely changed with $\alpha$ (24.29 → 24.33); Lasso degraded steadily (24.33 → 30.57).
- All optima sat at the smallest $\alpha$; OLS (24.2911) was marginally best — with 506 samples and 13 features there is little variance to remove.
- 3-fold CV: OLS 23.19 ± 2.95, Lasso 23.18 ± 2.98, $R^2$ ≈ 0.724; one fold was notably harder (MSE ≈ 27).

![Ridge and Lasso MSE vs alpha](/ml/ridge-lasso-mse-vs-alpha.png)

Read more: [Ridge](/topics/machine-learning/regression/04-regularization-and-ridge) · [Lasso](/topics/machine-learning/regression/05-lasso-regression) · [Elastic Net](/topics/machine-learning/regression/06-elastic-net) · [cross-validation](/topics/machine-learning/foundations/04-cross-validation-and-tuning)

---

## 3. Exploratory data analysis

**Goal.** Describe the 1985 Automobile dataset, build a labelled DataFrame, handle missing values and duplicates, one-hot encode categorical columns and compute summary statistics.

**Methods.** `pd.read_csv(..., names=cols, na_values="?")`, `isnull().sum()`, `duplicated()`, `drop_duplicates()`, `dropna()`, mean/median/mode imputation, `pd.get_dummies(..., dtype=int)`.

**Findings.**
- 208 rows × 26 columns (16 numeric, 10 categorical); 58 missing cells in 7 columns, 40 of them in `normalized-losses`.
- 4 duplicate rows → 204 unique rows.
- Dropping incomplete rows would lose 22 % of the data and probably bias it, so imputation is preferable; the median suits skewed columns like `price`.
- One-hot encoding produced 60 new columns (76 total).
- Right-skew in `price`, `curb-weight`, `engine-size`, `horsepower`; an imputed column's "mode" can simply be the inserted mean.

Read more: [EDA and statistics](/topics/machine-learning/data-preparation/01-eda-and-descriptive-statistics) · [missing values](/topics/machine-learning/data-preparation/02-missing-values-and-duplicates) · [one-hot encoding](/topics/machine-learning/data-preparation/03-one-hot-encoding)

---

## 4. Data visualization, correlation analysis and normalization

**Goal.** Explore Auto MPG, analyse correlations, standardize the data, and compare linear regression with tuned Elastic Net.

**Methods.** `ucimlrepo.fetch_ucirepo(id=9)`, mean imputation, seaborn heatmap and pair plot, upper-triangle pair listing, `np.polyfit` linear vs quadratic fits, `StandardScaler`, `GridSearchCV` over 56 Elastic Net settings, residual plots.

**Findings.**
- `weight` had the largest standard deviation, but only because of its units.
- 12 positive and 16 negative pairs; six engine-size pairs above $r = 0.8$ (redundant, multicollinear); `weight`–`mpg` ($-0.83$) and `displacement`–`mpg` ($-0.80$) clearly curved.
- OLS on standardized data: test $R^2$ 0.848; `weight` coefficient −0.73 dominated. OLS gave `displacement` a wrong-signed coefficient that Elastic Net corrected; L1 removed `acceleration`.
- Tuning picked a weak penalty ($\alpha = 0.01$, $\rho = 0.1$); residuals showed a U-shape → remaining error is bias.

![Auto MPG correlation heatmap](/ml/auto-mpg-corr-heatmap.png)

Read more: [correlation](/topics/machine-learning/data-preparation/04-correlation-analysis) · [feature scaling](/topics/machine-learning/data-preparation/05-feature-scaling) · [visualization](/topics/machine-learning/data-preparation/06-data-visualization) · [residual analysis](/topics/machine-learning/regression/07-residual-analysis)

---

## 5. Logistic regression

**Goal.** Explain binary classification, the sigmoid and cross-entropy; classify predictions as TP/TN/FP/FN; compute metrics; describe one-vs-rest and one-vs-one; tune logistic regression on Iris.

**Methods.** NumPy/Matplotlib plots of the sigmoid and loss vs $z$; hand-computed metrics; `f_classif`; a `Pipeline` with swappable scalers and a list-of-dicts grid over solver × penalty × $C$ (144 configurations), including `OneVsRestClassifier` for liblinear.

**Findings.**
- A confidently wrong prediction (non-spam classified as spam) costs far more than ln 2; e.g. 5.01 at $z = -5$.
- Example matrix: accuracy 91.7 %, precision 90.9 %, recall 93.0 %, F1 92.0 %.
- Five star classes need 5 OvR or 10 OvO classifiers.
- Best: lbfgs, L2, $C = 10$, StandardScaler — 96.67 % CV, tied by 43 configurations; 30/30 on test, confirmed as 96.7 % ± 2.1 % by CV on all data.

![Cross-entropy loss vs z](/ml/cross-entropy-vs-z.png)

Read more: [logistic regression](/topics/machine-learning/classification/01-logistic-regression) · [cross-entropy](/topics/machine-learning/classification/02-cross-entropy-loss) · [confusion matrix](/topics/machine-learning/classification/03-confusion-matrix-and-metrics) · [multiclass](/topics/machine-learning/classification/04-multiclass-strategies) · [tuning](/topics/machine-learning/classification/05-tuning-logistic-regression)

---

## 6. Decision trees and ensemble learning

**Goal.** Draw and analyse a decision tree for Iris, then explain, build, tune and compare AdaBoost, gradient boosting and random forests.

**Methods.** Stratified 70/30 split; `DecisionTreeClassifier` + `plot_tree` + `tree_` inspection; `GridSearchCV` (5-fold) for each ensemble; confusion matrices and classification reports.

**Findings.**
- The tree had 15 nodes (7 decision, 8 leaves), depth 5, and 93.3 % test accuracy.
- AdaBoost (10 stumps) 88.9 %, gradient boosting (depth 2) 93.3 % with the best macro F1, random forest (depth 3) 91.1 % — despite identical 96.19 % CV scores.
- Boosting reduces bias, bagging reduces variance; small, low-variance Iris gives bagging little to do, and AdaBoost's exponential loss over-weights borderline points.

![Iris decision tree](/ml/iris-decision-tree.png)

Read more: [decision trees](/topics/machine-learning/trees-and-ensembles/01-decision-trees) · [impurity](/topics/machine-learning/trees-and-ensembles/02-impurity-and-splitting) · [random forest](/topics/machine-learning/trees-and-ensembles/03-bagging-and-random-forest) · [AdaBoost](/topics/machine-learning/trees-and-ensembles/04-adaboost) · [gradient boosting](/topics/machine-learning/trees-and-ensembles/05-gradient-boosting)

---

## 7. Kernel methods and support vector machines

**Goal.** Define kernels, the kernel trick, bias, variance, decision boundary, optimal hyperplane and margin; analyse the sigmoid kernel; tune an SVC on Iris and an SVR on California Housing.

**Methods.** `Pipeline(StandardScaler, SVC/SVR)` with list-of-dicts grids over kernel, $C$, degree and $\gamma$; a scaler comparison (none / min-max / robust / standard); SVR tuned on a 2,500-sample subset then refitted on all training data.

**Findings.**
- Iris: all kernels tied at 98.1 % CV; the linear kernel with $C = 100$ won on test (93.3 %), errors only virginica → versicolor.
- California: without scaling $R^2 = -0.03$; standardization was essential. RBF ($C = 10$, $\gamma = 0.1$) beat poly, linear and sigmoid: test RMSE 0.576 (≈ \$57.6k), $R^2$ 0.747.

![California SVR predictions](/ml/california-svr-predictions.png)

Read more: [SVM margin](/topics/machine-learning/kernel-methods/01-svm-maximum-margin) · [kernel trick](/topics/machine-learning/kernel-methods/02-kernel-trick-and-kernels) · [SVR](/topics/machine-learning/kernel-methods/03-support-vector-regression)

---

## 8. Deep neural networks

**Goal.** Explain feedforward and backpropagation, activation and cost functions, gradient descent, epochs, batch size and optimizers; run and explain a Keras regression network on the diabetes data; modify it and comment; design a DNN classifier for Iris.

**Methods.** `Sequential` models with `Dense` layers; Adam/MSE vs SGD/MAE; loss curves and predicted-vs-actual plots.

**Findings.**
- 64-32-1 ReLU network with Adam: test MSE 3142.8, MAE 44.3, no overfitting.
- Required 20-10-8-4 tanh network with SGD, MAE loss and batch 200: test MAE 136, $R^2$ −3.49, constant predictions ≈ 10 — too few updates, constant MAE gradients and saturating tanh units with an unscaled target.
- The Iris DNN classifier question was not completed in the notebook; the concept page shows the approach.

![DNN loss curves](/ml/dnn-loss-curves.png)

Read more: [activations](/topics/machine-learning/neural-networks/01-neurons-and-activation-functions) · [backpropagation](/topics/machine-learning/neural-networks/02-feedforward-and-backpropagation) · [training](/topics/machine-learning/neural-networks/03-training-epochs-batches-optimizers) · [regression case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study) · [classification](/topics/machine-learning/neural-networks/05-dnn-classification)

---

## Lessons that recur across assignments

1. **Fit preprocessing on training data only** — pipelines make this automatic.
2. **Small test sets are noisy** — trust cross-validation over a single 30- or 45-sample test score.
3. **More complex is not automatically better** — OLS matched regularized models, a single tree matched ensembles, a linear SVM beat RBF on Iris.
4. **Scaling is not optional** for SVMs, regularized models and networks.
5. **Look at the plots** — ceiling effects, curvature and constant predictions were all obvious visually before they were obvious numerically.

## Libraries

[NumPy](/languages/python/numpy/) · [pandas](/languages/python/pandas/) · [Matplotlib](/languages/python/matplotlib/) · [seaborn](/languages/python/seaborn/) · [scikit-learn](/languages/python/scikit-learn/) · [TensorFlow / Keras](/languages/python/tensorflow/) · [dataset loaders](/languages/python/dataset-loaders/)

Theory index: [Machine Learning & Neural Computation](/topics/machine-learning/)
