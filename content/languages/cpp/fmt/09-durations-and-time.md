---
title: "Printing durations and time"
date: 2026-11-09
description: "fmt/chrono.h prints std::chrono durations with units, formats them as HH:MM:SS, and formats timestamps with strftime-style specs."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing durations and time

Formats `std::chrono::duration` and `std::chrono::system_clock::time_point` directly in `fmt::print` using `<fmt/chrono.h>`. Plain `{}` prints durations with their unit suffix (`ms`, `s`, `min`), while `strftime`-style specifiers format both durations and UTC timestamps.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include &lt;fmt/chrono.h&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", <i>duration</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{:%H:%M:%S}", <i>duration</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{:%Y-%m-%d %H:%M:%S}", <i>time_point</i>);</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`<fmt/chrono.h>`** *(1)* — header providing formatters for `std::chrono` durations, time points, and `std::tm`.
- **`duration`** *(2, 3)* — any `std::chrono::duration` (e.g. `250ms`, `5min`, `2h + 30min + 15s`).
- **`%H:%M:%S`** *(3)* — `strftime`-style specifiers that split a duration into zero-padded hours, minutes, and seconds.
- **`time_point`** *(4)* — a `std::chrono::system_clock::time_point` (such as `system_clock::now()`), formatted in **UTC**.

---

## Explanation

In **(2)**, plain `{}` prints the duration's numeric count followed by its SI/chrono unit (`ns`, `us`, `ms`, `s`, `min`, `h`). When you add durations of different units (like `2h + 30min + 15s`), C++ converts the sum to the finest unit (`std::chrono::seconds`), so `{}` prints `9015s`.

In **(3)** and **(4)**, adding `:` followed by `strftime`-style specifiers breaks a duration into clock fields (`%H:%M:%S`) or formats a `system_clock::time_point` into a human-readable UTC date and time.

---

## Examples

### 1. Printing durations with units

Pass any `std::chrono::duration` to `{}` and `fmt` prints the value along with its unit (`ms`, `s`, `min`, `h`):

<CppRun>

```cpp
#include <fmt/chrono.h>
#include <fmt/core.h>
#include <chrono>

int main() {
    using namespace std::chrono_literals;

    fmt::print("Latency: {}\n", 250ms);
    fmt::print("Timeout: {}\n", 5min);

    auto duration = 2h + 30min + 15s;
    fmt::print("Duration: {}\n", duration);
}
```

</CppRun>

Output:

```text
Latency: 250ms
Timeout: 5min
Duration: 9015s
```

### 2. Formatting a duration as `HH:MM:SS`

If you *do* want a duration broken into hours, minutes, and seconds, add a `strftime`-style format spec after a colon:

<CppRun>

```cpp
#include <fmt/chrono.h>
#include <fmt/core.h>
#include <chrono>

int main() {
    using namespace std::chrono_literals;

    auto duration = 2h + 30min + 15s;

    fmt::print("Clock format: {:%H:%M:%S}\n", duration);
}
```

</CppRun>

Output:

```text
Clock format: 02:30:15
```

### 3. Printing the current time

The same `strftime`-style specifiers work on `std::chrono::system_clock::time_point`, such as `system_clock::now()`:

<CppRun>

```cpp
#include <fmt/chrono.h>
#include <fmt/core.h>
#include <chrono>

int main() {
    auto now = std::chrono::system_clock::now();

    fmt::print("Current Time (UTC): {:%Y-%m-%d %H:%M:%S}\n", now);
}
```

</CppRun>

The output changes on every run, so no fixed block is shown — it will look something like `Current Time (UTC): 2026-11-08 18:31:49.190661`.

---

## Notes & gotchas

- **UTC by default:** `system_clock::time_point` always formats in **UTC**, not local time. For local time, convert to `std::tm` via `fmt::localtime(now)` first.
- **Fractional seconds in `%S`:** When the clock or duration has sub-second precision (like microseconds on `system_clock::now()`), `%S` automatically appends fractional seconds. Cast with `std::chrono::floor<std::chrono::seconds>(now)` if you want whole seconds only.
- **Combined durations use the finest unit:** `2h + 30min + 15s` has type `std::chrono::seconds` (`9015s`), which is why `{}` prints `9015s` instead of `2h 30m 15s`.

---

## See also

- [Integers, floats and precision](/languages/cpp/fmt/04-numbers-and-precision) — formatting numbers and decimal precision
- [Strings and named arguments](/languages/cpp/fmt/03-strings-and-named-arguments) — positional and named format placeholders
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — formatting custom structs

## Official reference

- [fmt: Date and time formatting](https://fmt.dev/12.0/api/#chrono-api)
- [fmt: Chrono format specifications](https://fmt.dev/12.0/syntax/#chrono-format-specifications)
- [cppreference: std::chrono](https://en.cppreference.com/cpp/chrono)
