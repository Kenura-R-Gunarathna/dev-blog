---
title: "XIAO nRF52840 Voice KWS: Bare-Metal DSP & 1D CNN"
date: 2026-12-02
description: "Complete engineering documentation of an on-device, zero-cloud voice command system on the Seeed XIAO nRF52840 Sense (Cortex-M4F, 64 MHz, 256 KB RAM) — from CMake bare-metal builds and 29-feature DSP to a hand-written 30k-parameter C++ 1D CNN."
tags: [cpp, embedded, dsp, fft, tinyml, cnn, nrf52840, freertos]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# XIAO nRF52840 Voice KWS: Bare-Metal DSP & 1D CNN

An end-to-end, **100% on-device** continuous voice command system running on a **Seeed XIAO nRF52840 Sense** (ARM Cortex-M4F @ 64 MHz, 256 KB RAM, 1 MB Flash) using its built-in PDM microphone. Say *"blue led on"*, *"switch off green"*, or *"on blue"* in natural speech — filler words are ignored, word order doesn't matter, and no cloud or phone is involved.

> **Source repository:** [Kenura-R-Gunarathna/ph3039-lab-1/dsp-and-fft](https://github.com/Kenura-R-Gunarathna/ph3039-lab-1/tree/main/dsp-and-fft)

---

## System Architecture

```mermaid
flowchart LR
    Mic["PDM Mic<br/>16 kHz, 16-bit"] --> AudioTask["FreeRTOS vAudioTask (prio 3)<br/>256-sample frame (16 ms)<br/>250 ms PDM watchdog"]
    AudioTask --> Mel["256-pt Radix-2 FFT<br/>+ 32-band Log-Mel<br/>(42-frame ring buffer)"]
    Mel -->|"xSemaphoreGive<br/>every 4 frames (64 ms)"| CnnTask["FreeRTOS vCnnTask (prio 2)<br/>4-Layer 1D CNN (30k weights)<br/>~460k MACs in plain C++"]
    CnnTask --> Dec["Streaming Peak-Hold Decoder<br/>theta = 0.5, hold = 3 windows"]
    Dec --> Cmd["Order-Independent Command Logic<br/>colour + action within 2.5 s"]
    Cmd -->|"xQueueSend"| LedTask["FreeRTOS vLedTask (prio 2)<br/>Green / Blue LED"]
```

---

## Key Results & Footprint

| Metric | `voice_dsp` (v1: Isolated Words) | `voice_cnn` (v2: Continuous Sentences) |
|---|---|---|
| **Front End** | Energy-gated word cutter → 29 DSP features | 256-pt Radix-2 FFT → 32-band Log-Mel (`32 × 42`, 0.67 s) |
| **Model** | Z-score + Logistic Regression | 4-layer 1D CNN (`32→48→64→64`) + `mean/max` pool |
| **Weights** | ~few hundred bytes (`model_params.h`) | 30k float weights / 117 KB (`cnn_params.h`, BN folded) |
| **Isolated Words** | ~91% (honest block-held-out) | — |
| **Real Sentences (74 prompts)** | 16% exact / 65% keyword error | **81–84% exact / 9–11% keyword error** |
| **Live On-Board Test (36 prompts)** | ~40% word count match | **90% keywords / 93% LED commands correct** |
| **C++ ↔ PyTorch Parity** | Exact (`check_features.py`) | Max prob diff **`4e-6`**, 100% identical events (`check_cnn.py`) |

---

## Quick Start & Toolchain

```bash
# 1. Install Seeed nRF52 core (toolchain + FreeRTOS/PDM sources — no Arduino IDE needed)
arduino-cli core install Seeeduino:nrf52
arduino-cli lib install "Seeed Arduino LSM6DS3"

# 2. Build, flash (auto 1200-baud bootloader reset), and monitor
make APP=voice_cnn build
make APP=voice_cnn flash
make monitor

# 3. Run live prompted evaluation on the real board
pixi run cnn-test --minutes 4
```

---

## Project Documentation

1. [**01. Bare-Metal CMake, FreeRTOS & PDM Mic Pitfalls**](./01-baremetal-cmake-and-pdm) — Compiling Seeed nRF52840 without the Arduino IDE, FreeRTOS task synchronization, PDM overflow watchdogs, and dataset capture
2. [**02. The 29-Feature DSP Baseline & Why Energy Cutting Fails**](./02-dsp-baseline-and-why-cutting-failed) — Hand-crafted thirds features, honest block validation, and why intra-word pauses break loudness-based segmentation
3. [**03. Data Processing, Log-Mel Features & Synthetic Sentences**](./03-data-processing-and-synthesis) — PDM start-up trimming, 32-band log-mel spectrograms, 2,500 synthetic sentences, `IGNORE = -1` boundary margins, per-band z-score norm, and SpecAugment
4. [**04. 1D CNN Training, DP Alignment, Fine-Tuning & Export**](./04-model-training-dp-alignment-and-export) — 6-model benchmark, `KwsCnn` PyTorch code, `OneCycleLR` balanced pre-training, dynamic-programming alignment on real sentences, 50/50 mixed-batch fine-tuning, held-out-text CV, and BatchNorm folding
5. [**05. Zero-Dependency C++ Inference, Decoder & Host Parity**](./05-handwritten-cpp-inference-and-parity) — Plain-C++ FFT + Log-Mel + Conv1d engine, streaming peak-hold decoder, order-independent command logic, and `4e-6` Python-vs-C++ parity tests
