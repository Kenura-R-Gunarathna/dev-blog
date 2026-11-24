---
title: "Pitfalls"
date: 2026-11-09
description: "The spdlog mistakes that bite most often — macro ordering, hidden argument evaluation, user strings, and more."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Pitfalls

spdlog is easy to adopt, which makes its subtle edge cases easy to miss until logs vanish silently or a program crashes at shutdown. This page walks through the three traps that bite most often, followed by a quick checklist of other gotchas.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#define SPDLOG_ACTIVE_LEVEL SPDLOG_LEVEL_DEBUG</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>if ( spdlog::should_log( spdlog::level::<i>lvl</i> ) ) { spdlog::debug( ... ); }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::info( "user said: {}", <i>untrusted_str</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`SPDLOG_ACTIVE_LEVEL`** *(1)* — must be defined **before** `#include <spdlog/spdlog.h>` (or passed via `-D`) so `SPDLOG_DEBUG` / `SPDLOG_TRACE` aren't compiled away.
- **`spdlog::should_log(lvl)`** *(2)* — checks the current runtime threshold so you can skip expensive argument computation before calling a log function.
- **Untrusted text as an argument** *(3)* — always pass user-provided strings through `"{}"` instead of using them as the format string itself.

---

## Explanation

Most spdlog surprises come from three places:
1. **Compile-time vs. runtime filtering:** `SPDLOG_*` macros read `SPDLOG_ACTIVE_LEVEL` at header-include time, whereas plain functions (`spdlog::debug`) always evaluate their arguments before checking the runtime level.
2. **Two-stage filtering and registry lookups:** Every message must pass both the logger's level and each sink's level, and `spdlog::get("name")` returns `nullptr` on any typo.
3. **Buffering and async queues:** File sinks buffer writes in memory, and async loggers keep messages in a queue until `spdlog::shutdown()` drains them.

---

## Examples

### 1. Defining `SPDLOG_ACTIVE_LEVEL` after the include

Defining `SPDLOG_ACTIVE_LEVEL` *after* `<spdlog/spdlog.h>` is too late—`SPDLOG_DEBUG` has already been compiled away to nothing.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#define SPDLOG_ACTIVE_LEVEL SPDLOG_LEVEL_TRACE   // too late: the header already decided

int main() {
    spdlog::set_pattern("[%l] %v");
    spdlog::set_level(spdlog::level::trace);

    SPDLOG_DEBUG("you will never see this");   // compiled away silently
    spdlog::debug("but this works");
}
```

</CppRun>

Output:

```text
[debug] but this works
```

### 2. Skipping expensive arguments with `should_log`

When you aren't using the compile-time macros, guard expensive argument calls with `spdlog::should_log(...)` so the work is skipped whenever the message would be discarded.

<CppRun>

```cpp
#include <spdlog/spdlog.h>

int expensive() {
    fmt::print("  (expensive() was called)\n");
    return 42;
}

int main() {
    spdlog::set_pattern("[%l] %v");
    spdlog::set_level(spdlog::level::info);

    if (spdlog::should_log(spdlog::level::debug)) {
        spdlog::debug("result = {}", expensive());
    }

    fmt::print("should_log(debug): {}\n", spdlog::should_log(spdlog::level::debug));
}
```

</CppRun>

Output:

```text
should_log(debug): false
```

### 3. Logging user-provided strings safely

A single string with no extra format arguments is logged verbatim, and when combining a label with untrusted text you should always pass the user string as a `"{}"` argument.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <string>

int main() {
    spdlog::set_pattern("[%l] %v");

    std::string user_input = "set {x} to 5";

    // Single string with no extra args: printed verbatim
    spdlog::info(user_input);

    // Safe way to combine a label with untrusted text
    spdlog::info("user said: {}", user_input);
}
```

</CppRun>

Output:

```text
[info] set {x} to 5
[info] user said: set {x} to 5
```

---

## Notes & gotchas

- **Logger and sink levels must both allow the message:** A `debug` sink attached to an `info` logger never sees `debug` messages.
- **Registry traps (`get` returns `nullptr`, duplicate names throw):** Always null-check `spdlog::get("name")`, and call `spdlog::drop("name")` before recreating an existing logger name.
- **Missing logs on crash or exit:** Configure `flush_on(spdlog::level::warn)` / `flush_every(...)` for file sinks, and call `spdlog::shutdown()` when using async loggers (`flush()` alone doesn't wait).
- **`[warning]` vs. `[warn]` and external `{fmt}`:** `spdlog::warn` prints `[warning]` (not `[warn]`), and if your project also links standalone `{fmt}`, compile with `-DSPDLOG_FMT_EXTERNAL`.

---

## See also

- [Macros and source location](/languages/cpp/spdlog/07-macros-and-source-location) — how `SPDLOG_ACTIVE_LEVEL` and `set_level()` interact
- [Async logging](/languages/cpp/spdlog/09-async-logging) — draining queues properly with `spdlog::shutdown()`
- [Quill pitfalls](/languages/cpp/quill/08-pitfalls) — compare spdlog gotchas with Quill's common traps

## Official reference

- [spdlog: FAQ](https://github.com/gabime/spdlog/wiki/FAQ)
- [spdlog: Error handling](https://github.com/gabime/spdlog/wiki/Error-handling)
