---
title: "spdlog: Getting Started & Installation"
date: 2026-12-01
description: "How to install spdlog on macOS, Linux, and Windows, configure CMake, vcpkg, Conan, or header-only mode, and verify your setup."
tags: [cpp, spdlog]
lang: cpp
topic: logging
---

# spdlog: Getting Started & Installation

**spdlog** is a fast, widely adopted C++ logging library built on top of `{fmt}`. It supports console, file, rotating, daily, and syslog sinks, custom formatting patterns, backtrace ring buffers, and optional async logging.

| Property | Value |
|---|---|
| **Repository** | `github.com/gabime/spdlog` |
| **Distribution** | Compiled static/shared library (recommended) or header-only |
| **Minimum Standard** | C++11 |
| **CMake Target** | `spdlog::spdlog` (compiled) or `spdlog::spdlog_header_only` |
| **Include** | `#include <spdlog/spdlog.h>` |

> [!TIP]
> Most OS packages (Homebrew, APT, DNF, Arch) compile `spdlog` against the system `{fmt}` library (`-DSPDLOG_FMT_EXTERNAL`). When linking directly on the command line without CMake, pass both `-lspdlog` and `-lfmt`.

---

## Install via OS Package Manager

::: code-group

```bash [macOS (Homebrew)]
brew install spdlog
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install libspdlog-dev
```

```bash [Fedora / RHEL]
sudo dnf install spdlog-devel
```

```bash [Arch Linux]
sudo pacman -S spdlog
```

```powershell [Windows (vcpkg / MSYS2)]
# vcpkg
vcpkg install spdlog

# MSYS2 (UCRT64)
pacman -S mingw-w64-ucrt-x86_64-spdlog
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(spdlog_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

find_package(spdlog CONFIG REQUIRED)

add_executable(spdlog_demo main.cpp)
target_link_libraries(spdlog_demo PRIVATE spdlog::spdlog)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  spdlog
  GIT_REPOSITORY https://github.com/gabime/spdlog.git
  GIT_TAG        v1.15.0
)
FetchContent_MakeAvailable(spdlog)

add_executable(spdlog_demo main.cpp)
target_link_libraries(spdlog_demo PRIVATE spdlog::spdlog)
```

```json [vcpkg.json]
{
  "name": "spdlog-demo",
  "version-string": "0.1.0",
  "dependencies": ["spdlog"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
spdlog/1.15.0

[generators]
CMakeDeps
CMakeToolchain
```

:::

---

## Compile Directly from the Terminal

::: code-group

```bash [macOS (Homebrew)]
clang++ -std=c++20 -DSPDLOG_FMT_EXTERNAL \
  -I"$(brew --prefix spdlog)/include" \
  -I"$(brew --prefix fmt)/include" \
  -L"$(brew --prefix spdlog)/lib" \
  -L"$(brew --prefix fmt)/lib" \
  main.cpp -lspdlog -lfmt -o spdlog_demo
```

```bash [Linux (pkg-config)]
g++ -std=c++20 main.cpp $(pkg-config --cflags --libs spdlog) -o spdlog_demo
```

```bash [Header-Only (From Source Clone)]
g++ -std=c++20 -I/path/to/spdlog/include main.cpp -pthread -o spdlog_demo
```

:::

---

## Verify Your Setup

```cpp
#include <spdlog/spdlog.h>

int main() {
    spdlog::info("spdlog works! answer = {}", 42);
    spdlog::warn("careful now");
}
```

---

## In This Series

1. [First log](./01-first-log)
2. [Patterns](./02-patterns)
3. [Named logs](./03-named-logs)
4. [Sinks and files](./04-sinks-and-files)
5. [Rotating and daily files](./05-rotating-and-daily)
6. [Custom types](./06-custom-types)
7. [Macros and source location](./07-macros-and-source-location)
8. [Flushing and backtrace](./08-flushing-and-backtrace)
9. [Async logging](./09-async-logging)
10. [Common pitfalls](./10-pitfalls)
