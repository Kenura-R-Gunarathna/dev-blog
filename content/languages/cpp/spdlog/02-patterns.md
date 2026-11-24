---
title: "Patterns: shaping each line"
date: 2026-11-09
description: "Customizing log lines with set_pattern: levels, logger names, alignment, terminal colors, and timestamps."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Patterns: shaping each line

Every log line in spdlog is rendered from a pattern string made of `%` flags. Call `spdlog::set_pattern()` globally (or `logger->set_pattern()` on a single logger) to control timestamps, level names, alignment, and terminal colors.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>spdlog::set_pattern( <i>pattern</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;set_pattern( <i>pattern</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>sink</i>-&gt;set_pattern( <i>pattern</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`pattern`** — a `std::string` containing literal text and `%` placeholders (almost always including `%v` for the actual message).
- **Global `(1)`** — sets the pattern for all registered loggers *and* any loggers created afterward.
- **Per-logger `(2)` / per-sink `(3)`** — overrides the pattern for one specific logger or one specific sink.

---

## Explanation

spdlog parses your pattern once when `set_pattern()` is called, turning each `%` flag into a fast formatter step. You can also place an alignment/width modifier between `%` and the flag letter: `%-8l` pads on the right, `%8l` pads on the left, and `%=8l` centers.

| Flag | Meaning | Example |
| --- | --- | --- |
| `%v` | the log message | `hello` |
| `%l` / `%L` | level, full / one letter | `info` / `I` |
| `%n` | logger name | `net` |
| `%^` `%$` | start / end of the colored range | |
| `%Y-%m-%d` | date | `2026-11-09` |
| `%H:%M:%S` | time | `06:04:07` |
| `%e` | milliseconds | `264` |
| `%t` | thread id | `12345` |
| `%s` `%#` | source file and line (requires macros) | `main.cpp` `12` |

---

## Examples

### 1. Levels, logger names, and the message

Use `%l` for the full level name, `%L` for a single uppercase letter, and `%n` for the logger's name. Omitting timestamps keeps test output identical across runs.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int main() {
    spdlog::set_pattern("[%l] %v");
    spdlog::info("short and simple");

    spdlog::set_pattern("[%L] [%n] %v");
    spdlog::warn("one-letter level and the logger name");
}
```

</CppRun>

Output:

```text
[info] short and simple
[W] [] one-letter level and the logger name
```

### 2. Padding and terminal colors

Wrap the text you want colored between `%^` and `%$`, and add a width like `%-8l` so messages line up vertically.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int main() {
    // %^ ... %$ marks the colored region
    spdlog::set_pattern("%^[%l]%$ %v");
    spdlog::error("only the brackets get colored in a terminal");

    // %-8l pads the level on the right to 8 characters so messages align
    spdlog::set_pattern("[%-8l] %v");
    spdlog::info("lined");
    spdlog::critical("up");
}
```

</CppRun>

Output:

```text
[error] only the brackets get colored in a terminal
[info    ] lined
[critical] up
```

### 3. Adding timestamps

Combine `%Y-%m-%d`, `%H:%M:%S`, and `%e` for a clean, sortable timestamp prefix close to spdlog's default format.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int main() {
    spdlog::set_pattern("%Y-%m-%d %H:%M:%S.%e [%l] %v");
    spdlog::info("with a timestamp");
}
```

</CppRun>

Output (the timestamp will differ on your run):

```text
2026-11-09 06:04:07.264 [info] with a timestamp
```

---

## Notes & gotchas

- **Empty `%n` on the default logger:** The built-in default logger has an empty name, so `[%n]` prints `[]` until you use a named logger.
- **Colors only appear on real terminals:** When writing to a file or non-TTY pipe, `%^` and `%$` are silently ignored so raw ANSI escape codes never pollute log files.
- **Source-location flags need macros:** `%s`, `%#`, and `%!` print nothing if you call `spdlog::info(...)` directly — use `SPDLOG_INFO(...)` instead.

---

## See also

- [Named loggers and the registry](/languages/cpp/spdlog/03-named-logs) — give `%n` meaningful per-subsystem names
- [Macros and source location](/languages/cpp/spdlog/07-macros-and-source-location) — populate `%s` and `%#` with file and line info
- [Quill patterns](/languages/cpp/quill/04-patterns) — compare spdlog's `%` flags with Quill's `%(...)` formatters

## Official reference

- [spdlog: Custom formatting](https://github.com/gabime/spdlog/wiki/Custom-formatting)
