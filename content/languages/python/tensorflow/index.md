---
title: "TensorFlow & Keras: Getting Started & Installation"
date: 2026-12-02
description: "What TensorFlow and its Keras API are, how to install them with uv or pixi (including Apple silicon), how to verify the install, and the learning path used for the coursework DNNs."
tags: [python, tensorflow, keras, deep-learning, setup]
lang: python
topic: tensorflow
---

# TensorFlow & Keras: Getting Started

**TensorFlow** is Google's deep-learning framework: tensors, automatic differentiation, and CPU/GPU kernels. **Keras** is its high-level API (`tensorflow.keras`, also installable as the standalone `keras` 3 package) for building networks from layers and training them with `compile` / `fit` / `evaluate`.

| Property | Value |
|---|---|
| **Imports** | `import tensorflow as tf`, `from tensorflow import keras` |
| **Model styles** | `Sequential` (a stack of layers), Functional API, subclassing |
| **Input** | NumPy arrays, `tf.data.Dataset`, or pandas converted with `.to_numpy()` |
| **Works with** | [scikit-learn](/languages/python/scikit-learn/) for splitting, scaling and metrics |

---

## Install

::: code-group

```bash [uv]
uv add tensorflow scikit-learn matplotlib
```

```bash [uv (Apple silicon GPU, optional)]
uv add tensorflow tensorflow-metal
```

```bash [pixi (conda-forge)]
pixi add tensorflow scikit-learn matplotlib
```

:::

Notes:

- TensorFlow wheels lag new Python releases; if `uv add` fails to resolve, pin an older interpreter, for example `uv python pin 3.12`.
- On Apple silicon the plain `tensorflow` wheel runs on CPU. `tensorflow-metal` adds GPU acceleration; small tabular models (like the diabetes and iris networks) are often faster on CPU anyway.
- On Linux with an NVIDIA GPU, `uv add "tensorflow[and-cuda]"` pulls the CUDA libraries.

## Verify

```python
import tensorflow as tf

print(tf.__version__)
print(tf.config.list_physical_devices())
x = tf.constant([[1.0, 2.0], [3.0, 4.0]])
print(tf.reduce_sum(x).numpy())   # 10.0
```

Set seeds for reproducible runs (still not bit-exact across hardware):

```python
tf.keras.utils.set_random_seed(42)   # seeds Python, NumPy and TensorFlow
```

---

## Learning path

```mermaid
flowchart LR
    A[Sequential and Dense layers] --> B[compile fit evaluate]
    B --> C[History and loss curves]
    C --> D[Classification with softmax]
    D --> E[Callbacks and tuning]
```

1. [Sequential models and layers](/languages/python/tensorflow/01-sequential-models-and-layers): building the network, counting parameters, activations.
2. [compile, fit, evaluate](/languages/python/tensorflow/02-compile-fit-evaluate): losses, metrics, optimizers, epochs, batch size, `History`.
3. [Classification and tuning](/languages/python/tensorflow/03-classification-and-tuning): softmax output, cross-entropy, `EarlyStopping`, a small hyperparameter search.

## Where it was used in the coursework

The deep-neural-network assignment trained a Keras regressor on scikit-learn's diabetes dataset (10 features, 442 patients), then rebuilt it with a prescribed deeper tanh/SGD/MAE configuration and analysed why that version failed to learn. The theory behind it is in [Neural networks](/topics/machine-learning/neural-networks/), and the experiment write-up in the [DNN regression case study](/topics/machine-learning/neural-networks/04-dnn-regression-case-study).

## See also

- [Feedforward and backpropagation](/topics/machine-learning/neural-networks/02-feedforward-and-backpropagation)
- [Dataset loaders](/languages/python/dataset-loaders/)
- [Coursework hub](/projects/ml-neural-computation-coursework/)
