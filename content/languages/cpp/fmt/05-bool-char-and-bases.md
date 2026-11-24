---
title: "Booleans, chars and number bases"
date: 2026-11-09
description: "bool prints as true/false, char as a character, and {:x}, {:b}, {:o} (with optional # prefixes) format integers in other bases."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Booleans, chars and number bases

Formats `bool` as `true`/`false` and `char` as a character by default, without needing stream manipulators like `std::boolalpha`. For integers, a single type specifier after `:` switches to hexadecimal, binary, or octal, with `#` adding the standard base prefix.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fmt::print("{}", <i>bool_or_char</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{:<i>type</i>}", <i>integer</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{:#<i>type</i>}", <i>integer</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`bool_or_char`** *(1)* — `bool` prints as `true` or `false`; `char` prints as the character itself.
- **`type`** *(2, 3)* — integer base specifier: `x` (lowercase hex), `X` (uppercase hex), `b` (binary), `B` (binary with uppercase `0B` prefix), `o` (octal), or `d` (decimal).
- **`#`** *(3)* — alternate-form flag; prepends `0x`, `0X`, `0b`, or `0` before the digits.

---

## Explanation

In **(1)**, `fmt` chooses human-readable defaults: `bool` displays as text (`true`/`false`) rather than `1`/`0`, and `char` displays as a character rather than its ASCII code.

In **(2)** and **(3)**, adding `:x`, `:X`, `:b`, or `:o` converts an integer to the requested base. Placing `#` before the base letter adds the C++ literal prefix (`0x`, `0X`, `0b`, `0`) so the base is immediately clear in logs and debug output.

---

## Examples

### 1. Booleans and characters

A `bool` prints as the words `true` or `false`, and a `char` prints as the character itself:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    bool is_active = true;
    char grade = 'A';

    fmt::print("Active: {}\n", is_active);
    fmt::print("Grade:  {}\n", grade);
}
```

</CppRun>

Output:

```text
Active: true
Grade:  A
```

### 2. Formatting integers in hex, binary, and octal

Put a type letter after a colon to switch the base of an integer: `x` for lowercase hex, `X` for uppercase hex, `b` for binary, and `o` for octal:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int number = 255;

    fmt::print("Hex:    {:x}\n", number);
    fmt::print("HEX:    {:X}\n", number);
    fmt::print("Binary: {:b}\n", number);
    fmt::print("Octal:  {:o}\n", number);
}
```

</CppRun>

Output:

```text
Hex:    ff
HEX:    FF
Binary: 11111111
Octal:  377
```

### 3. Adding base prefixes with `#`

If you want the usual `0x`, `0X`, `0b`, or `0` prefix in front of the digits, add `#` (the "alternate form" flag) right before the base letter:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int number = 255;

    fmt::print("Hex:    {:#x}\n", number);
    fmt::print("HEX:    {:#X}\n", number);
    fmt::print("Binary: {:#b}\n", number);
    fmt::print("Octal:  {:#o}\n", number);
}
```

</CppRun>

Output:

```text
Hex:    0xff
HEX:    0XFF
Binary: 0b11111111
Octal:  0377
```

---

## Notes & gotchas

- **Numeric output for `bool` or `char`:** Use `{:d}` if you explicitly want `1`/`0` for a `bool` or the integer code (e.g. `65` for `'A'`) for a `char`.
- **Zero-padding with `#`:** Combine `#`, `0`, and a width — e.g. `{:#06x}` formats `255` as `0x00ff` (the total width `6` includes the `0x` prefix).
- **Octal zero edge case:** Formatting `0` with `{:#o}` prints `0` (not `00`), since `0` already starts with a leading zero.

---

## See also

- [Integers, floats and precision](/languages/cpp/fmt/04-numbers-and-precision) — decimal numbers and fixed-point rounding
- [Printing pointers](/languages/cpp/fmt/07-pointers) — printing hexadecimal memory addresses with `fmt::ptr`
- [Strings and named arguments](/languages/cpp/fmt/03-strings-and-named-arguments) — positional and named placeholders

## Official reference

- [fmt: Format specification mini-language](https://fmt.dev/12.0/syntax/#format-specification-mini-language)
