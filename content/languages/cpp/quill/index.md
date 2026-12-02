---
title: "Quill: Getting Started & Installation"
date: 2026-12-01
description: "How to install Quill on macOS, Linux, and Windows, integrate with CMake, vcpkg, or Conan, and verify your setup."
tags: [cpp, quill]
lang: cpp
topic: logging
---

# Quill: Getting Started & Installation

**Quill** is an ultra-low-latency, asynchronous C++17 logging library. Your hot thread pushes raw arguments into a lock-free SPSC queue while a dedicated background thread handles formatting and I/O. Since v4+, Quill is **header-only** with a bundled copy of `{fmt}` and zero external dependencies (just `pthreads` on Linux/macOS).

| Property | Value |
|---|---|
| **Repository** | `github.com/odygrd/quill` |
| **Distribution** | Header-only (since v4+) |
| **Minimum Standard** | C++17 |
| **CMake Target** | `quill::quill` |
| **Include** | `#include <quill/SimpleSetup.h>`, `#include <quill/LogMacros.h>` |

---

## Install via OS Package Manager

> [!NOTE]
> Quill is packaged in Homebrew, vcpkg, Conan, and AUR/Arch, while Ubuntu/Debian and Fedora repos either lack it or ship older releases. On Linux, **CMake `FetchContent`**, **vcpkg**, or **Conan** is usually the cleanest way to get the latest header-only v7+ release.

::: code-group

```bash [macOS (Homebrew)]
brew install quill
```

```bash [Ubuntu / Debian (Build & Install)]
git clone --depth 1 --branch v7.5.0 https://github.com/odygrd/quill.git
cmake -S quill -B quill/build -DCMAKE_INSTALL_PREFIX=/usr/local
sudo cmake --install quill/build
```

```bash [Fedora / RHEL (Build & Install)]
git clone --depth 1 --branch v7.5.0 https://github.com/odygrd/quill.git
cmake -S quill -B quill/build -DCMAKE_INSTALL_PREFIX=/usr/local
sudo cmake --install quill/build
```

```bash [Arch Linux (AUR)]
yay -S quill
```

```powershell [Windows (vcpkg)]
vcpkg install quill
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(quill_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 17)

find_package(quill CONFIG REQUIRED)

add_executable(quill_demo main.cpp)
target_link_libraries(quill_demo PRIVATE quill::quill)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  quill
  GIT_REPOSITORY https://github.com/odygrd/quill.git
  GIT_TAG        v7.5.0
)
FetchContent_MakeAvailable(quill)

add_executable(quill_demo main.cpp)
target_link_libraries(quill_demo PRIVATE quill::quill)
```

```json [vcpkg.json]
{
  "name": "quill-demo",
  "version-string": "0.1.0",
  "dependencies": ["quill"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
quill/7.5.0

[generators]
CMakeDeps
CMakeToolchain
```

:::

---

## Compile Directly from the Terminal

Quill is header-only, so you only need the include directory and `-pthread` on Unix platforms:

::: code-group

```bash [macOS (Homebrew)]
clang++ -std=c++17 -pthread \
  -I"$(brew --prefix quill)/include" \
  main.cpp -o quill_demo
```

```bash [Linux]
g++ -std=c++17 -pthread -I/usr/local/include main.cpp -o quill_demo
```

:::

---

## Verify Your Setup

```cpp
#include <quill/LogMacros.h>
#include <quill/SimpleSetup.h>

int main() {
    quill::Logger* logger = quill::simple_logger();
    LOG_INFO(logger, "Quill is up and running on thread {}", 1);
}
```

---

## In This Series

1. [Your first log](./01-first-log)
2. [Frontend and backend](./02-frontend-and-backend)
3. [Levels and macros](./03-levels-and-macros)
4. [Patterns](./04-patterns)
5. [Sinks and files](./05-sinks-and-files)
6. [Logging custom types](./06-logging-types)
7. [Backtrace and threads](./07-backtrace-and-threads)
8. [Common pitfalls](./08-pitfalls)
