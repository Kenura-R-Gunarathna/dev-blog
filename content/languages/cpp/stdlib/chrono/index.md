---
title: "Date and time library (<chrono>)"
date: 2026-11-24
description: "Overview of C++ <chrono>: durations, clocks, time points, C++20 calendar dates, and C++20 IANA time zones."
tags: [cpp, stdlib, chrono]
lang: cpp
topic: stdlib
---

# Date and time library (`<chrono>`)

The C++ date and time library in **`<chrono>`** <span class="std-badge">since C++11</span> provides type-safe, zero-overhead abstractions for **durations**, **clocks**, and **time points** — replacing error-prone raw integer timeouts and legacy `<ctime>` structs. **C++20** dramatically expanded `<chrono>` with **calendar types** (`year_month_day`, `weekday`, `sys_days`) and full **IANA time zone** support (`zoned_time`, `locate_zone`, `current_zone`).

---

## Library map

### 1. Durations `<chrono>` <span class="std-badge">since C++11</span>

A `std::chrono::duration<Rep, Period>` represents a time span as a tick count (`Rep`) multiplied by a compile-time fraction of a second (`Period`). Unit mismatches are caught at compile time.

| Type / helper | Meaning | Read more |
|---|---|---|
| `std::chrono::duration<Rep, Period>` | Generic time interval (e.g. `duration<double, std::milli>`) | [Durations and clocks](./01-durations-and-clocks) |
| `nanoseconds`, `microseconds`, `milliseconds`, `seconds`, `minutes`, `hours` | Standard signed-integer duration aliases | [Durations and clocks](./01-durations-and-clocks) |
| `days`, `weeks`, `months`, `years` <span class="std-badge">since C++20</span> | Calendar-scale duration aliases | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono_literals` (`100ms`, `2s`, `5min`, `1h`) <span class="std-badge">since C++14</span> | Readable unit suffixes for durations | [Durations and clocks](./01-durations-and-clocks) |
| `duration_cast`, `floor`, `ceil`, `round` | Explicit conversions when narrowing units | [Durations and clocks](./01-durations-and-clocks) |

### 2. Clocks and time points `<chrono>` <span class="std-badge">since C++11</span>

A **clock** pairs an epoch with a tick rate and exposes `Clock::now()`, returning a `std::chrono::time_point<Clock, Duration>`.

| Clock | Monotonic? | Best for |
|---|---|---|
| `std::chrono::steady_clock` | Yes (never jumps backwards) | Measuring elapsed time, benchmarks, timeouts |
| `std::chrono::system_clock` | No (adjusted by NTP / OS clock) | Wall-clock timestamps, Unix epoch time, calendar conversion |
| `std::chrono::high_resolution_clock` | Implementation-defined | Prefer `steady_clock` directly instead |
| `utc_clock`, `tai_clock`, `gps_clock`, `file_clock` <span class="std-badge">since C++20</span> | Varies | Leap-second-aware UTC, atomic/GPS time, filesystem timestamps |

### 3. Calendar types `<chrono>` <span class="std-badge">since C++20</span>

Type-safe Gregorian calendar types that separate field-based dates from day-count arithmetic.

| Type / literal | Purpose | Read more |
|---|---|---|
| `std::chrono::year_month_day` | Field-based calendar date (`year()`, `month()`, `day()`, `.ok()`) | [Calendar and time zones](./02-calendar-and-timezones) |
| `2026y / November / 24d` | Readable slash syntax using `y` and `d` literals | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono::sys_days` | Day-precision `system_clock::time_point` for day arithmetic | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono::weekday` | Day of the week (`Monday`–`Sunday`), constructible from `sys_days` | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono::last` | Last day of a month (e.g. `2024y / February / last`) | [Calendar and time zones](./02-calendar-and-timezones) |

### 4. Time zones `<chrono>` <span class="std-badge">since C++20</span>

Built-in access to the IANA time zone database (`tzdb`) for converting between UTC and local wall-clock time, including daylight saving transitions.

| Facility | Purpose | Read more |
|---|---|---|
| `std::chrono::current_zone()` | Pointer to the system's local `time_zone` | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono::locate_zone(name)` | Look up any IANA zone (e.g. `"Asia/Colombo"`, `"America/New_York"`) | [Calendar and time zones](./02-calendar-and-timezones) |
| `std::chrono::zoned_time<Duration>` | Pairs a `const time_zone*` with a UTC `sys_time` | [Calendar and time zones](./02-calendar-and-timezones) |

---

## Posts in this section

1. [Durations and clocks](./01-durations-and-clocks) — `std::chrono::duration`, chrono literals (`100ms`, `2s`, `5min`), `duration_cast`, and `steady_clock` vs `system_clock`
2. [Calendar and time zones](./02-calendar-and-timezones) — C++20 `year_month_day`, `weekday`, `sys_days` arithmetic, leap-year validation with `.ok()`, and `zoned_time` / `locate_zone`

---

## See also

- [Printing durations and time](/languages/cpp/fmt/09-durations-and-time) — formatting `std::chrono` durations and `system_clock` timestamps with `<fmt/chrono.h>`
- [std::format](/languages/cpp/modern-cpp/18-std-format) — C++20 standard string formatting
- [Concurrency & synchronization](/languages/cpp/modern-cpp/21-concurrency-sync) — using `<chrono>` durations with timeouts and waits

## Official reference

- [cppreference: Date and time library](https://cppreference.com/cpp/chrono)
- [cppreference: `std::chrono::duration`](https://cppreference.com/cpp/chrono/duration)
- [cppreference: `std::chrono::time_point`](https://cppreference.com/cpp/chrono/time_point)
- [cppreference: Calendar types (C++20)](https://cppreference.com/cpp/chrono#Calendar)
- [cppreference: Time zones (C++20)](https://cppreference.com/cpp/chrono#Time_zone)
