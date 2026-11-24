---
title: "Printing pointers"
date: 2026-11-09
description: "Why fmt refuses raw pointers by default, and how fmt::ptr prints addresses for raw, smart, and null pointers."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# Printing pointers

Prints the hexadecimal memory address of a raw or smart pointer by wrapping it in `fmt::ptr`. By design, `fmt` refuses to format typed raw pointers like `int*` directly so you cannot accidentally log an address when you meant to dereference `*ptr`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>#include &lt;fmt/format.h&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", fmt::ptr(<i>raw_ptr</i>));</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>fmt::print("{}", fmt::ptr(<i>smart_ptr</i>.get()));</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`<fmt/format.h>`** *(1)* — header declaring `fmt::ptr` (also available via `<fmt/core.h>` in newer `{fmt}` releases, though `<fmt/format.h>` guarantees full pointer formatting support).
- **`raw_ptr`** *(2)* — any object pointer `T*` or `const T*` (including `nullptr`); converted to `const void*` and formatted as `0x...`.
- **`smart_ptr.get()`** *(3)* — extracts the underlying raw pointer from `std::unique_ptr` or `std::shared_ptr` (note: `fmt::ptr(smart_ptr)` also accepts `std::unique_ptr` and `std::shared_ptr` directly).

---

## Explanation

`fmt` only formats `const void*`, `void*`, and `std::nullptr_t` as pointer addresses by default. Passing `int*` or `double*` directly is a compile error, preventing the classic bug where forgetting `*` silently prints `0x7ffee...` instead of the value.

Wrapping a pointer in `fmt::ptr(p)` explicitly casts it to `const void*`, signaling to `fmt` that you intentionally want the hexadecimal memory address.

---

## Examples

### 1. Printing a raw pointer's address

`fmt::ptr()` converts any raw pointer into a `const void*`, telling `fmt` explicitly that you want its hexadecimal memory address:

<CppRun>

```cpp
#include <fmt/format.h>

int main() {
    int secret = 42;
    int* ptr = &secret;

    fmt::print("Pointer Address: {}\n", fmt::ptr(ptr));
}
```

</CppRun>

Because memory addresses change from run to run, there is no single fixed output — running this prints something like `Pointer Address: 0x16f3e2a4c`.

### 2. Null pointers and smart pointers

A `nullptr` passed to `fmt::ptr()` always prints cleanly as `0x0`. For smart pointers like `std::unique_ptr`, pass the underlying raw pointer with `.get()`:

<CppRun>

```cpp
#include <fmt/format.h>
#include <memory>

int main() {
    int* empty = nullptr;
    fmt::print("Null:  {}\n", fmt::ptr(empty));

    auto owned = std::make_unique<int>(42);
    fmt::print("Owned: {} (value = {})\n", fmt::ptr(owned.get()), *owned);
}
```

</CppRun>

The `Null:` line is always `Null:  0x0`, while the `Owned:` address changes each run (for example, `Owned: 0x600001a04010 (value = 42)`).

---

## Notes & gotchas

- **`const char*` is treated as a C-string:** Passing a `const char*` directly prints the null-terminated string it points to. Wrap it in `fmt::ptr(cstr)` if you want its memory address instead.
- **Function pointers are not object pointers:** `fmt::ptr` only works on object pointers (`T*`), not function pointers or member function pointers.
- **Smart pointers work directly too:** `fmt::ptr` has overloads for `std::unique_ptr` and `std::shared_ptr`, so `fmt::ptr(owned)` and `fmt::ptr(owned.get())` print the same address.

---

## See also

- [Booleans, chars and number bases](/languages/cpp/fmt/05-bool-char-and-bases) — formatting integers in hexadecimal with `{:#x}`
- [Strings and named arguments](/languages/cpp/fmt/03-strings-and-named-arguments) — positional and named placeholders
- [Printing your own types with format_as](/languages/cpp/fmt/08-custom-types) — defining custom formatting for user structs

## Official reference

- [fmt: fmt::ptr](https://fmt.dev/12.0/api/#ptr)
