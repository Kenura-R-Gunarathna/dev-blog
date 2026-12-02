---
title: "Neural Networks"
date: 2026-12-02
description: "Artificial neurons and activation functions, feedforward and backpropagation, training with epochs, batches and optimizers, and two Keras case studies on the diabetes and Iris datasets."
tags: [machine-learning, neural-networks, deep-learning, keras]
lang: python
topic: machine-learning
---

# Neural Networks

A deep neural network (DNN) stacks many simple units — each a weighted sum followed by a non-linear activation — into layers. Backpropagation computes how every weight affects the cost, and gradient-based optimizers use that to learn.

```mermaid
flowchart LR
    N["Neuron - weighted sum plus activation"] --> L["Layers - MLP or DNN"]
    L --> F["Feedforward - prediction"]
    F --> C["Cost function"]
    C --> B["Backpropagation - gradients"]
    B --> O["Optimizer - SGD, Adam"]
    O -->|"next batch"| F
```

| # | Page | Key idea |
|---|---|---|
| 1 | [Neurons and activation functions](./01-neurons-and-activation-functions) | Perceptron, sigmoid, tanh, ReLU, softmax, linear |
| 2 | [Feedforward and backpropagation](./02-feedforward-and-backpropagation) | Layer equations and the chain rule |
| 3 | [Training: epochs, batches and optimizers](./03-training-epochs-batches-optimizers) | Learning rate, batch size, SGD vs Adam, loss curves, overfitting controls |
| 4 | [Case study: DNN regression on diabetes](./04-dnn-regression-case-study) | A model that works and one that silently fails |
| 5 | [DNN classification](./05-dnn-classification) | Softmax output, cross-entropy, what to tune |

Prerequisites: [gradient descent](/topics/machine-learning/foundations/06-gradient-descent), [loss functions](/topics/machine-learning/foundations/05-loss-functions) and [logistic regression](/topics/machine-learning/classification/01-logistic-regression) (a single sigmoid neuron). Library details: [TensorFlow / Keras](/languages/python/tensorflow/).
