---
title: "Strings and named arguments"
date: 2026-11-09
description: "Fill format strings with positional {} placeholders, or switch to readable named placeholders with fmt::arg and the _a literal."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Strings and named arguments

Replaces placeholders inside format strings using automatic positional order (`{}`), explicit indices (`{0}`, `{1}`), or readable named placeholders (`{name}`). Named arguments make longer templates self-documenting and immune to argument-order mix-ups.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fmt::print("{} {}", <i>arg0</i>, <i>arg1</i>);</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{1} {0}", <i>arg0</i>, <i>arg1</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{<i>name</i>}", fmt::arg("<i>name</i>", <i>value</i>));</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{<i>name</i>}", "<i>name</i>"_a = <i>value</i>);</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`{}`** *(1)* — automatic positional placeholder; consumes arguments left to right.
- **`{0}`, `{1}`** *(2)* — explicit zero-based index; lets you reorder or repeat the same argument without passing it twice.
- **`fmt::arg("name", value)`** *(3)* — binds a value to `{name}` in `<fmt/core.h>`.
- **`"name"_a = value`** *(4)* — shorthand user-defined literal from `using namespace fmt::literals;` (requires `<fmt/format.h>`).

---

## Explanation

In **(1)** and **(2)**, placeholders match arguments by position. Automatic `{}` is concise for short messages, while numbered `{0}`, `{1}` let you reference an argument multiple times or rearrange words (for example, in localized strings).

In **(3)** and **(4)**, placeholders match arguments by name instead of position, so the order you pass arguments to `fmt::print` no longer matters.

---

## Examples

### 1. Positional placeholders

By default, each `{}` takes the next argument in order. You can also put a zero-based index inside the braces (`{0}`, `{1}`) to reorder or reuse an argument without passing it twice:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    fmt::print("{} {}\n", "Kenura", "Ransana");
    fmt::print("{1}, {0} ({0})\n", "Kenura", "Ransana");
}
```

</CppRun>

Output:

```text
Kenura Ransana
Ransana, Kenura (Kenura)
```

### 2. Named arguments with `fmt::arg`

Instead of counting positions, you can put a name inside the braces and pass each value with `fmt::arg("name", value)`. Order no longer matters:

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    fmt::print("{fname} {lname}\n",
               fmt::arg("fname", "Kenura"),
               fmt::arg("lname", "Ransana"));
}
```

</CppRun>

Output:

```text
Kenura Ransana
```

### 3. Shorter syntax with the `_a` literal

Typing `fmt::arg(...)` over and over can get noisy. If you include `<fmt/format.h>` and pull in `fmt::literals`, you can write `"name"_a = value` instead:

<CppRun>

```cpp
#include <fmt/format.h>   // not just core.h: the _a literal lives here

int main() {
    using namespace fmt::literals;

    fmt::print("{country} {city}\n",
               "country"_a = "Sri Lanka",
               "city"_a = "Colombo");
}
```

</CppRun>

Output:

```text
Sri Lanka Colombo
```

---

## Notes & gotchas

- **Header for `_a`:** `fmt::arg` works with `<fmt/core.h>`, but the `_a` literal requires `<fmt/format.h>`. An error like `expected namespace name` on `fmt::literals` means `<fmt/format.h>` is missing.
- **No mixing automatic and manual indices:** You cannot combine `{}` and `{0}` in the same format string — `fmt` rejects that at compile time.
- **Named arguments are `{fmt}`-only:** C++20 `std::format` supports positional `{}` and indexed `{0}`, `{1}`, but does **not** include named arguments (`fmt::arg` / `_a`).

---

## See also

- [Integers, floats and precision](/languages/cpp/fmt/04-numbers-and-precision) — adding format specs like `{:.2f}` inside placeholders
- [Booleans, chars and number bases](/languages/cpp/fmt/05-bool-char-and-bases) — type specifiers for booleans, chars, and integer bases
- [Printing vectors](/languages/cpp/fmt/01-vectors) — formatting containers with `{}` and `fmt::join`

## Official reference

- [fmt: Named arguments](https://fmt.dev/12.0/api/#named-arguments)
- [fmt: Format string syntax, replacement fields](https://fmt.dev/12.0/syntax/#replacement-field)
