---
title: "Integers, floats and precision"
date: 2026-11-09
description: "Printing ints, floats, and doubles with fmt — and controlling decimal places with {:.2f}."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Integers, floats and precision

Formats integers and floating-point numbers cleanly with `{}` and lets you pin exact decimal places with `{:.Nf}`. Default float formatting picks the shortest exact decimal representation, while fixed-point specs keep prices, percentages, and tables aligned and rounded.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fmt::print("{}", <i>number</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{:.<i>N</i>f}", <i>floating_point</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`number`** *(1)* — any integer (`int`, `long`, etc.) or floating-point (`float`, `double`) expression.
- **`:`** *(2)* — introduces the format specification inside a replacement field.
- **`.N`** *(2)* — precision: the exact number of digits to print after the decimal point when paired with `f`.
- **`f`** *(2)* — fixed-point presentation (never switches to scientific notation).

---

## Explanation

In **(1) default formatting**, integers print in base 10, and floating-point values use the shortest decimal text that round-trips back to the exact same `float` or `double` bit pattern (so `float` naturally displays fewer digits than `double`).

In **(2) fixed-point precision**, `{:.Nf}` rounds the value to `N` digits after the decimal point and pads with trailing zeros if needed (e.g. `3.5` with `{:.2f}` becomes `3.50`).

---

## Examples

### 1. Integers and expressions

Integers print in base 10 by default, and you can pass variables or full expressions directly to `fmt::print`:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int a = 20;
    int b = 30;

    fmt::print("Sum = {}\n", a + b);
}
```

</CppRun>

Output:

```text
Sum = 50
```

### 2. Default `float` and `double` output

With plain `{}`, `fmt` prints the shortest decimal text that parses back to the exact same floating-point value. Because a `float` has less precision than a `double`, the two types naturally show different numbers of digits:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    float sin_30_deg = 0.5f;
    float cos_30_deg = 0.8660f;
    float tan_30_deg = sin_30_deg / cos_30_deg;

    double candle_O = 78.2344123;
    double candle_C = 75.1200000;
    double volume   = 1500.50;
    double svd      = (candle_O - candle_C) * volume;

    fmt::print("tan 30 deg = {}\n", tan_30_deg);
    fmt::print("svd        = {}\n", svd);
}
```

</CppRun>

Output:

```text
tan 30 deg = 0.5773672
svd        = 4673.175656149997
```

### 3. Fixing decimal places with `{:.2f}`

When you want clean, fixed decimals — for prices, percentages, or tables — add a format spec after a colon. `{:.2f}` means "fixed-point (`f`) with 2 digits after the decimal point (`.2`), rounded":

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    double candle_O = 78.2344123;
    double candle_C = 75.1200000;
    double volume   = 1500.50;
    double svd      = (candle_O - candle_C) * volume;

    fmt::print("exact:      {}\n", svd);
    fmt::print("2 decimals: {:.2f}\n", svd);
    fmt::print("4 decimals: {:.4f}\n", svd);
}
```

</CppRun>

Output:

```text
exact:      4673.175656149997
2 decimals: 4673.18
4 decimals: 4673.1757
```

---

## Notes & gotchas

- **`.N` without `f` means significant digits:** `{:.2}` (without `f`) formats 2 *total* significant digits (often switching to scientific notation like `4.7e+03`), whereas `{:.2f}` fixes 2 digits *after the decimal point*.
- **No precision on integers:** Applying `{:.2f}` to an `int` fails to compile — cast to `double` first if you want decimals on an integer value.
- **Dynamic precision:** You can pass the precision as a runtime argument with nested braces: `fmt::print("{:.{}f}", value, decimals)`.

---

## See also

- [Booleans, chars and number bases](/languages/cpp/fmt/05-bool-char-and-bases) — hex, binary, and octal integer formatting
- [Strings and named arguments](/languages/cpp/fmt/03-strings-and-named-arguments) — positional and named placeholders
- [Printing durations and time](/languages/cpp/fmt/09-durations-and-time) — formatting `std::chrono` durations and timestamps

## Official reference

- [fmt: Format specification mini-language](https://fmt.dev/12.0/syntax/#format-specification-mini-language)
