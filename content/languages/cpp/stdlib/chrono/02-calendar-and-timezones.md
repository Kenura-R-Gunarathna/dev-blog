---
title: "Calendar and time zones"
date: 2026-11-24
description: "C++20 calendar dates (year_month_day, weekday, sys_days arithmetic, leap-year validation) and IANA time zones (zoned_time, current_zone, locate_zone)."
tags: [cpp, stdlib, chrono, calendar, timezones, cpp20]
lang: cpp
topic: stdlib
---

# Calendar and time zones

**C++20** turned `<chrono>` into a full calendar and time-zone library. You can construct civil dates with readable slash syntax (`2026y / November / 24d`), validate leap years with `.ok()`, perform exact day arithmetic through `sys_days`, and convert UTC timestamps into any IANA time zone with `std::chrono::zoned_time`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::chrono::year_month_day <i>ymd</i> = 2026y / std::chrono::November / 24d;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::chrono::sys_days <i>sd</i> = <i>ymd</i>;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::chrono::weekday <i>wd</i>{<i>sd</i>};</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>const auto* <i>tz</i> = std::chrono::locate_zone("Asia/Colombo");</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::chrono::zoned_time <i>zt</i>{<i>tz</i>, std::chrono::system_clock::now()};</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`year_month_day`** *(1)* — field-based Gregorian date holding `year`, `month`, and `day`. Built with `/` in Y/M/D, M/D/Y, or D/M/Y order using the `y` and `d` literals (from `std::chrono_literals` / `std::chrono`).
- **`sys_days`** *(2)* — alias for `sys_time<days>` (a `system_clock::time_point` with day precision). Implicitly converts to and from `year_month_day` for fast day arithmetic.
- **`weekday`** *(3)* — day of the week (`Sunday` through `Saturday`), constructible directly from `sys_days`.
- **`locate_zone(name)` / `current_zone()`** *(4)* — looks up a named IANA time zone (e.g. `"Asia/Colombo"`, `"UTC"`, `"America/New_York"`) or the machine's local time zone from the system tzdb.
- **`zoned_time`** *(5)* — pairs a `const time_zone*` with a UTC `sys_time`, automatically applying the right UTC offset and daylight saving rules.

---

## Explanation

### Field-based dates vs. serial day counts

C++20 splits calendar work into two complementary types so every operation is fast and unambiguous:

- **`year_month_day`** stores separate year, month, and day fields. It excels at **constructing dates**, **reading fields** (`.year()`, `.month()`, `.day()`), **validating dates** (`.ok()`), and **shifting by whole months or years** (`ymd + months{1}`).
- **`sys_days`** stores a single signed integer count of days since 1970-01-01. Convert `year_month_day` to `sys_days` whenever you want to **add or subtract days** (`sd + days{10}`), **compute the number of days between two dates** (`sd2 - sd1`), or **find the `weekday`** (`weekday{sd}`).

### Non-throwing validation with `.ok()`

Constructing an invalid calendar date like `2026y / February / 29d` does **not** throw an exception. Instead, `year_month_day::ok()` returns `false`, letting you validate user input or clamp out-of-range dates after month arithmetic (for example, `2026y / January / 31d + months{1}` produces `2026-02-31`, which is `!ok()`).

### IANA time zones (`zoned_time`)

`std::chrono::system_clock::now()` always represents a point in **UTC** (technically Unix time). Wrapping it in a `std::chrono::zoned_time` associates it with a `const std::chrono::time_zone*` from `current_zone()` or `locate_zone("Asia/Colombo")`:

- `zt.get_sys_time()` returns the underlying UTC `sys_time`.
- `zt.get_local_time()` returns the wall-clock `local_time` in that zone.
- `zt.get_info()` returns offset, abbreviation (`+0530`, `EST`, `EDT`), and DST metadata.

---

## Examples

### 1. Constructing dates with `/` literals

The `/` operator supports ISO (`Y / M / D`), US (`M / D / Y`), and European (`D / M / Y`) orderings — all three produce the exact same `year_month_day`.

<CppRun>

```cpp
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono;

    year_month_day d1 = 2026y / November / 24d;
    year_month_day d2 = November / 24 / 2026;
    year_month_day d3 = 24d / November / 2026;

    std::cout << "Year : " << static_cast<int>(d1.year()) << '\n';
    std::cout << "Month: " << static_cast<unsigned>(d1.month()) << '\n';
    std::cout << "Day  : " << static_cast<unsigned>(d1.day()) << '\n';
    std::cout << std::boolalpha
              << "All three equal? " << (d1 == d2 && d2 == d3) << '\n';
}
```

</CppRun>

Output:

```text
Year : 2026
Month: 11
Day  : 24
All three equal? true
```

### 2. Leap-year validation with `.ok()` and `last`

Use `year::is_leap()`, `year_month_day::ok()`, and the `last` specifier to handle February and month ends cleanly without manual leap-year formulas.

<CppRun>

```cpp
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono;

    auto leap_day     = 2024y / February / 29d;
    auto non_leap_day = 2026y / February / 29d;
    auto last_feb24   = year_month_day{2024y / February / last};
    auto last_feb26   = year_month_day{2026y / February / last};

    std::cout << std::boolalpha;
    std::cout << "2024 is leap?        " << (2024y).is_leap() << '\n';
    std::cout << "2026 is leap?        " << (2026y).is_leap() << '\n';
    std::cout << "2024-02-29 ok?       " << leap_day.ok() << '\n';
    std::cout << "2026-02-29 ok?       " << non_leap_day.ok() << '\n';
    std::cout << "Last day of Feb 2024: " << static_cast<unsigned>(last_feb24.day()) << '\n';
    std::cout << "Last day of Feb 2026: " << static_cast<unsigned>(last_feb26.day()) << '\n';
}
```

</CppRun>

Output:

```text
2024 is leap?        true
2026 is leap?        false
2024-02-29 ok?       true
2026-02-29 ok?       false
Last day of Feb 2024: 29
Last day of Feb 2026: 28
```

### 3. Date arithmetic and `weekday` via `sys_days`

Convert `year_month_day` to `sys_days` for day-level math and `weekday` lookups, and keep month shifts on `year_month_day` with an `.ok()` clamp for month-end dates.

<CppRun>

```cpp
#include <chrono>
#include <iostream>

int main() {
    using namespace std::chrono;

    year_month_day today = 2026y / November / 24d;
    sys_days sd = today;

    // Day-level arithmetic goes through sys_days
    year_month_day in_10_days = sd + days{10};
    sys_days new_year = 2027y / January / 1d;
    days remaining = new_year - sd;

    // Weekday from sys_days
    weekday wd{sd};
    static constexpr const char* names[] = {
        "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"
    };

    std::cout << "2026-11-24 is a " << names[wd.c_encoding()] << '\n';
    std::cout << "10 days later : "
              << static_cast<int>(in_10_days.year()) << '-'
              << static_cast<unsigned>(in_10_days.month()) << '-'
              << static_cast<unsigned>(in_10_days.day()) << '\n';
    std::cout << "Days until 2027-01-01: " << remaining.count() << '\n';

    // Month arithmetic stays on year_month_day; clamp if needed
    auto jan31 = 2026y / January / 31d;
    auto next_month = jan31 + months{1}; // 2026-02-31 (not ok!)
    if (!next_month.ok()) {
        next_month = next_month.year() / next_month.month() / last;
    }
    std::cout << "2026-01-31 + 1 month (clamped): "
              << static_cast<int>(next_month.year()) << '-'
              << static_cast<unsigned>(next_month.month()) << '-'
              << static_cast<unsigned>(next_month.day()) << '\n';
}
```

</CppRun>

Output:

```text
2026-11-24 is a Tue
10 days later : 2026-12-4
Days until 2027-01-01: 38
2026-01-31 + 1 month (clamped): 2026-2-28
```

### 4. IANA time zones with `zoned_time`, `current_zone()`, and `locate_zone()`

`zoned_time` converts a UTC `system_clock::time_point` into the machine's local time zone or any named IANA zone such as `"Asia/Colombo"` or `"America/New_York"`.

> **Standard library note:** C++20 IANA time zone database (`tzdb`) support is shipped by default in **GCC 13+ (`libstdc++`)** and **MSVC 19.29+**. Apple Clang's `libc++` currently leaves `<chrono>` timezone DB support disabled by default, so this example is shown as a standard C++20 reference snippet rather than a local runner block.

```cpp
#include <chrono>
#include <format>
#include <iostream>

int main() {
    using namespace std::chrono;

    auto now_utc = floor<seconds>(system_clock::now());

    // Machine's local time zone
    zoned_time local_now{current_zone(), now_utc};

    // Named IANA time zones
    zoned_time colombo{locate_zone("Asia/Colombo"), now_utc};
    zoned_time new_york{locate_zone("America/New_York"), now_utc};

    std::cout << std::format("UTC      : {:%Y-%m-%d %H:%M:%S %Z}\n", now_utc);
    std::cout << std::format("Local    : {:%Y-%m-%d %H:%M:%S %Z}\n", local_now);
    std::cout << std::format("Colombo  : {:%Y-%m-%d %H:%M:%S %Z}\n", colombo);
    std::cout << std::format("New York : {:%Y-%m-%d %H:%M:%S %Z}\n", new_york);

    // Converting a specific local wall-clock time to UTC
    auto meeting_colombo = zoned_time{
        "Asia/Colombo",
        local_days{2026y / November / 24d} + 14h + 30min
    };
    std::cout << std::format("Meeting in UTC: {:%Y-%m-%d %H:%M %Z}\n",
                             meeting_colombo.get_sys_time());
}
```

Example output (on GCC 14+ / MSVC):

```text
UTC      : 2026-11-24 07:10:00 UTC
Local    : 2026-11-24 12:40:00 +0530
Colombo  : 2026-11-24 12:40:00 +0530
New York : 2026-11-24 02:10:00 EST
Meeting in UTC: 2026-11-24 09:00 UTC
```

---

## Notes & gotchas

- **`year_month_day` never throws on invalid dates:** `2026y / February / 30d` compiles and runs without error — always check `.ok()` when validating user input or after adding `months`/`years`.
- **`24d` vs. `days{24}`:** `24d` is a `std::chrono::day` (the 24th day of a month), whereas `days{24}` is a `duration` of 24 days. You add `days{10}` to `sys_days`, not `10d`.
- **Month/year durations are averages:** `std::chrono::months` is defined as 1/12 of an average Gregorian year (~30.436875 days). Use `ymd + months{1}` on `year_month_day` for calendar-month shifts rather than converting `months` to `days`.
- **DST edge cases when converting local time to UTC:** During "spring forward" (a skipped hour) or "fall back" (a repeated hour), constructing `zoned_time{tz, local_tp}` throws `std::chrono::nonexistent_local_time` or `std::chrono::ambiguous_local_time`. Pass `std::chrono::choose::earliest` or `std::chrono::choose::latest` to resolve ambiguity explicitly.
- **`locate_zone` throws `std::runtime_error`** if the IANA zone name is misspelled or missing from the system's tzdb (use canonical IANA identifiers like `"Asia/Colombo"`, not abbreviations like `"IST"`).

---

## See also

- [Date and time library (`<chrono>`)](/languages/cpp/stdlib/chrono/) — full `<chrono>` hub and library map
- [Durations and clocks](/languages/cpp/stdlib/chrono/01-durations-and-clocks) — `duration`, chrono literals, `duration_cast`, and `steady_clock` vs `system_clock`
- [Printing durations and time](/languages/cpp/fmt/09-durations-and-time) — formatting `std::chrono` types with `<fmt/chrono.h>`
- [std::format](/languages/cpp/modern-cpp/18-std-format) — C++20 `std::format` specifiers

## Official reference

- [cppreference: `std::chrono::year_month_day`](https://cppreference.com/cpp/chrono/year_month_day)
- [cppreference: `std::chrono::weekday`](https://cppreference.com/cpp/chrono/weekday)
- [cppreference: `std::chrono::zoned_time`](https://cppreference.com/cpp/chrono/zoned_time)
- [cppreference: `std::chrono::locate_zone`](https://cppreference.com/cpp/chrono/locate_zone)
- [cppreference: `std::chrono::current_zone`](https://cppreference.com/cpp/chrono/current_zone)
