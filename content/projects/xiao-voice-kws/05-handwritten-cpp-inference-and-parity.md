---
title: "05. Zero-Dependency C++ Inference, Decoder & Host Parity"
date: 2026-12-02
description: "Hand-written C++ radix-2 FFT, 32-band log-mel front end, 4-layer 1D CNN, streaming peak-hold decoder, order-independent command logic, and 4e-6 Python-vs-C++ parity verification."
tags: [cpp, embedded, fft, dsp, tinyml, testing, nrf52840]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# 05. Zero-Dependency C++ Inference, Decoder & Host Parity

Rather than pulling in TensorFlow Lite Micro or an external vendor runtime, the entire signal-processing and neural-network pipeline lives in **~110 lines of plain, dependency-free C++** (`common/kws_cnn.cpp`) that runs identically on both the ARM Cortex-M4F and macOS/Linux.

---

## 1. Plain-C++ Log-Mel Front End (`kwsMelFrame`)

Every 16 ms (256 samples at 16 kHz):
1. Remove per-frame DC mean and multiply by a precomputed `numpy.hanning(256)` window.
2. Run an **in-place 256-point radix-2 FFT** (`prvFft()`).
3. Compute the 129 one-sided power bins (`re*re + im*im`).
4. Multiply by a precomputed `32 × 129` triangular mel filterbank (100–7600 Hz).
5. Convert to dB and z-score normalize using the training statistics (`kKwsMean`, `kKwsStd`):

```cpp
void kwsMelFrame(const int16_t *psFrame, float *pfOut) {
  if (!bMelInit) prvMelInit();
  float mean = 0;
  for (int i = 0; i < 256; i++) mean += psFrame[i];
  mean /= 256;
  for (int i = 0; i < 256; i++) { sRe[i] = (psFrame[i] - mean) * sHann[i]; sIm[i] = 0; }
  prvFft();

  static float fPow[NBINS];
  for (int k = 0; k < NBINS; k++) fPow[k] = sRe[k] * sRe[k] + sIm[k] * sIm[k];
  for (int m = 0; m < KWS_NM; m++) {
    float e = 0;
    for (int k = 0; k < NBINS; k++) e += fPow[k] * sMel[m][k];
    pfOut[m] = ((10.0f * log10f(e + 1.0f)) - kKwsMean[m]) / kKwsStd[m];
  }
}
```

---

## 2. Ping-Pong 1D CNN Inference (`kwsInfer`)

Two static activation buffers (`bufA` and `bufB`, `42 × 32` floats each = ~10.7 KB total SRAM) ping-pong through all four BatchNorm-folded convolutions, followed by temporal `mean + max` pooling and a numerically stable Softmax (`expf(logit[c] - mx)`):

```cpp
void kwsInfer(const float *pfWin, float *pfProb) {
  static float bufA[KWS_T * 32], bufB[KWS_T * 32];
  int n1, n2, n3, n4;
  prvConv(pfWin, KWS_T, KWS_NM, bufA, &n1, 32, 1, &kConv1W[0][0][0], kConv1B);
  prvConv(bufA,  n1,    32,     bufB, &n2, 48, 2, &kConv2W[0][0][0], kConv2B);
  prvConv(bufB,  n2,    48,     bufA, &n3, 64, 2, &kConv3W[0][0][0], kConv3B);
  prvConv(bufA,  n3,    64,     bufB, &n4, 64, 1, &kConv4W[0][0][0], kConv4B);

  float feat[128];
  for (int c = 0; c < 64; c++) {
    float s = 0, m = bufB[c];
    for (int t = 0; t < n4; t++) {
      float v = bufB[t * 64 + c];
      s += v;
      if (v > m) m = v;
    }
    feat[c] = s / n4;
    feat[64 + c] = m;
  }
  // Linear 128 -> 5 + Softmax ...
}
```

---

## 3. Streaming Peak-Hold Decoder & Order-Independent Commands

Because the CNN runs every 4 frames (**64 ms**), a single spoken word triggers multiple overlapping windows.
- **Peak-Hold Decoder (`kwsDecode`)**: tracks the highest keyword probability above `KWS_THETA = 0.5`. Once `KWS_HOLD = 3` consecutive windows (~192 ms) pass without a stronger peak, the keyword event is emitted once.
- **Order-Independent Command State Machine (`apps/voice_cnn/main.cpp`)**:
  - Saying a colour (`green` / `blue`) sets `iTarget`; saying an action (`on` / `off`) sets `iAction`.
  - If both arrive in **either order** within `2.5 s` (*"blue led on"* or *"switch on blue"*), the LED command executes immediately.
  - A lone *"on"* or *"off"* waits briefly (`LONE_ACTION_MS`) and then acts on the last-controlled LED (`iLastLed`).

---

## 4. Bit-Exact Python ↔ C++ Parity Verification (`tools/check_cnn.py`)

Before flashing a single byte to the microcontroller, `tools/check_cnn.py` compiles the **exact firmware C++ file** (`common/kws_cnn.cpp`) natively on the host with `c++ -O2` (`tools/host_test/cnn_host.cpp`), feeds it real `int16` recordings from `dataset_raw/`, and asserts window-by-window parity against PyTorch:

```text
largest probability difference C++ vs PyTorch: 4.00e-06
windows where the predicted class differs:     0
utterances with identical decoder events:      100%
```

> [!TIP]
> **Lesson on live scoring (`pixi run cnn-test`):** An early timer-based evaluator aligned board events to fixed prompt windows and misreported **8% accuracy** whenever a speaker started slightly early or late. Switching to **global edit-distance alignment** between the emitted keyword stream and the prompt stream revealed the true live on-board performance: **90% keyword accuracy and 93% exact LED command accuracy**.

---

## Honest Limitations & Next Steps

- **Single-speaker dataset**: trained and tested on one speaker in one room — multi-speaker generalization is the next priority (using MSWC or multi-speaker captures).
- **Close-word suppression**: a keyword spoken within ~190 ms of a stronger keyword can be swallowed by the single-candidate peak-hold decoder (fix: allow colour and action candidates to track independently).
- **Further optimization**: `int8` quantization with ARM **CMSIS-NN** would shrink weights 4× (~30 KB) and cut inference time even further.
