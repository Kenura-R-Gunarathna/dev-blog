---
title: "Durations and clocks"
date: 2026-11-24
description: "Type-safe time intervals with std::chrono::duration, chrono literals, duration_cast, and choosing between steady_clock and system_clock."
tags: [cpp, stdlib, chrono, durations, clocks]
lang: cpp
topic: stdlib
---

# Durations and clocks

`<chrono>` separates **how long** something takes (`duration`) from **when** it happened (`time_point`, produced by a **clock**). Units are encoded in the type system so you can never accidentally add milliseconds to seconds or pass microseconds where a function expects milliseconds.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::chrono::duration&lt;<i>Rep</i>, <i>Period</i>&gt; <i>d</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>using namespace std::chrono_literals; auto <i>d</i> = 100ms;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++14</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>out</i> = std::chrono::duration_cast&lt;<i>ToDuration</i>&gt;(<i>d</i>);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>t</i> = std::chrono::steady_clock::now();</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>wall</i> = std::chrono::system_clock::now();</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`Rep`**, **`Period`** *(1)* — arithmetic tick count type (e.g. `int64_t` or `double`) and a compile-time `std::ratio` representing seconds per tick (defaults to `std::ratio<1>`). Standard aliases like `std::chrono::milliseconds` are just typedefs of `duration`.
- **`std::chrono_literals`** *(2)* — enables unit suffixes `h`, `min`, `s`, `ms`, `us`, and `ns` so you can write `100ms`, `2s`, or `5min` directly.
- **`duration_cast<ToDuration>(d)`** *(3)* — explicitly converts `d` to a coarser integer duration by **truncating toward zero**. C++17 also provides `floor`, `ceil`, and `round`.
- **`steady_clock::now()`** *(4)* — returns a monotonic `time_point` that never moves backwards; use this for measuring elapsed time and timeouts.
- **`system_clock::now()`** *(5)* — returns a wall-clock `time_point` anchored to the Unix epoch (1970-01-01 00:00:00 UTC); use this for timestamps and calendar dates.

---

## Explanation

### Durations and implicit vs. explicit conversions

A `std::chrono::duration` stores only a single number (accessed via `.count()`) — the unit lives purely at compile time, so there is **zero runtime overhead**.

- **Lossless (widening) conversions happen implicitly:** converting `2s` to `milliseconds` (`2000ms`), or adding `100ms + 2s`, automatically yields the finer unit (`2100ms`).
- **Lossy (narrowing) integer conversions fail to compile** unless you opt in with `std::chrono::duration_cast<ToDuration>(d)` (truncates toward zero) or C++17's `floor`, `ceil`, or `round`.
- **Floating-point durations** (like `std::chrono::duration<double>` or `duration<double, std::milli>`) accept any duration implicitly without `duration_cast`.

### Choosing the right clock

Every clock defines a `time_point` type. Subtracting two `time_point`s from the **same clock** produces a `duration`:

| Clock | Guaranteed monotonic? | Can jump on NTP / OS sync? | Use it for |
|---|---|---|---|
| `std::chrono::steady_clock` | **Yes** | No | Benchmarks, latency measurement, retry timers, timeouts |
| `std::chrono::system_clock` | No | **Yes** | Wall-clock timestamps, log dates, Unix epoch seconds |
| `std::chrono::high_resolution_clock` | Implementation-defined | Maybe | Avoid — usually an alias for `steady_clock` or `system_clock` |

---

## Examples

### 1. Chrono literals and unit-safe arithmetic

Bring `std::chrono_literals` into scope inside a function to construct readable durations and mix units safely.

<CppRun>

```cpp
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono_literals;

    auto timeout = 100ms;
    auto retry   = 2s;
    auto window  = 5min;

    auto total_ms = timeout + retry; // implicitly widens to the finest unit (ms)

    std::cout << "timeout  = " << timeout.count() << " ms\n";
    std::cout << "total_ms = " << total_ms.count() << " ms\n";
    std::cout << "window   = " << window.count() << " min\n";
    std::cout << std::boolalpha << "2s == 2000ms? " << (retry == 2000ms) << '\n';
}
```

</CppRun>

Output:

```text
timeout  = 100 ms
total_ms = 2100 ms
window   = 5 min
2s == 2000ms? true
```

### 2. `duration_cast`, `round`, and floating-point durations

Narrowing `1999ms` to `seconds` requires an explicit cast so truncation is never silent. For fractional seconds, assign directly to `duration<double>`.

<CppRun>

```cpp
#include <chrono>
#include <iomanip>
#include <iostream>

int main() {
    using namespace std::chrono;

    auto elapsed = 1999ms;

    // Narrowing integer conversion requires an explicit cast
    auto secs_trunc = duration_cast<seconds>(elapsed); // truncates toward zero
    auto secs_round = round<seconds>(elapsed);         // C++17: rounds to nearest
    duration<double> secs_float = elapsed;             // floating-point needs no cast

    std::cout << "original  : " << elapsed.count() << " ms\n";
    std::cout << "truncated : " << secs_trunc.count() << " s\n";
    std::cout << "rounded   : " << secs_round.count() << " s\n";
    std::cout << std::fixed << std::setprecision(3)
              << "floating  : " << secs_float.count() << " s\n";
}
```

</CppRun>

Output:

```text
original  : 1999 ms
truncated : 1 s
rounded   : 2 s
floating  : 1.999 s
```

### 3. Measuring elapsed time with `steady_clock`

Always reach for `steady_clock` when timing code. Subtract `start` from `end`, then convert the resulting duration to your preferred unit.

<CppRun>

```cpp
#include <chrono>
#include <iomanip>
#include <iostream>

int main() {
    using namespace std::chrono;

    auto start = steady_clock::now();

    long long sum = 0;
    for (int i = 1; i <= 1'000'000; ++i) {
        sum += i;
    }
    volatile long long sink = sum;
    (void)sink;

    auto end = steady_clock::now();
    auto us  = duration_cast<microseconds>(end - start);
    duration<double, std::milli> ms = end - start;

    std::cout << "sum     = " << sum << '\n';
    std::cout << "elapsed = " << us.count() << " us ("
              << std::fixed << std::setprecision(3) << ms.count() << " ms)\n";
}
```

</CppRun>

Output (timing varies per run):

```text
sum     = 500000500000
elapsed = 412 us (0.412 ms)
```

### 4. Wall-clock timestamps with `system_clock`

Use `system_clock` when you need a calendar timestamp or Unix epoch seconds (since C++20, `system_clock`'s epoch is guaranteed to be 1970-01-01 00:00:00 UTC).

<CppRun>

```cpp
#include <chrono>
#include <ctime>
#include <iomanip>
#include <iostream>

int main() {
    using namespace std::chrono;

    auto now = system_clock::now();
    auto unix_sec = duration_cast<seconds>(now.time_since_epoch()).count();

    std::time_t tt = system_clock::to_time_t(now);
    std::tm utc_tm = *std::gmtime(&tt);

    std::cout << "Unix timestamp (s): " << unix_sec << '\n';
    std::cout << "UTC wall clock    : "
              << std::put_time(&utc_tm, "%Y-%m-%d %H:%M:%S") << " UTC\n";
}
```

</CppRun>

Output (reflects current UTC time):

```text
Unix timestamp (s): 1795504257
UTC wall clock    : 2026-11-24 07:10:57 UTC
```

---

## Notes & gotchas

- **Never time intervals with `system_clock`:** If NTP or the user adjusts the system clock while your code is running, `end - start` can jump by hours or even become negative. Use `steady_clock` for elapsed time and deadlines.
- **Avoid `high_resolution_clock`:** The standard does not guarantee that it is monotonic — on some platforms it is just an alias for `system_clock`. `steady_clock` is already nanosecond-resolution on modern OSes and is guaranteed monotonic.
- **`duration_cast` truncates toward zero:** `duration_cast<seconds>(1999ms)` is `1s`, and `duration_cast<seconds>(-1999ms)` is `-1s`. Reach for `std::chrono::floor`, `ceil`, or `round` <span class="std-badge">since C++17</span> when you want explicit rounding behavior.
- **Accept `duration` in your own APIs:** Prefer `void connect(std::chrono::milliseconds timeout)` over `void connect(int timeout_ms)`. Callers can then pass `500ms` or `2s` with zero ambiguity.
- **Scope `using namespace std::chrono_literals;` locally:** Putting it inside a function or `.cpp` file avoids polluting headers with short literal suffixes like `s` or `h`.

---

## See also

- [Date and time library (`<chrono>`)](/languages/cpp/stdlib/chrono/) — full `<chrono>` hub and library map
- [Calendar and time zones](/languages/cpp/stdlib/chrono/02-calendar-and-timezones) — C++20 `year_month_day`, `weekday`, `sys_days`, and `zoned_time`
- [Printing durations and time](/languages/cpp/fmt/09-durations-and-time) — formatting `std::chrono` durations and timestamps directly with `<fmt/chrono.h>`
- [Casts and conversions](/languages/cpp/basics/data-types/05-casts-and-conversions) — explicit casts and preventing silent narrowing

## Official reference

- [cppreference: `std::chrono::duration`](https://cppreference.com/cpp/chrono/duration)
- [cppreference: `std::chrono::duration_cast`](https://cppreference.com/cpp/chrono/duration/duration_cast)
- [cppreference: `std::chrono::steady_clock`](https://cppreference.com/cpp/chrono/steady_clock)
- [cppreference: `std::chrono::system_clock`](https://cppreference.com/cpp/chrono/system_clock)
