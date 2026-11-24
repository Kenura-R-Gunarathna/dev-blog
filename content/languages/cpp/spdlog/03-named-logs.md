---
title: "Named loggers and the registry"
date: 2026-11-09
description: "stdout_color_mt, per-logger levels, spdlog::get, drop and set_default_logger."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# Named loggers and the registry

Rather than funneling an entire application through one logger, you can create separate named loggers per subsystem—each with its own severity threshold. Factory helpers like `spdlog::stdout_color_mt()` create and register a logger globally so any file can look it up by name with `spdlog::get()`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>log</i> = spdlog::stdout_color_mt( <i>name</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::shared_ptr&lt;spdlog::logger&gt; <i>log</i> = spdlog::get( <i>name</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::set_default_logger( <i>log</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>spdlog::drop( <i>name</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`name`** *(1, 2, 4)* — unique `std::string` identifier stored in spdlog's global registry and printed by `%n`.
- **`stdout_color_mt`** *(1)* — creates a thread-safe (`_mt`) colored console logger and registers it. Use `_st` only for strictly single-threaded programs.
- **`get(name)`** *(2)* — looks up a registered logger by name, returning `nullptr` if no logger with that name exists.
- **`set_default_logger(log)`** *(3)* — replaces the logger behind free functions like `spdlog::info(...)`.
- **`drop(name)`** *(4)* — removes a logger from the registry (use `spdlog::drop_all()` to clear all of them).

---

## Explanation

spdlog maintains a thread-safe global **registry** mapping logger names to `std::shared_ptr<spdlog::logger>`. Factory functions (`stdout_color_mt`, `basic_logger_mt`, `rotating_logger_mt`, etc.) automatically register the logger they create. Because each logger holds its own level and sinks, you can silence a chatty `"db"` logger to `err` while keeping `"net"` at `info`.

---

## Examples

### 1. Creating named loggers, per-logger levels, and registry lookup

Each named logger filters independently, can be fetched anywhere via `spdlog::get()`, and can be promoted to the default logger.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/stdout_color_sinks.h>

int main() {
    spdlog::set_pattern("[%n] [%l] %v");   // applies to every logger, including later ones

    auto net = spdlog::stdout_color_mt("net");
    auto db  = spdlog::stdout_color_mt("db");

    net->info("connected to {}:{}", "127.0.0.1", 8080);
    db->warn("query took {} ms", 250);

    // each logger has its own level
    db->set_level(spdlog::level::err);
    db->warn("hidden, db only shows errors now");
    net->warn("still shown, net is unaffected");

    // find a logger anywhere in the program by name
    spdlog::get("net")->info("found through the registry");
    fmt::print("unknown logger is null: {}\n", spdlog::get("ui") == nullptr);

    // make "net" the logger behind spdlog::info()
    spdlog::set_default_logger(net);
    spdlog::info("this goes through net");
}
```

</CppRun>

Output:

```text
[net] [info] connected to 127.0.0.1:8080
[db] [warning] query took 250 ms
[net] [warning] still shown, net is unaffected
[net] [info] found through the registry
unknown logger is null: true
[net] [info] this goes through net
```

### 2. Handling duplicate logger names

Registering a second logger with a name that already exists throws `spdlog::spdlog_ex`. Call `spdlog::drop()` first if you need to recreate it.

<CppRun>

```cpp
#include <spdlog/spdlog.h>
#include <spdlog/sinks/stdout_color_sinks.h>

int main() {
    auto a = spdlog::stdout_color_mt("app");
    try {
        auto b = spdlog::stdout_color_mt("app");
    } catch (const spdlog::spdlog_ex& e) {
        fmt::print("error: {}\n", e.what());
    }

    spdlog::drop("app");                        // unregister it
    auto c = spdlog::stdout_color_mt("app");
    fmt::print("recreated ok\n");
}
```

</CppRun>

Output:

```text
error: logger with name 'app' already exists
recreated ok
```

---

## Notes & gotchas

- **Always check `spdlog::get()` for `nullptr`:** Looking up an unregistered name returns an empty `std::shared_ptr`; dereferencing it immediately crashes.
- **`_mt` vs. `_st`:** `_mt` (multi-threaded) guards the sink with a mutex; `_st` (single-threaded) skips the lock for speed and is unsafe across threads. When in doubt, pick `_mt`.
- **Manually constructed `spdlog::logger` objects are not auto-registered:** If you build a logger directly from sinks, call `spdlog::register_logger(ptr)` if you want `spdlog::get()` to find it.

---

## See also

- [Sinks: console, files, or both](/languages/cpp/spdlog/04-sinks-and-files) — combine multiple destinations under one named logger
- [Patterns: shaping each line](/languages/cpp/spdlog/02-patterns) — display logger names with `%n`
- [Common spdlog pitfalls](/languages/cpp/spdlog/10-pitfalls) — duplicate names, registry lookups, and shutdown traps

## Official reference

- [spdlog: Creating loggers](https://github.com/gabime/spdlog/wiki/Creating-loggers)
- [spdlog: Logger registry](https://github.com/gabime/spdlog/wiki/Logger-registry)
