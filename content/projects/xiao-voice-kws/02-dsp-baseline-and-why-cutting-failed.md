---
title: "02. The 29-Feature DSP Baseline & Why Energy Cutting Fails"
date: 2026-12-02
description: "Designing 29 hand-crafted DSP features (including temporal thirds) with logistic regression for ~91% isolated-word accuracy — and the real-board measurement proving why energy-based word cutting collapses on continuous sentences."
tags: [cpp, embedded, dsp, fft, ml, nrf52840]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# 02. The 29-Feature DSP Baseline & Why Energy Cutting Fails

Before reaching for a neural network, the first firmware (`apps/voice_dsp`) tested how far **pure DSP + linear classification** could go on a 64 MHz Cortex-M4F.

---

## 1. The 29 Hand-Crafted DSP Features (`voice_features.cpp`)

Each isolated word window (up to 42 frames × 256 samples = 0.67 s at 16 kHz) is distilled into **29 features**:

- **11 whole-word features**: duration, active span, peak dB, 4 frequency-band energy shares (`b0..b3`), spectral centroid, high-frequency energy position (`hipos`), zero-crossing rate (`zcr`), and crest factor.
- **15 temporal-thirds features**: the active word is split into **start / middle / end thirds** (`p1`, `p2`, `p3`), computing `b0..b3` and `zcr` for each third.
- **3 level-contour features**: `p1_lvl`, `p2_lvl`, `p3_lvl`.

> [!TIP]
> **Why temporal thirds mattered:** Whole-word averages lose the time order of phonemes. Splitting into start/middle/end thirds added **+6 percentage points** of accuracy specifically because it separates *"on"* (nasal ending) from *"off"* (fricative `/f/` high-frequency burst at the end) and *"blue"* from *"green"*.

---

## 2. Training & Honest Validation (`train_classifier.ipynb`)

`tools/train_export.py` fits **z-score normalization + logistic regression** and exports a few hundred bytes of weights into `apps/voice_dsp/model_params.h`.

Two important ML hygiene findings from the notebook:
1. **Random-clip splits lie**: holding out random clips gave **~96%**, because consecutive recordings of the same word are near-duplicates. Holding out **contiguous blocks of 10 recordings** dropped the honest accuracy to **~91%**.
2. **Feature scaling is mandatory**: z-score and robust scaling worked well; min-max scaling and unscaled features performed noticeably worse.

---

## 3. Testing on the Real Board — And Finding the Hard Physical Limit

On the board, `voice_dsp` detected word boundaries using loudness:
- **Onset:** frame RMS > 300 for 2 consecutive frames
- **Offset:** 4 consecutive quiet frames (64 ms)

Testing on live sentences (`pixi run live` and continuous capture `pixi run raw`) revealed a fatal flaw:
- On natural sentences like *"switch on blue"*, the loudness cutter produced the right number of words in only **~40% of prompts**, and exact sentence accuracy collapsed to **16%** (65% keyword error).

### Why No Threshold Can Fix Energy Cutting
Analyzing continuous audio recordings (`notebooks/sentence_cnn.ipynb`) exposed the physics:
- **Inside single words**, plosives and transitions create quiet gaps of **4–24 frames** (40% of single-word prompts contained at least one internal gap of 4+ frames).
- **Between words in natural speech**, gaps are mostly **4–9 frames**.

Because intra-word gaps overlap completely with inter-word gaps, **no loudness threshold can reliably segment continuous speech**. That measurement directly motivated moving to a **sliding-window 1D CNN** that classifies overlapping spectrogram windows without ever trying to cut words first.
