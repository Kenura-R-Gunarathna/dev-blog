---
title: "Rotating and daily log files"
date: 2026-11-09
description: "rotating_file_sink caps file size and count; daily_file_sink starts a new file every day."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Rotating and daily log files

Long-running services will eventually fill the disk if they write to a single unbounded log file. spdlog solves this with **rotating** sinks (cap file size and backup count) and **daily** sinks (roll over to a fresh dated file each day).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>log</i> = spdlog::rotating_logger_mt( <i>name</i>, <i>filename</i>, <i>max_size</i>, <i>max_files</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>log</i> = spdlog::daily_logger_mt( <i>name</i>, <i>filename</i>, <i>hour</i>, <i>minute</i>, <i>truncate</i> = false, <i>max_files</i> = 0 );</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`name`, `filename`** *(1, 2)* — registry name and base log path (e.g. `"logs/app.log"`).
- **`max_size`** *(1)* — maximum size in bytes per file before rotating.
- **`max_files`** *(1)* — number of rotated archive files to keep *in addition* to the active file (so `2` keeps `app.log`, `app.1.log`, and `app.2.log`).
- **`hour`, `minute`** *(2)* — local time (`0`–`23`, `0`–`59`) at which a new daily file begins.
- **`truncate`, `max_files`** *(2)* — optional truncate flag and retention cap (`0` means keep all daily files forever).

---

## Explanation

In **(1) size-based rotation**, once `app.log` reaches `max_size`, spdlog renames `app.1.log` -> `app.2.log`, `app.log` -> `app.1.log`, opens a fresh `app.log`, and deletes anything older than `max_files`. Thus `app.log` is always the newest file and `app.<N>.log` is the oldest.

In **(2) daily rotation**, spdlog inserts the date into the filename (e.g. `app_2026-11-09.log`) and automatically opens a new file once the clock passes `hour:minute`. There is also `hourly_file_sink` when daily files are too large.

---

## Examples

### 1. Rotating by size

Cap each file at 1 KB and keep 2 old backups so total disk usage stays bounded.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/rotating_file_sink.h>
#include <filesystem>
#include <iostream>
#include <set>

namespace fs = std::filesystem;

int main() {
    fs::remove_all("logs/rot");

    // max 1 KB per file, keep 2 old files besides the current one
    auto logger = spdlog::rotating_logger_mt("rot", "logs/rot/app.log", 1024, 2);
    logger->set_pattern("%v");

    for (int i = 0; i < 100; ++i)
        logger->info("line {:03} with some padding text", i);
    logger->flush();

    std::set<std::string> names;   // sorted, so the output is stable
    for (auto& e : fs::directory_iterator("logs/rot"))
        names.insert(e.path().filename().string());
    for (auto& n : names)
        std::cout << n << "  " << fs::file_size("logs/rot/" + n) << " bytes\n";
}
```

</CppRun>

Output:

```text
app.1.log  1024 bytes
app.2.log  1024 bytes
app.log  128 bytes
```

### 2. A new file every day

Roll over to a new dated file every day at midnight (`0, 0`).

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/daily_file_sink.h>
#include <filesystem>
#include <iostream>

int main() {
    std::filesystem::remove_all("logs/daily");

    // a new file every day at 00:00
    auto logger = spdlog::daily_logger_mt("daily", "logs/daily/app.log", 0, 0);
    logger->info("hello");
    logger->flush();

    for (auto& e : std::filesystem::directory_iterator("logs/daily"))
        std::cout << e.path().filename().string() << '\n';
}
```

</CppRun>

Output (the date is today's):

```text
app_2026-11-09.log
```

---

## Notes & gotchas

- **Daily sinks keep files forever by default:** Pass a non-zero `max_files` argument—for example `daily_logger_mt("daily", "logs/app.log", 0, 0, false, 7)`—if you want spdlog to prune old daily files automatically.
- **Total files for `rotating_logger_mt` is `max_files + 1`:** `max_files` counts only the rotated backups, not the currently active `app.log`.
- **Pick realistic production limits:** 1 KB is only for quick demos; real services typically use `5 * 1024 * 1024` (5 MB) to `50 * 1024 * 1024` (50 MB) and keep 3 to 10 archives.

---

## See also

- [Sinks: console, files, or both](/languages/cpp/spdlog/04-sinks-and-files) — combine rotating sinks with console output
- [Flushing and backtrace](/languages/cpp/spdlog/08-flushing-and-backtrace) — make sure buffered entries hit disk on errors
- [Quill sinks and files](/languages/cpp/quill/05-sinks-and-files) — rotating file sinks in Quill

## Official reference

- [spdlog: Sinks](https://github.com/gabime/spdlog/wiki/Sinks)
