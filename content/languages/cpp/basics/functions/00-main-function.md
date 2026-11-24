---
title: "The main function"
date: 2026-11-24
description: "Every C++ program's entry point: valid main() signatures, argc/argv command-line arguments, exit codes, and the special rules that apply only to main."
tags: [cpp, basics, functions, main]
lang: cpp
topic: fundamentals
---

# The `main` function

Every hosted C++ program starts execution at a global function named **`main`**. It is the single entry point the operating system invokes when your binary launches, and its return value becomes the program's exit status.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>int main() { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>int main(int <i>argc</i>, char* <i>argv</i>[]) { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`int` return type** — required by the C++ standard (`void main()` is **not** valid standard C++).
- **`argc`** — *argument count*: the number of command-line strings passed to the program (always `>= 1` on normal OS launches because `argv[0]` is the program name).
- **`argv`** — *argument vector*: an array of `argc + 1` C-strings where `argv[0]` is the program name (or empty string), `argv[1] ... argv[argc - 1]` are the user's arguments, and `argv[argc]` is guaranteed to be `nullptr`.

---

## Explanation

1. Before `main()` runs, C++ initializes all global/static objects.
2. `main()` executes your program logic and returns an `int` exit code to the operating system (`0` or `EXIT_SUCCESS` means success; any non-zero value like `1` or `EXIT_FAILURE` signals an error to shells and CI scripts).
3. **Implicit `return 0;`:** Unlike every other non-`void` function in C++, if control reaches the closing `}` of `main()` without a `return` statement, the compiler automatically behaves as if you wrote `return 0;`.
4. After `main()` returns, destructors for global/static objects run and standard I/O buffers are flushed.

---

## Examples

### 1. Minimal `main()` with implicit `return 0`

Because `main` implicitly returns `0` when it reaches the end, short programs don't need an explicit `return 0;` at the bottom.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    fmt::print("Program started cleanly.\n");
} // implicitly returns 0 (success)
```

</CppRun>

Output:

```text
Program started cleanly.
```

### 2. Reading command-line arguments (`argc` and `argv`)

Wrap `argv` in `std::span` (C++20) or `std::string_view` so you can inspect arguments safely without raw pointer arithmetic.

<CppRun>

```cpp
#include <cstdlib>
#include <fmt/core.h>
#include <span>
#include <string_view>

int main(int argc, char* argv[]) {
    std::span<char*> args(argv, static_cast<std::size_t>(argc));

    fmt::print("argc = {}\n", args.size());
    fmt::print("program name is non-empty: {}\n", !std::string_view(args[0]).empty());

    for (std::size_t i = 1; i < args.size(); ++i) {
        fmt::print("  arg[{}] = {}\n", i, args[i]);
    }

    return EXIT_SUCCESS; // portable macro from <cstdlib> (equals 0)
}
```

</CppRun>

Output:

```text
argc = 1
program name is non-empty: true
```

### 3. Returning an error code on failure

Shell scripts (`&&`, `||`, `$?`), Makefiles, and CI pipelines rely on your exit code to know whether a command succeeded.

<CppRun>

```cpp
#include <cstdlib>
#include <fmt/core.h>

int main() {
    bool config_loaded = true;
    if (!config_loaded) {
        fmt::print(stderr, "error: missing config file\n");
        return EXIT_FAILURE; // non-zero exit status
    }

    fmt::print("config loaded successfully\n");
    return EXIT_SUCCESS;
}
```

</CppRun>

Output:

```text
config loaded successfully
```

---

## Notes & gotchas

- **`main` has special restrictions:** In standard C++, `main` **cannot** be overloaded, **cannot** be called recursively by your own code, **cannot** have its address taken (`&main`), and **cannot** be `inline`, `static`, `constexpr`, `consteval`, or a coroutine.
- **No `void main()`:** Always write `int main()`. Even if an older compiler accepts `void main()` as an extension, it is non-standard and fails on strict builds.
- **Don't hand-parse complex flags:** For anything beyond 1–2 positional arguments, reach for a real CLI parser like [CLI11](/languages/cpp/CLI11/01-first-app) instead of manually looping over `argv`.
- **Implementation-defined 3rd parameter:** Some platforms allow `int main(int argc, char* argv[], char* envp[])` to read environment variables, though `std::getenv` from `<cstdlib>` is the portable standard way.

---

## See also

- [Parameters and return values](/languages/cpp/basics/functions/01-parameters-and-return-values) — how regular C++ functions work
- [CLI11: First app](/languages/cpp/CLI11/01-first-app) — parsing real command-line flags cleanly
- [`std::span`](/languages/cpp/modern-cpp/04-span) — wrapping `(argv, argc)` safely

## Official reference

- [cppreference: `main` function](https://cppreference.com/cpp/language/main_function)
- [cppreference: `EXIT_SUCCESS` / `EXIT_FAILURE`](https://cppreference.com/cpp/utility/program/EXIT_status)
