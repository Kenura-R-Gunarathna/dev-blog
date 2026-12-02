---
title: "01. Bare-Metal CMake, FreeRTOS & PDM Mic Pitfalls"
date: 2026-12-02
description: "Building Seeed XIAO nRF52840 Sense firmware with CMake + Ninja instead of Arduino IDE, structuring FreeRTOS audio/CNN/LED tasks, and solving two subtle PDM microphone hardware bugs."
tags: [cpp, embedded, cmake, freertos, nrf52840, pdm]
lang: cpp
topic: embedded
project: xiao-voice-kws
---

# 01. Bare-Metal CMake, FreeRTOS & PDM Mic Pitfalls

## 1. Ditching the Arduino IDE for CMake + Ninja + `clangd`

Instead of building inside the Arduino IDE, `cmake/xiao_nrf52840.cmake` compiles the Seeed nRF52 core (FreeRTOS, TinyUSB, PDM, I2C) into a static library and links any selected `apps/<APP>/main.cpp` plus shared `common/*.cpp` modules against it:

```cmake
cmake_minimum_required(VERSION 3.16)
set(CMAKE_TOOLCHAIN_FILE "${CMAKE_CURRENT_SOURCE_DIR}/cmake/toolchain.cmake" CACHE FILEPATH "")
project(dsp_and_fft LANGUAGES C CXX ASM)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)  # generates compile_commands.json for clangd

include(cmake/xiao_nrf52840.cmake)
set(APP blink_demo CACHE STRING "Which apps/<name> to build")
include_directories(common)
file(GLOB COMMON_SRC common/*.cpp)
xiao_add_firmware(${APP} apps/${APP}/main.cpp ${COMMON_SRC})
```

This gives you:
- **Multi-app builds** (`make APP=audio_capture | voice_dsp | voice_cnn flash`) in isolated `build/<app>/` directories.
- **Full `clangd` IDE intelligence** via `compile_commands.json`.
- **Host-compilable shared DSP/ML code**: keeping `common/voice_features.cpp` and `common/kws_cnn.cpp` free of Arduino headers lets the exact same `.cpp` files compile natively on macOS/Linux for automated parity testing.

---

## 2. Two PDM Microphone Hardware Lessons That Cost Real Time

### Lesson A: Silent Driver Shutdown on Buffer Overflow (~16 ms) & Boot Stall
The nRF52840 PDM driver uses a tiny 512-byte buffer. If no task drains it within **~16 ms**, the driver **switches the mic off permanently** — and on cold boot, the first `xAudioBegin()` delivers one empty buffer and stalls.

**Solution:** Start the mic **inside `vAudioTask`** (never in `setup()`), poll continuously every 1 ms, and run a **250 ms audio watchdog** that cleanly restarts PDM if samples stop arriving:

```cpp
bMicOk = xAudioBegin();
TickType_t xLastAudio = xTaskGetTickCount();

for (;;) {
  size_t xGot = xAudioRead(sFrame + xFilled, 256 - xFilled);
  xFilled += xGot;
  if (xGot > 0) xLastAudio = xTaskGetTickCount();
  if (xFilled < 256) {
    if (xTaskGetTickCount() - xLastAudio > pdMS_TO_TICKS(250)) {
      vAudioEnd();
      vTaskDelay(pdMS_TO_TICKS(150));
      bMicOk = xAudioBegin();
      xFilled = 0; xLastAudio = xTaskGetTickCount(); ulDbgRestarts++;
      iSettle = SETTLE_FRAMES;
    }
    vTaskDelay(pdMS_TO_TICKS(1));
    continue;
  }
  // ... process 256-sample frame (16 ms)
}
```

### Lesson B: Mic Start-Up DC Swing
Every time the PDM mic starts, its DC offset drifts by hundreds of counts over the first ~1 second and the initial frames are noisy. To prevent garbage features:
- Recorded dataset clips skip the first **20 frames** (`VF_TRAIN_SKIP_FRAMES = 20`).
- Live firmware waits `SETTLE_FRAMES` after boot/restart before emitting predictions.
- Every 256-sample frame subtracts its own mean (**per-frame DC removal**) before windowing and FFT.

---

## 3. FreeRTOS Concurrency Architecture

The firmware splits work across three FreeRTOS tasks with strict priority ordering:

| Task | Priority | Stack | Responsibility |
|---|---|---|---|
| `vAudioTask` | **3** (highest) | 384 words | Never misses a PDM read; computes 1 log-mel row per 16 ms into `sMelRing[42][32]` |
| `vCnnTask` | **2** | 512 words | Wakes every 4 frames (64 ms) via `xWindowReady` binary semaphore; copies ring snapshot, runs CNN + decoder |
| `vLedTask` | **2** | 128 words | Receives `LedCommand_t` structs from `xLedQueue` and toggles the green/blue LEDs |

A tiny `taskENTER_CRITICAL()` / `taskEXIT_CRITICAL()` block guards the 32-float row write and 42-row `memcpy` snapshot so `vCnnTask` never reads a half-written spectrogram row while `vAudioTask` stays deterministic.

---

## 4. Collecting Training Data Directly From the Board

Rather than recording on a laptop mic (which has a completely different frequency response than the XIAO's on-board PDM mic), `apps/audio_capture` streams 1-second 16 kHz clips straight over USB serial on demand:

- `pixi run tui` (Textual TUI) / `pixi run record` — record, audition, reversibly delete (`dataset/_trash/`), and mix background noise.
- Collected ~100 clips each for **`on`**, **`off`**, **`green`**, **`blue`**, and **`noise`** (claps, typing, room silence).
