---
title: "zstd: Getting Started & Installation"
date: 2026-12-01
description: "How to install libzstd on macOS, Linux, and Windows, wire it into CMake, vcpkg, Conan, or pkg-config, and verify your setup."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# zstd: Getting Started & Installation

**Zstandard (`zstd`)** is Meta's fast, high-ratio lossless compression library. It exposes a clean, stable C API (`<zstd.h>`) that links cleanly into C and C++ projects and supports one-shot buffer compression, reusable contexts, streaming, and trained dictionaries.

| Property | Value |
|---|---|
| **Repository** | `github.com/facebook/zstd` |
| **Distribution** | Compiled C library (`libzstd`) + `<zstd.h>` header |
| **Minimum Standard** | C99 / C++11+ |
| **CMake Target** | `zstd::libzstd_shared` or `zstd::libzstd_static` |
| **Include & Link** | `#include <zstd.h>` and `-lzstd` |

---

## Install via OS Package Manager

::: code-group

```bash [macOS (Homebrew)]
brew install zstd
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install libzstd-dev
```

```bash [Fedora / RHEL]
sudo dnf install libzstd-devel
```

```bash [Arch Linux]
sudo pacman -S zstd
```

```powershell [Windows (vcpkg / MSYS2)]
# vcpkg
vcpkg install zstd

# MSYS2 (UCRT64)
pacman -S mingw-w64-ucrt-x86_64-zstd
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(zstd_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

find_package(zstd CONFIG REQUIRED)

add_executable(zstd_demo main.cpp)
# Use zstd::libzstd_static if you prefer static linking
target_link_libraries(zstd_demo PRIVATE
  $<IF:$<TARGET_EXISTS:zstd::libzstd_shared>,zstd::libzstd_shared,zstd::libzstd_static>
)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  zstd
  GIT_REPOSITORY https://github.com/facebook/zstd.git
  GIT_TAG        v1.5.6
  SOURCE_SUBDIR  build/cmake
)
set(ZSTD_BUILD_PROGRAMS OFF CACHE BOOL "" FORCE)
set(ZSTD_BUILD_TESTS OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(zstd)

add_executable(zstd_demo main.cpp)
target_link_libraries(zstd_demo PRIVATE libzstd_static)
```

```json [vcpkg.json]
{
  "name": "zstd-demo",
  "version-string": "0.1.0",
  "dependencies": ["zstd"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
zstd/1.5.6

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
  -I"$(brew --prefix zstd)/include" \
  -L"$(brew --prefix zstd)/lib" \
  main.cpp -lzstd -o zstd_demo
```

```bash [Linux (pkg-config)]
g++ -std=c++20 main.cpp $(pkg-config --cflags --libs libzstd) -o zstd_demo
```

```bash [Linux (Direct)]
g++ -std=c++20 main.cpp -lzstd -o zstd_demo
```

:::

---

## Verify Your Setup

```cpp
#include <iostream>
#include <zstd.h>

int main() {
    std::cout << "zstd version: " << ZSTD_versionString() << '\n';
}
```

---

## In This Series

1. [Compress and decompress a buffer](./01-compress-and-decompress)
2. [Compression levels](./02-levels)
3. [Contexts and RAII](./03-contexts-and-raii)
4. [Streaming compression](./04-streaming)
5. [Dictionaries](./05-dictionaries)
6. [Errors and pitfalls](./06-errors-and-pitfalls)
