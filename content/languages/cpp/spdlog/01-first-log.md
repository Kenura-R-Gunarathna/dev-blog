---
title: "First log"
date: 2026-11-09
description: "spdlog::info, warn and error, the default logger, and why debug() prints nothing at first."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# First log

`spdlog` gives you a ready-made default logger out of the box, so you can emit formatted log lines immediately with `spdlog::info()`, `spdlog::warn()`, `spdlog::error()`, and friends. Formatting is powered by `{fmt}`, so all `{}` format specifiers work the same way.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>spdlog::<i>level</i>( <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::set_level( spdlog::level::<i>level_enum</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::level::level_enum lvl = spdlog::get_level();</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`level`** *(1)* — one of `trace`, `debug`, `info`, `warn`, `error`, or `critical`. Sends a message to the default logger at that severity.
- **`fmt`, `args...`** *(1)* — a `{fmt}` format string and the values to substitute into `{}` placeholders.
- **`level_enum`** *(2)* — the minimum severity threshold on `spdlog::level`: `trace`, `debug`, `info`, `warn`, `err`, `critical`, or `off`.
- **`get_level()`** *(3)* — returns the default logger's current threshold; convert to text with `spdlog::level::to_string_view(...)`.

---

## Explanation

Every logger has a **level threshold** (defaulting to `info`). From lowest to highest severity, the levels are:

`trace` < `debug` < `info` < `warn` < `error` < `critical` < `off`

When you log a message, spdlog checks whether the message's level is **at or above** the logger's threshold. If it is lower (for example, `debug` when the threshold is `info`), the message is silently dropped.

---

## Examples

### 1. Logging with the default logger

`spdlog::info`, `warn`, `error`, and `debug` work without any setup. Lower the level with `spdlog::set_level` to see `debug` messages.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int main() {
    spdlog::info("Hello from spdlog");
    spdlog::info("{} is {} years old", "Kenura", 20);   // it's fmt underneath

    spdlog::warn("disk is {:.1f}% full", 91.256);
    spdlog::error("could not open {}", "config.json");

    spdlog::debug("you will NOT see this");   // default level is info
    spdlog::set_level(spdlog::level::debug);
    spdlog::debug("now you will");
}
```

</CppRun>

Output (your timestamps will differ):

```text
[2026-11-09 06:03:56.003] [info] Hello from spdlog
[2026-11-09 06:03:56.003] [info] Kenura is 20 years old
[2026-11-09 06:03:56.003] [warning] disk is 91.3% full
[2026-11-09 06:03:56.003] [error] could not open config.json
[2026-11-09 06:03:56.003] [debug] now you will
```

### 2. All severity levels and runtime filtering

Setting the level to `trace` shows every message; raising it to `warn` hides `trace`, `debug`, and `info`.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int main() {
    spdlog::set_level(spdlog::level::trace);   // show everything

    spdlog::trace("trace: the tiniest details");
    spdlog::debug("debug: useful while developing");
    spdlog::info("info: normal events");
    spdlog::warn("warn: something looks off");
    spdlog::error("error: something failed");
    spdlog::critical("critical: the program is in trouble");

    spdlog::set_level(spdlog::level::warn);    // from now on, warn and above only
    spdlog::info("hidden");
    spdlog::warn("shown");

    fmt::print("current level: {}\n",
               spdlog::level::to_string_view(spdlog::get_level()));
}
```

</CppRun>

Output:

```text
[2026-11-09 06:04:01.710] [trace] trace: the tiniest details
[2026-11-09 06:04:01.710] [debug] debug: useful while developing
[2026-11-09 06:04:01.710] [info] info: normal events
[2026-11-09 06:04:01.710] [warning] warn: something looks off
[2026-11-09 06:04:01.710] [error] error: something failed
[2026-11-09 06:04:01.710] [critical] critical: the program is in trouble
[2026-11-09 06:04:01.710] [warning] shown
current level: warning
```

---

## Notes & gotchas

- **`debug()` and `trace()` are hidden by default:** The default threshold is `spdlog::level::info`, so lower-severity calls produce no output until you call `spdlog::set_level(...)`.
- **`warn` prints as `warning`, and the enum for error is `err`:** Call `spdlog::warn(...)` (which displays `[warning]`) and `spdlog::error(...)` (whose enum constant is `spdlog::level::err`).
- **Bundled vs. external `{fmt}`:** `#include <spdlog/spdlog.h>` pulls in spdlog's bundled copy of `{fmt}` by default. If your project links its own `{fmt}`, compile with `-DSPDLOG_FMT_EXTERNAL` so both share a single `fmt` namespace.

---

## See also

- [Patterns: shaping each line](/languages/cpp/spdlog/02-patterns) — customize timestamps, level formatting, and colors
- [Named loggers and the registry](/languages/cpp/spdlog/03-named-logs) — create per-module loggers with independent levels
- [Choosing a C++ logger](/topics/logging/choosing-a-logger) — when to pick spdlog vs. Quill

## Official reference

- [spdlog: QuickStart](https://github.com/gabime/spdlog/wiki/QuickStart)
- [spdlog: Default logger](https://github.com/gabime/spdlog/wiki/Default-logger)
