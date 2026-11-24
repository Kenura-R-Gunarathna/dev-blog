---
title: "Macros and source location"
date: 2026-11-09
description: "Using SPDLOG_INFO and friends to record file, line, and function names — and strip low-level logs completely at compile time."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Macros and source location

Alongside functions like `spdlog::info()`, spdlog provides uppercase macros (`SPDLOG_TRACE`, `SPDLOG_DEBUG`, `SPDLOG_INFO`, `SPDLOG_WARN`, `SPDLOG_ERROR`, `SPDLOG_CRITICAL`). Unlike function calls, these macros automatically capture file, line, and function metadata and can be compiled out completely with zero runtime overhead.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#define SPDLOG_ACTIVE_LEVEL SPDLOG_LEVEL_<i>LEVEL</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>SPDLOG_<i>LEVEL</i>( <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>SPDLOG_LOGGER_<i>LEVEL</i>( <i>logger</i>, <i>fmt</i>, <i>args</i>... );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`SPDLOG_ACTIVE_LEVEL`** *(1)* — compile-time threshold (defaults to `SPDLOG_LEVEL_INFO`). Must be defined **before** `#include <spdlog/spdlog.h>` (or via `-DSPDLOG_ACTIVE_LEVEL=...`).
- **`SPDLOG_LEVEL(...)`** *(2)* — logs through the default logger with `__FILE__`, `__LINE__`, and function name attached (displayed by `%s`, `%#`, `%!`, or `%@`).
- **`SPDLOG_LOGGER_LEVEL(logger, ...)`** *(3)* — same as `(2)`, targeting a specific `std::shared_ptr<spdlog::logger>`.

---

## Explanation

spdlog's compile-time and runtime thresholds work together as two layers:

| | `SPDLOG_ACTIVE_LEVEL` | `set_level` |
| --- | --- | --- |
| When | compile time | run time |
| Affects | only the macros | macros and functions |
| Can change while running | no | yes |

Any macro below `SPDLOG_ACTIVE_LEVEL` expands to nothing during preprocessing—not even its arguments are evaluated. A common pattern is setting `SPDLOG_ACTIVE_LEVEL` to `SPDLOG_LEVEL_DEBUG` in debug builds and `SPDLOG_LEVEL_INFO` in release builds, then tuning verbosity dynamically with `set_level()`.

---

## Examples

### 1. Recording file, line, and function

Use `%s` (file), `%#` (line), and `%!` (function) in your pattern; only macro calls populate them.

<CppRun>

```cpp
#define SPDLOG_ACTIVE_LEVEL SPDLOG_LEVEL_DEBUG   // must come BEFORE the include
#include <spdlog/spdlog.h>

int main() {
    spdlog::set_level(spdlog::level::trace);
    spdlog::set_pattern("[%l] %s:%# %! | %v");

    SPDLOG_INFO("the macros know where they are");
    SPDLOG_DEBUG("value = {}", 7);

    // A normal function call has no source info, so %s %# %! print nothing
    spdlog::info("plain call");
}
```

</CppRun>

Output:

```text
[info] main.cpp:8 main | the macros know where they are
[debug] main.cpp:9 main | value = 7
[info] :  | plain call
```

### 2. Compiling out low-level logs completely

`SPDLOG_TRACE` is below `SPDLOG_ACTIVE_LEVEL` (`DEBUG`), so `expensive()` is never called. By contrast, `spdlog::debug()` evaluates its arguments before checking the runtime level.

<CppRun>

```cpp
#define SPDLOG_ACTIVE_LEVEL SPDLOG_LEVEL_DEBUG   // must come BEFORE the include
#include <spdlog/spdlog.h>

int expensive() {
    fmt::print("  (expensive() was called)\n");
    return 42;
}

int main() {
    spdlog::set_pattern("[%l] %v");

    // Below SPDLOG_ACTIVE_LEVEL: removed at compile time, arguments never evaluated
    SPDLOG_TRACE("result = {}", expensive());

    // Normal function call: filtered out at runtime, but expensive() STILL runs
    spdlog::set_level(spdlog::level::info);
    spdlog::debug("result = {}", expensive());
}
```

</CppRun>

Output:

```text
  (expensive() was called)
```

---

## Notes & gotchas

- **Define `SPDLOG_ACTIVE_LEVEL` before including spdlog:** Defining it after `#include <spdlog/spdlog.h>` has no effect because the macros were already expanded using the default (`SPDLOG_LEVEL_INFO`). Prefer passing `-DSPDLOG_ACTIVE_LEVEL=...` in your build flags.
- **Shorthand `%@` for `file:line`:** Instead of writing `%s:%#`, you can use `%@` in your pattern to print both together.
- **Macros still respect runtime `set_level()`:** Setting `SPDLOG_ACTIVE_LEVEL` to `SPDLOG_LEVEL_DEBUG` compiles `SPDLOG_DEBUG` into the binary, but it still won't print unless the logger's runtime level is also `debug` or lower.

---

## See also

- [Patterns: shaping each line](/languages/cpp/spdlog/02-patterns) — full list of `%` flags including `%s`, `%#`, and `%!`
- [Common spdlog pitfalls](/languages/cpp/spdlog/10-pitfalls) — `SPDLOG_ACTIVE_LEVEL` ordering and `should_log()` guards
- [Quill levels and macros](/languages/cpp/quill/03-levels-and-macros) — how Quill handles `LOG_INFO` and compile-time stripping

## Official reference

- [spdlog: QuickStart, source location](https://github.com/gabime/spdlog/wiki/QuickStart)
- [spdlog: Custom formatting, pattern flags](https://github.com/gabime/spdlog/wiki/Custom-formatting)
