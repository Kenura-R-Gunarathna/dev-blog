---
title: "03. Data Processing, Log-Mel Features & Synthetic Sentences"
date: 2026-12-02
description: "Complete breakdown of the audio data pipeline in tools/kws.py: PDM start-up trimming, utterance extraction, 32-band log-mel spectrograms, synthetic sentence generation, IGNORE-zone labelling, and SpecAugment."
tags: [python, dsp, fft, audio, data-processing, tinyml, nrf52840]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# 03. Data Processing, Log-Mel Features & Synthetic Sentences

Good TinyML models are won in the data pipeline long before training starts. In `tools/kws.py`, every design decision — from trimming PDM start-up noise to marking ambiguous keyword edges as `IGNORE` — directly mirrors what the nRF52840 microphone produces at runtime.

---

## 1. Framing & Log-Mel Spectrogram (`logmel`)

Audio is captured at **16 kHz, 16-bit mono** and sliced into non-overlapping **256-sample frames (16 ms)**. Each frame is converted into **32 log-mel energy bands** spanning `100 Hz – 7600 Hz`:

1. Subtract the frame's own mean (per-frame DC removal, defeating the PDM mic's DC drift).
2. Multiply by `np.hanning(256)`.
3. Compute the one-sided power spectrum `|rfft(d)|^2` (129 frequency bins, 62.5 Hz spacing).
4. Project onto 32 triangular mel filters and convert to dB: `10 * log10(power + 1.0)`.

```python
NM, W = 32, 42  # 32 mel bands, 42-frame sliding window (0.672 s)

def _mel_fb(nb=NM, lo=100, hi=7600, n=256, fs=16000):
    hz2m = lambda f: 2595 * np.log10(1 + f / 700)
    m2hz = lambda m: 700 * (10 ** (m / 2595) - 1)
    pts = m2hz(np.linspace(hz2m(lo), hz2m(hi), nb + 2))
    bins = np.fft.rfftfreq(n, 1 / fs)
    fb = np.zeros((nb, len(bins)))
    for i in range(nb):
        a, b, c = pts[i:i + 3]
        fb[i] = np.clip(np.minimum((bins - a) / (b - a), (c - bins) / (c - b)), 0, None)
    return fb

FB, HANN = _mel_fb(), np.hanning(256)

def logmel(fr):
    """(frames, 256) samples -> (frames, 32) log-mel in dB."""
    d = (fr - fr.mean(1, keepdims=True)) * HANN
    return (10 * np.log10(np.abs(np.fft.rfft(d, axis=1)) ** 2 @ FB.T + 1.0)).astype(np.float32)
```

> [!NOTE]
> `common/kws_cnn.cpp::kwsMelFrame` implements this **exact** equation in C++ (including `2595 * log10(1 + f/700)` and `+ 1.0f` floor), which is why Python and C++ probabilities agree to `4e-6`.

---

## 2. Cleaning & Pooling Raw Recordings (`Pool`)

Three data sources are combined into one clean word & background pool:

1. **Isolated keywords (`dataset/{blue,green,off,on}/*.wav`)**: slice `[20:62]` to discard the first 20 frames (320 ms) of PDM start-up transient, then trim to the active speech core (`frame_rms > 150` with ±1 frame margin), keeping only clips between `6` and `40` frames (`96–640 ms`).
2. **Board-captured live windows (`dataset_live/`)**: filler words (*"switch"*, *"turn"*, *"please"*, *"led"*, *"light"*, *"the"*) are pooled into `words["other"]`, alongside sharp impulsive noises (`frame_rms > 300`, `3–30` frames) from `dataset/noise/`.
3. **True quiet room background (`self.bg`)**: individual frames from `dataset/noise/*.wav` (after frame 25) with `frame_rms < 25` are collected into a background frame bank used to synthesize realistic silence and inter-word gaps.

---

## 3. Synthesizing 2,500 Continuous Sentences (`Pool.sentence`)

Because manually timestamping thousands of continuous sentences is slow, `Pool.sentence()` synthesizes realistic continuous speech with **exact known word spans `(start_frame, end_frame, cls)`**:

```python
def sentence(self, rng):
    text = PROMPTS[rng.integers(len(PROMPTS))]
    frames = self.background(rng, rng.integers(12, 35))   # random leading silence
    spans = []
    for tok in text.split():
        cls = tok if tok in KW else "other"
        # Log-uniform volume jitter: 0.35x .. 2.0x
        w = self.words[cls][rng.integers(len(self.words[cls]))] * np.exp(
            rng.uniform(np.log(0.35), np.log(2.0))
        )
        s = len(frames)
        frames += list(np.clip(w, -32768, 32767))
        spans.append((s, len(frames), cls))
        frames += self.background(rng, rng.integers(0, 8))  # 0..128 ms gap between words
    frames += self.background(rng, rng.integers(15, 35))    # trailing silence
    return np.array(frames), spans
```

---

## 4. Boundary Ambiguity & `IGNORE = -1` Margins (`frame_targets`)

A subtle bug in sliding-window keyword spotting is labelling every frame right up to a word's edge as `bg`: when a 42-frame window is centered 2 frames outside *"blue"*, 90% of *"blue"* is still inside the window!

`frame_targets()` solves this with a two-pass margin around every keyword span `[a, b]`:
- **Ambiguous zone (`[a - 8 : b + 8]`)** → marked `IGNORE = -1` (excluded from training loss).
- **Clean keyword core (`[a + 3 : b - 3]`)** → labelled as the keyword class (`1..4`).
- **Everything else** (silence + filler words `"other"`) → labelled `bg (0)`.

```python
def frame_targets(T, spans):
    cls = np.zeros(T, dtype=np.int64)
    for a, b, c in spans:
        if c in KW:
            cls[max(a - 8, 0):b + 8] = IGNORE         # skip ambiguous edges
    for a, b, c in spans:
        if c in KW:
            cls[a + 3:b - 3] = CLASSES.index(c)       # crisp keyword interior
    return cls
```

---

## 5. Per-Band Normalization & On-the-Fly Augmentation

### Per-Band Z-Score Normalization
Mean `MU` (32 floats) and standard deviation `SD + 1e-3` (32 floats) are computed across all 2,500 synthetic sentences and saved to `models/kws_norm.npz` (and exported to `kKwsMean` / `kKwsStd` in C++):

$$
L_{\text{norm}}[t, m] = \frac{L[t, m] - \mu_m}{\sigma_m + 10^{-3}}
$$

### SpecAugment + Gain + Noise (`Trainer.augment`)
Every training batch of `(N, 32, 42)` normalized log-mel windows undergoes three fast GPU/CPU augmentations:
1. **Global gain jitter**: `±8 dB` added in dB space (`uniform(-8, 8) / SD`).
2. **Additive Gaussian noise**: `0.15 * randn_like(X)` for robustness to mic/room variance.
3. **SpecAugment masking**: 50% probability of zeroing up to 3 contiguous mel bands (frequency mask), and 50% probability of zeroing up to 3 contiguous time frames (time mask).

---

## 6. Extracting Real Continuous Test/Fine-Tune Sessions (`load_real`)

Real continuous sessions recorded by `pixi run raw` (`dataset_raw/session_*.wav` + `.json` prompt timestamps) are segmented automatically:
- Detect utterance bursts where `frame_rms > 300`, extending until 38 consecutive frames stay below `120`.
- Match each prompt's `[start, end]` timestamps to utterances; discard prompts with 0 or 2+ bursts (keeps only clean single-utterance recordings).
- Pad each utterance with `[-25, +30]` frames of surrounding context so sliding windows can enter and exit cleanly.
