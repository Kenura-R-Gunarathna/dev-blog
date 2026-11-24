---
title: "Pitfalls"
date: 2026-11-24
description: "The Quill mistakes that trip people up most often, collected in one place."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Pitfalls

Quill's design—copying arguments on the hot thread and formatting them later on the backend thread—is what makes it fast, and it is also the source of almost every beginner mistake. Here are the traps that bite most often and how to avoid them.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>quill::Backend::start();</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>#include "quill/std/Vector.h"   // required per STL container</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>logger</i>-&gt;flush_log();</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>target_compile_definitions( <i>app</i> PRIVATE QUILL_COMPILE_ACTIVE_LOG_LEVEL=... )</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`Backend::start()`** *(1)* — must be called once near the top of `main()` before logging; without it, messages sit in the queue and nothing is ever printed.
- **`quill/std/...` headers** *(2)* — required to provide a `quill::Codec` for STL types like `std::vector`, `std::map`, and `std::optional`.
- **`flush_log()`** *(3)* — blocks until the backend finishes writing all queued messages; use at critical checkpoints (never inside a hot loop).
- **`QUILL_COMPILE_ACTIVE_LOG_LEVEL`** *(4)* — must be defined via your build system (or before including `LogMacros.h`) to strip low-level macros at compile time.

---

## Explanation

Most Quill surprises trace back to three architectural rules:
1. **Deferred execution on a backend thread:** If `Backend::start()` was never called, nothing drains the queues. If the process terminates abruptly (`std::_Exit`, crash, `SIGKILL`), unflushed entries in RAM are lost unless you called `flush_log()` or enabled Quill's signal handler.
2. **Explicit serialization codecs:** Because arguments are copied as bytes into the SPSC queue, STL containers need their `quill/std/` header, custom structs need `quill::Codec<T>` plus `fmtquill::formatter<T>` (not `fmt::formatter<T>`), and any `DeferredFormatCodec` struct must own its data rather than holding dangling pointers or references.
3. **Unbounded default queues:** By default, a thread's queue grows dynamically if your code logs faster than the backend can write to disk, which can spike memory during an error storm unless you configure a bounded queue via `FrontendOptions`.

---

## Examples

### 1. Including `quill/std/` headers for STL containers

Unlike `spdlog`, logging `std::vector`, `std::map`, or `std::optional` fails to compile with a `Codec` error until you include the matching headers:

```cpp
#include "quill/std/Vector.h"
#include "quill/std/Map.h"
#include "quill/std/Optional.h"
```

### 2. Flushing before critical boundaries or abrupt exits

Quill drains queues on normal shutdown, but calling `flush_log()` at important checkpoints guarantees queued messages are written before continuing:

```cpp
logger->flush_log();
```

### 3. Setting `QUILL_COMPILE_ACTIVE_LOG_LEVEL` in CMake

Defining `QUILL_COMPILE_ACTIVE_LOG_LEVEL` *after* `#include "quill/LogMacros.h"` has no effect. Pass it from your build system so every file uses the same threshold:

```cmake
target_compile_definitions(my_app PRIVATE QUILL_COMPILE_ACTIVE_LOG_LEVEL=QUILL_COMPILE_ACTIVE_LOG_LEVEL_INFO)
```

---

## Notes & gotchas

- **Dangling pointers in custom `DeferredFormatCodec` structs:** `std::string`, `std::string_view`, and null-terminated `char*` are safely copied by Quill, but custom structs using `DeferredFormatCodec` must not hold raw pointers or references to local variables—use `DirectFormatCodec` instead.
- **Mixing `fmt` and `fmtquill`:** Quill uses its own `fmtquill` namespace to avoid clashing with your project's `{fmt}`. Specializing `fmt::formatter<MyType>` won't be seen by Quill; specialize `fmtquill::formatter<MyType>`.
- **Queue growth under heavy bursts:** If predictable memory matters more than keeping every line during a log storm, switch from the default unbounded queue to a bounded (dropping or blocking) queue via custom `FrontendOptions`.
- **Never log non-null-terminated `char*` buffers:** Quill copies raw `char*` pointers as null-terminated C-strings; wrap fixed-length buffers in `std::string_view(buf, len)` instead.

---

## See also

- [Logging std types and your own types](/languages/cpp/quill/06-logging-types) — `quill/std/` headers, `fmtquill::formatter`, and choosing between deferred and direct codecs
- [Frontend, backend and the lifecycle](/languages/cpp/quill/02-frontend-and-backend) — `Backend::start()`, `flush_log()`, and signal handlers
- [spdlog pitfalls](/languages/cpp/spdlog/10-pitfalls) — compare Quill's traps with spdlog's common gotchas

## Official reference

- [Quill: FAQ](https://quillcpp.readthedocs.io/en/latest/faq.html)
- [Quill: Frontend & Queue configuration](https://quillcpp.readthedocs.io/en/latest/configuration.html)
