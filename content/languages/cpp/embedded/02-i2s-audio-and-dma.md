---
title: "Dual I2S Audio (MAX98357A + INMP441), DMA & Debounced GPIO"
date: 2026-12-02
description: "Configure ESP32-S3 dual I2S controllers (TX speakers + RX MEMS mic), fix the INMP441 mono-mode DMA overflow bug, size low-latency DMA buffers, and debounce GPIO mode switching."
tags: [cpp, c, embedded, esp32, i2s, audio]
lang: cpp
topic: embedded
---

# Dual I2S Audio (MAX98357A + INMP441), DMA & Debounced GPIO

The ESP32-S3 has **two independent I2S controllers** (`I2S_NUM_0` and `I2S_NUM_1`). Running speakers on `I2S_NUM_0` (16-bit stereo TX) and the INMP441 microphone on `I2S_NUM_1` (32-bit stereo RX) keeps bit-widths and clock lifecycles completely decoupled.

---

## 1. Wiring & Power Rules

| ESP32-S3 Pin | Connects To | Notes |
|---|---|---|
| `5V` | Both MAX98357A `VIN` | Recommended over 3.3 V (prevents brownouts on loud bass & keeps switching noise off the mic) |
| `3V3` | INMP441 `VDD` | **Never connect INMP441 to 5 V** |
| `GND` | Common GND + INMP441 `L/R` | `L/R -> GND` selects left slot (`MIC_SLOT = 0`) |
| `GPIO 5 / 6 / 7` | Both MAX98357A `BCLK / LRC / DIN` | `I2S_NUM_0` TX |
| `GPIO 15 / 16 / 17` | INMP441 `SCK / WS / SD` | `I2S_NUM_1` RX |
| `GPIO 4` | Jumper / button to `GND` | Internal pull-up: `HIGH` = song, `LOW` = live mic |

> [!CAUTION]
> **MAX98357A speaker terminals (`+` / `-`) are bridged Class-D outputs — never tie either speaker terminal to `GND`.** Leave `SD` and `GAIN` floating for always-on L+R mix at 9 dB gain.

---

## 2. Low-Latency DMA Sizing & `IRAM_ATTR` Dropout Counters

Large DMA buffers add noticeable mic-to-speaker echo (~60 ms). Shrinking the descriptors to `6 × 160` frames on TX and `4 × 128` frames on RX cuts round-trip latency to **~25 ms** at 44.1 kHz, while `IRAM_ATTR` callbacks count any TX underruns or RX overflows directly from the DMA ISR:

```c
#include "esp_attr.h"
#include "driver/i2s_std.h"
#include "driver/gpio.h"

#define TX_DMA_DESC    6
#define TX_DMA_FRAMES  160
#define MIC_FRAMES     128

static i2s_chan_handle_t s_tx, s_rx;
static volatile uint32_t s_tx_underruns, s_rx_overflows;

static IRAM_ATTR bool on_tx_underrun(i2s_chan_handle_t h, i2s_event_data_t *e, void *ctx)
{
    s_tx_underruns++;
    return false;
}

static IRAM_ATTR bool on_rx_overflow(i2s_chan_handle_t h, i2s_event_data_t *e, void *ctx)
{
    s_rx_overflows++;
    return false;
}
```

---

## 3. Initializing Speaker TX (`I2S_NUM_0`) & Mic RX (`I2S_NUM_1`)

```c
static void speaker_init(uint32_t rate)
{
    i2s_chan_config_t cc = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    cc.dma_desc_num  = TX_DMA_DESC;
    cc.dma_frame_num = TX_DMA_FRAMES;
    cc.auto_clear    = true; // output silence instead of repeating stale audio on pause
    ESP_ERROR_CHECK(i2s_new_channel(&cc, &s_tx, NULL));

    i2s_std_config_t sc = {
        .clk_cfg  = I2S_STD_CLK_DEFAULT_CONFIG(rate),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
        .gpio_cfg = {
            .mclk = I2S_GPIO_UNUSED, .bclk = PIN_I2S_BCLK, .ws = PIN_I2S_LRC,
            .dout = PIN_I2S_DOUT,    .din  = I2S_GPIO_UNUSED,
        },
    };
    ESP_ERROR_CHECK(i2s_channel_init_std_mode(s_tx, &sc));
    i2s_event_callbacks_t cb = { .on_send_q_ovf = on_tx_underrun };
    ESP_ERROR_CHECK(i2s_channel_register_event_callback(s_tx, &cb, NULL));
    ESP_ERROR_CHECK(i2s_channel_enable(s_tx));
}
```

### The INMP441 Stereo-RX Fix (Avoiding 344 RX Overflows/sec)

> [!WARNING]
> **Real bug hit during bring-up:** Configuring the INMP441 RX channel as `I2S_SLOT_MODE_MONO` (32-bit) caused the driver to still deliver **both** interleaved L+R slots while our code read only half the data — resulting in `344 rx overflows/sec` (`44100 / 128`, every single DMA buffer dropped!) and harsh, crackly audio.

**Fix:** Always configure INMP441 RX as **`I2S_SLOT_MODE_STEREO`** (32-bit slots), enable the internal pull-down on `SD` (because INMP441 tri-states `SD` during its unused slot), and pick `MIC_SLOT` (`0` = L, `1` = R) explicitly in software:

```c
static void mic_init(uint32_t rate)
{
    i2s_chan_config_t cc = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_1, I2S_ROLE_MASTER);
    cc.dma_desc_num  = 4;
    cc.dma_frame_num = MIC_FRAMES;
    ESP_ERROR_CHECK(i2s_new_channel(&cc, NULL, &s_rx));

    i2s_std_config_t sc = {
        .clk_cfg  = I2S_STD_CLK_DEFAULT_CONFIG(rate),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_STEREO),
        .gpio_cfg = {
            .mclk = I2S_GPIO_UNUSED, .bclk = PIN_MIC_SCK, .ws = PIN_MIC_WS,
            .dout = I2S_GPIO_UNUSED, .din  = PIN_MIC_SD,
        },
    };
    ESP_ERROR_CHECK(i2s_channel_init_std_mode(s_rx, &sc));
    i2s_event_callbacks_t cb = { .on_recv_q_ovf = on_rx_overflow };
    ESP_ERROR_CHECK(i2s_channel_register_event_callback(s_rx, &cb, NULL));

    /* INMP441 tri-states SD during the unused slot; pull-down keeps it cleanly at 0 */
    gpio_pulldown_en(PIN_MIC_SD);
}
```

---

## 4. Runtime Sample-Rate Switching & 3-Sample Debounced GPIO

If an MP3 changes sample rate, disable the I2S channel, reconfigure its clock, and re-enable:

```c
static void speaker_set_rate(uint32_t hz)
{
    i2s_std_clk_config_t clk = I2S_STD_CLK_DEFAULT_CONFIG(hz);
    ESP_ERROR_CHECK(i2s_channel_disable(s_tx));
    ESP_ERROR_CHECK(i2s_channel_reconfig_std_clock(s_tx, &clk));
    ESP_ERROR_CHECK(i2s_channel_enable(s_tx));
}
```

And to filter out mechanical contact bounce from a hand-held jumper wire on `GPIO 4`, require 3 consecutive identical reads before flipping state:

```c
static bool button_held(void)
{
    static bool state = false;
    static int same = 0;
    bool raw = gpio_get_level(PIN_MIC_BTN) == 0;
    if (raw == state) {
        same = 0;
    } else if (++same >= 3) {
        state = raw;
        same = 0;
    }
    return state;
}
```
