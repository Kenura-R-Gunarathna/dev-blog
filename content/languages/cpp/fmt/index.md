---
title: "{fmt}: Getting Started & Installation"
date: 2026-12-01
description: "How to install {fmt} (fmtlib) on macOS, Linux, and Windows, configure CMake, vcpkg, Conan, or header-only mode, and verify your setup."
tags: [cpp, fmt]
lang: cpp
topic: formatting
---

# {fmt}: Getting Started & Installation

**{fmt}** (`fmtlib`) is a fast, type-safe C++ formatting library and the direct ancestor of C++20 `std::format` and C++23 `std::print`. Compared to the standard library, `{fmt}` is typically faster, supports older C++ standards, and includes extras like `fmt/ranges.h`, `fmt/color.h`, and `fmt/chrono.h`.

| Property | Value |
|---|---|
| **Repository** | `github.com/fmtlib/fmt` |
| **Distribution** | Compiled library (recommended) or header-only (`FMT_HEADER_ONLY`) |
| **Minimum Standard** | C++11 |
| **CMake Target** | `fmt::fmt` (compiled) or `fmt::fmt-header-only` |
| **Include** | `#include <fmt/core.h>`, `#include <fmt/ranges.h>` |

> [!TIP]
> Prefer the **compiled** target (`fmt::fmt`) over `fmt::fmt-header-only` in real projects — it cuts compile times significantly.

---

## Install via OS Package Manager

::: code-group

```bash [macOS (Homebrew)]
brew install fmt
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install libfmt-dev
```

```bash [Fedora / RHEL]
sudo dnf install fmt-devel
```

```bash [Arch Linux]
sudo pacman -S fmt
```

```powershell [Windows (vcpkg / MSYS2)]
# vcpkg
vcpkg install fmt

# MSYS2 (UCRT64)
pacman -S mingw-w64-ucrt-x86_64-fmt
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(fmt_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

find_package(fmt CONFIG REQUIRED)

add_executable(fmt_demo main.cpp)
target_link_libraries(fmt_demo PRIVATE fmt::fmt)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  fmt
  GIT_REPOSITORY https://github.com/fmtlib/fmt.git
  GIT_TAG        11.0.2
)
FetchContent_MakeAvailable(fmt)

add_executable(fmt_demo main.cpp)
target_link_libraries(fmt_demo PRIVATE fmt::fmt)
```

```json [vcpkg.json]
{
  "name": "fmt-demo",
  "version-string": "0.1.0",
  "dependencies": ["fmt"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
fmt/11.0.2

[generators]
CMakeDeps
CMakeToolchain
```

:::

---

## Compile Directly from the Terminal

::: code-group

```bash [macOS (Homebrew)]
clang++ -std=c++20 \
  -I"$(brew --prefix fmt)/include" \
  -L"$(brew --prefix fmt)/lib" \
  main.cpp -lfmt -o fmt_demo
```

```bash [Linux (pkg-config)]
g++ -std=c++20 main.cpp $(pkg-config --cflags --libs fmt) -o fmt_demo
```

```bash [Header-Only Mode (No Link)]
g++ -std=c++20 -DFMT_HEADER_ONLY -I/path/to/fmt/include main.cpp -o fmt_demo
```

:::

---

## Verify Your Setup

```cpp
#include <fmt/ranges.h>
#include <vector>

int main() {
    std::vector<int> nums = {1, 2, 3, 4};
    fmt::print("fmt works! nums = {}\n", nums);
}
```

---

## In This Series

1. [Printing vectors](./01-vectors)
2. [Sets and maps](./02-sets-and-maps)
3. [Strings and named arguments](./03-strings-and-named-arguments)
4. [Numbers and precision](./04-numbers-and-precision)
5. [Bool, char, and bases](./05-bool-char-and-bases)
6. [Pairs and tuples](./06-pairs-and-tuples)
7. [Pointers](./07-pointers)
8. [Custom types](./08-custom-types)
9. [Durations and time](./09-durations-and-time)
