---
title: "Project Layout, Custom Partitions & Memory-Mapped Flash"
date: 2026-12-02
description: "Configure ESP32-S3 flash partitions, flash binary assets automatically via CMake, memory-map flash with esp_partition_mmap, and pin high-stack FreeRTOS tasks to Core 1."
tags: [cpp, c, embedded, esp32, esp-idf, freertos]
lang: cpp
topic: embedded
---

# Project Layout, Custom Partitions & Memory-Mapped Flash

An ESP-IDF project is driven by three declarative files — `sdkconfig.defaults`, `partitions.csv`, and top-level `CMakeLists.txt` — which let you carve out megabytes of raw flash for audio/ML assets and read them directly as a `const uint8_t*` pointer with zero RAM copy.

---

## 1. `sdkconfig.defaults` (Reproducible Chip & Compiler Settings)

Commit `sdkconfig.defaults` (instead of relying on manual `menuconfig` clicks) so every clean build gets 240 MHz CPU speed, `-O2` optimization, 8 MB flash, and your custom partition table:

```ini
CONFIG_IDF_TARGET="esp32s3"
CONFIG_ESPTOOLPY_FLASHSIZE_8MB=y
CONFIG_PARTITION_TABLE_CUSTOM=y
CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="partitions.csv"
CONFIG_ESP_DEFAULT_CPU_FREQ_MHZ_240=y
CONFIG_COMPILER_OPTIMIZATION_PERF=y
CONFIG_ESP_MAIN_TASK_STACK_SIZE=8192
```

---

## 2. `partitions.csv` (Custom 6.4 MiB Data Partition)

Define a custom `data` partition (subtype `0x40`) starting at `0x190000` right after the 1.5 MiB `factory` app slot:

```csv
# Name,   Type, SubType, Offset,   Size
nvs,      data, nvs,     0x9000,   0x6000
phy_init, data, phy,     0xf000,   0x1000
factory,  app,  factory, 0x10000,  0x180000
music,    data, 0x40,    0x190000, 0x670000
```

> [!TIP]
> On a **4 MB flash board**, set `CONFIG_ESPTOOLPY_FLASHSIZE_4MB=y` and shrink `music` to `0x270000` (~2.4 MiB).

---

## 3. Auto-Flash Binary Assets from `CMakeLists.txt`

Hook `esptool_py_flash_to_partition` in your root `CMakeLists.txt` so `idf.py flash` writes both your firmware and your binary asset (`music/music.bin`) in one command:

```cmake
cmake_minimum_required(VERSION 3.16)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(mp3_player)

set(MUSIC_BIN "${CMAKE_CURRENT_SOURCE_DIR}/music/music.bin")
if(EXISTS "${MUSIC_BIN}")
    esptool_py_flash_to_partition(flash "music" "${MUSIC_BIN}")
else()
    message(WARNING "music/music.bin not found - run: python3 tools/prepare_song.py <song.mp3>")
endif()
```

---

## 4. Zero-Copy Flash Reads with `esp_partition_mmap`

Instead of copying megabytes of MP3 data into precious SRAM, map the flash partition directly into the ESP32-S3's data address space and verify a tiny 8-byte header (`"MP3S"` + little-endian `uint32_t` length):

```c
#include <string.h>
#include "esp_partition.h"
#include "esp_log.h"

const esp_partition_t *part = esp_partition_find_first(
    ESP_PARTITION_TYPE_DATA, 0x40, "music"
);
if (!part) {
    ESP_LOGE(TAG, "No 'music' partition. Check partitions.csv / sdkconfig.");
    vTaskDelete(NULL);
}

const uint8_t *flash;
esp_partition_mmap_handle_t map;
ESP_ERROR_CHECK(esp_partition_mmap(
    part, 0, part->size, ESP_PARTITION_MMAP_DATA,
    (const void **)&flash, &map
));

uint32_t mp3_len;
memcpy(&mp3_len, flash + 4, 4);
if (memcmp(flash, "MP3S", 4) != 0 || mp3_len == 0 || mp3_len > part->size - 8) {
    ESP_LOGE(TAG, "Invalid or empty song partition.");
    esp_partition_munmap(map);
    vTaskDelete(NULL);
}

const uint8_t *mp3 = flash + 8; // Ready to stream directly into minimp3!
```

---

## 5. Pinning Heavy Audio Tasks to Core 1

On dual-core ESP32-S3 chips, Core 0 handles Wi-Fi / BLE / system tasks while **Core 1** is ideal for deterministic real-time audio. Also give decoders like `minimp3` plenty of stack (it needs ~16 KB while decoding — allocating 32 KB prevents silent stack-overflow crashes):

```c
void app_main(void)
{
    /* Pin audio/DSP task to Core 1 with 32 KB stack and priority 5 */
    xTaskCreatePinnedToCore(player_task, "player", 32 * 1024, NULL, 5, NULL, 1);
}
```
