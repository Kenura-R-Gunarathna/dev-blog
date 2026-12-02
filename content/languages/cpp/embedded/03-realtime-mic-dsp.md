---
title: "Real-Time Audio DSP in C: Biquads, Noise Gate & Soft Limiter"
date: 2026-12-02
description: "Build a zero-allocation 44.1 kHz microphone DSP chain on ESP32-S3: Butterworth high-pass and low-pass biquad filters, hysteresis noise gate, soft peak limiter, and per-second dBFS diagnostics."
tags: [cpp, c, embedded, esp32, dsp, audio]
lang: cpp
topic: embedded
---

# Real-Time Audio DSP in C: Biquads, Noise Gate & Soft Limiter

Raw I2S MEMS microphone data contains DC offset, low-frequency rumble/hum, high-frequency hiss, and peaks that easily clip 16-bit DACs. Because the ESP32-S3 has a hardware single-precision FPU (`float`), we can run a clean, zero-allocation **5-stage DSP chain** at 44.1 kHz right inside the audio task:

```text
INMP441 (24-bit in 32-bit slot)
  └─► float [-1.0, +1.0]
        └─► 120 Hz High-Pass Biquad (kills DC, hum & rumble feedback)
              └─► 7 kHz Low-Pass Biquad (kills hiss above voice band)
                    └─► Hysteresis Noise Gate (mutes between words)
                          └─► Gain (dB)
                                └─► Soft Limiter (-6 dBFS ceiling)
                                      └─► int16_t -> MAX98357A speakers
```

---

## 1. Butterworth Biquad Filter (RBJ Cookbook, Transposed Direct Form II)

A single `biquad_t` struct handles both high-pass (120 Hz) and low-pass (7 kHz) Butterworth ($Q = 0.7071$) filtering in 5 multiplies and 4 adds per sample:

```c
#include <math.h>
#include <stdbool.h>

typedef struct {
    float b0, b1, b2, a1, a2;
    float z1, z2;
} biquad_t;

/* RBJ Audio EQ Cookbook Butterworth (Q = 1/sqrt(2) ≈ 0.7071) */
static void biquad_design(biquad_t *f, bool highpass, float hz, float fs)
{
    float w0    = 2.0f * (float)M_PI * hz / fs;
    float c     = cosf(w0);
    float alpha = sinf(w0) / (2.0f * 0.70710678f);
    float a0    = 1.0f + alpha;

    if (highpass) {
        f->b0 =  (1.0f + c) / 2.0f / a0;
        f->b1 = -(1.0f + c) / a0;
    } else {
        f->b0 =  (1.0f - c) / 2.0f / a0;
        f->b1 =  (1.0f - c) / a0;
    }
    f->b2 = f->b0;
    f->a1 = -2.0f * c / a0;
    f->a2 = (1.0f - alpha) / a0;
    f->z1 = f->z2 = 0.0f;
}

static inline float biquad_run(biquad_t *f, float x)
{
    float y = f->b0 * x + f->z1;
    f->z1   = f->b1 * x - f->a1 * y + f->z2;
    f->z2   = f->b2 * x - f->a2 * y;
    return y;
}
```

---

## 2. Converting 24-Bit INMP441 Samples, Noise Gate & Soft Limiter

The INMP441 outputs a **24-bit signed sample MSB-aligned inside a 32-bit word**. Shifting right by 8 (`raw >> 8`) sign-extends the 24-bit integer, and multiplying by `1.0f / 8388608.0f` ($2^{-23}$) normalizes it to $[-1.0, +1.0]$.

- **Hysteresis Noise Gate**: opens above `MIC_GATE_OPEN_DB` (`-58 dBFS`), holds for `250 ms` after speech drops below `MIC_GATE_CLOSE_DB` (`-64 dBFS`), and smoothly ramps gain over `3 ms` open / `80 ms` close so there are no clicks or pops.
- **Soft Peak Limiter**: instant attack (`lim_env = max(abs(y), lim_env * lim_rel)`), 50 ms exponential release, scaling `y` smoothly down to `MIC_OUT_CEIL_DB` (`-6 dBFS`) instead of harsh hard clipping.

```c
static inline float db_to_lin(float db) { return powf(10.0f, db / 20.0f); }
static inline float lin_to_db(float x)  { return 20.0f * log10f(x + 1e-9f); }
static inline float smooth_coef(float sec, float fs) { return 1.0f - expf(-1.0f / (sec * fs)); }

static inline int16_t dsp_process(mic_dsp_t *d, int32_t raw)
{
    /* 1. 24-bit MSB-aligned in 32-bit slot -> float [-1.0, +1.0] */
    float x = (float)(raw >> 8) * (1.0f / 8388608.0f);

    /* 2. High-pass (120 Hz, also removes DC) + Low-pass (7 kHz) */
    x = biquad_run(&d->hpf, x);
    x = biquad_run(&d->lpf, x);

    float ax = fabsf(x);
    if (ax > d->st_in_pk) d->st_in_pk = ax;

    /* 3. Envelope follower + hysteresis noise gate */
    d->env += (ax - d->env) * (ax > d->env ? d->env_att : d->env_rel);
    if (d->env > d->open_th) {
        d->open = true;
        d->hold = d->hold_max;
    } else if (d->env < d->close_th) {
        if (d->hold > 0) d->hold--;
        else d->open = false;
    } else if (d->open) {
        d->hold = d->hold_max;
    }
    float target = d->open ? 1.0f : MIC_GATE_FLOOR;
    d->gate_g += (target - d->gate_g) * (target > d->gate_g ? d->g_open : d->g_close);
    if (d->open) d->st_gate++;

    /* 4. Apply gain + gate */
    float y = x * d->gain * d->gate_g;

    /* 5. Soft limiter (instant attack, 50 ms release, -6 dBFS ceiling) */
    float ay = fabsf(y);
    d->lim_env = (ay > d->lim_env) ? ay : d->lim_env * d->lim_rel;
    if (d->lim_env > d->ceil) {
        y *= d->ceil / d->lim_env;
        d->st_lim++;
    }

    float ao = fabsf(y);
    if (ao > d->st_out_pk) d->st_out_pk = ao;
    d->st_n++;
    return (int16_t)(y * 32767.0f);
}
```

---

## 3. Built-In 1 Hz Diagnostics Log (Diagnosing Feedback & Dropouts)

Logging one summary line per second in mic mode makes hardware and acoustic bugs immediately obvious:

```text
raw slot L -26.3 / R -25.5 dBFS | mic in -44.9 dBFS | out -44.9 dBFS | gate open 100% | limiting 0% | clipped 0 | dropouts tx 0 rx 0
```

| Field | How to Read It |
|---|---|
| `raw slot L / R` | Unfiltered peak per I2S slot — confirms which slot the mic is wired to |
| `mic in` | Post-filter peak before gain — measure in a silent room to pick `MIC_GATE_OPEN_DB` |
| `gate open %` | `0%` while talking = threshold too high; `100%` while silent = threshold too low or feedback |
| `limiting %` | `100%` while silent = **acoustic feedback howl** (speaker → mic loop capped at `-6 dBFS`)! Lower `MIC_GAIN_DB` or separate mic & speaker |
| `dropouts tx / rx` | Must stay **`0`** — non-zero means DMA buffer/slot-mode misconfiguration |
