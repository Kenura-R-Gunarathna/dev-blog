---
title: "Flash Audio Formats, minimp3 & Hardware Pitfalls"
date: 2026-12-02
description: "Stream MP3 frames directly from ESP32-S3 flash with minimp3, compare PCM, IMA ADPCM, MP3, and Opus for embedded robot voice packs, and avoid common hardware bring-up traps."
tags: [cpp, c, embedded, esp32, audio]
lang: cpp
topic: embedded
---

# Flash Audio Formats, `minimp3` & Hardware Pitfalls

## 1. Streaming MP3 from Memory-Mapped Flash (`minimp3`)

With the `music` flash partition mapped to `const uint8_t *mp3`, decoding each frame takes zero dynamic allocation — just one `mp3dec_t` state struct and two static `int16_t` frame buffers. Fixed-point volume scaling (`(sample * VOLUME) >> 8`) avoids float conversions on the playback hot path, and the blocking `i2s_channel_write(..., portMAX_DELAY)` naturally paces playback in real time:

```c
mp3dec_init(&s_dec);
size_t pos = 0;

while (pos < mp3_len) {
    if (mic_service(rate)) continue; // pause song seamlessly, keep exact byte offset

    mp3dec_frame_info_t info;
    int samples = mp3dec_decode_frame(&s_dec, mp3 + pos, mp3_len - pos, s_pcm, &info);
    if (info.frame_bytes == 0) break;
    pos += info.frame_bytes;
    if (samples == 0) continue;

    if ((uint32_t)info.hz != rate) {
        rate = info.hz;
        speaker_set_rate(rate);
    }

    if (info.channels == 1) {
        for (int i = 0; i < samples; i++) {
            int16_t s = (int16_t)((s_pcm[i] * VOLUME) >> 8);
            s_out[2 * i] = s_out[2 * i + 1] = s; // duplicate mono to L & R
        }
    } else {
        for (int i = 0; i < samples * 2; i++) {
            s_out[i] = (int16_t)((s_pcm[i] * VOLUME) >> 8);
        }
    }

    size_t written;
    i2s_channel_write(s_tx, s_out, samples * 2 * sizeof(int16_t), &written, portMAX_DELAY);
}
```

> [!TIP]
> Even during the 1.5-second pause between song repeats, don't use a single blocking `vTaskDelay(1500)` — loop in 10 ms slices calling `mic_service(rate)` so the live microphone responds immediately at any time.

---

## 2. Choosing Embedded Audio Formats & Containers

Sizes below are for **1 minute of mono speech**:

| Format | Size / min | Decode CPU | Best Use Case |
|---|---|---|---|
| **PCM WAV (16 kHz, 16-bit)** | 1.92 MB | None | Tiny UI clicks, sound effects, **ML training data** |
| **IMA ADPCM (16 kHz)** | **0.48 MB** | Very low | **Short robot voice prompts** (4:1 smaller, trivial decoder) |
| **MP3 (128 kbps stereo)** | 0.96 MB | Low (`minimp3`) | Music playback from flash |
| **MP3 (48 kbps mono)** | 0.36 MB | Low (`minimp3`) | Speech when reusing one decoder |
| **Opus (16–24 kbps)** | 0.12–0.18 MB | Higher | Long spoken text / smallest flash footprint |

### Container Progression for Robot Prompts
1. **Single raw blob** (`"MP3S" + uint32 len + data`) — simplest for one looping track.
2. **Indexed Voice Pack (`VPK1`)** — header + table of `(id, codec, sample_rate, offset, length)` + concatenated clips so firmware just calls `play_clip(ID)`.
3. **LittleFS partition** — real named files, power-loss safe, update single clips over Wi-Fi/USB without reflashing the whole pack.
4. **SD card** — gigabytes of audio when you outgrow on-chip flash.

---

## 3. Field-Tested Hardware & Audio Pitfalls

| Symptom | Root Cause | Fix |
|---|---|---|
| **Crackly/gritty mic + `dropouts rx 344`** | `I2S_SLOT_MODE_MONO` still delivered both L/R slots interleaved | Switch RX to `I2S_SLOT_MODE_STEREO`, pull down `SD`, pick `MIC_SLOT` in software |
| **Steady high-pitched whine in mic mode** | Acoustic feedback loop (`speaker → mic → speaker`) held at `-6 dBFS` by limiter | Lower `MIC_GAIN_DB` (e.g. `12 dB → 0 dB`), separate mic/speakers, or add ESP-SR AEC |
| **Board resets on loud bass** | Two MAX98357A amps + ESP32-S3 overloaded the 3.3 V onboard LDO (~0.8 A) | Power MAX98357A `VIN` from **`5V`**; keep INMP441 alone on **`3V3`** |
| **Mic only hears within ~1 cm** | Inverse-square law (~6 dB loss per doubling of distance) + `0 dB` gain | Check INMP441 sound port isn't blocked, add AGC, or use an AEC mic array (e.g. ReSpeaker / ESP-SR) |
| **Hard distortion when talking loudly** | Hard clipping at `±1.0` + full-scale signal hitting 3.3 V amps | Enable soft limiter (`MIC_OUT_CEIL_DB = -6 dBFS`, instant attack, 50 ms release) |
| **INMP441 floating slot noise** | INMP441 tri-states `SD` on its unused channel slot | Call `gpio_pulldown_en(PIN_MIC_SD)` and tie `L/R` firmly to `GND` or `3V3` |
