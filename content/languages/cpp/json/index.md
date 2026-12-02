---
title: "nlohmann/json: Getting Started & Installation"
date: 2026-12-01
description: "How to install nlohmann/json on macOS, Linux, and Windows, integrate with CMake, vcpkg, Conan, or single-header builds, and verify your setup."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# nlohmann/json: Getting Started & Installation

**nlohmann/json** is the de facto standard C++ JSON library, designed to make JSON feel like a first-class native C++ type. It is header-only, has zero external dependencies, and supports JSON Pointer, JSON Patch, CBOR, MessagePack, and BSON.

| Property | Value |
|---|---|
| **Repository** | `github.com/nlohmann/json` |
| **Distribution** | Header-only (also available as single-header `json.hpp`) |
| **Minimum Standard** | C++11 |
| **CMake Target** | `nlohmann_json::nlohmann_json` |
| **Include** | `#include <nlohmann/json.hpp>` |

> [!TIP]
> If you only need forward declarations in your own header files, include `#include <nlohmann/json_fwd.hpp>` instead of the full `json.hpp` to keep compile times fast.

---

## Install via OS Package Manager

::: code-group

```bash [macOS (Homebrew)]
brew install nlohmann-json
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install nlohmann-json3-dev
```

```bash [Fedora / RHEL]
sudo dnf install json-devel
```

```bash [Arch Linux]
sudo pacman -S nlohmann-json
```

```powershell [Windows (vcpkg / MSYS2)]
# vcpkg
vcpkg install nlohmann-json

# MSYS2 (UCRT64)
pacman -S mingw-w64-ucrt-x86_64-nlohmann-json
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(json_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

find_package(nlohmann_json CONFIG REQUIRED)

add_executable(json_demo main.cpp)
target_link_libraries(json_demo PRIVATE nlohmann_json::nlohmann_json)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

# Using the release tarball is much faster than cloning the full git repo (which includes test data)
FetchContent_Declare(
  json
  URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
)
FetchContent_MakeAvailable(json)

add_executable(json_demo main.cpp)
target_link_libraries(json_demo PRIVATE nlohmann_json::nlohmann_json)
```

```json [vcpkg.json]
{
  "name": "json-demo",
  "version-string": "0.1.0",
  "dependencies": ["nlohmann-json"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
nlohmann_json/3.11.3

[generators]
CMakeDeps
CMakeToolchain
```

```bash [Single Header (Zero Setup)]
mkdir -p include/nlohmann
curl -fsSL https://github.com/nlohmann/json/releases/download/v3.11.3/json.hpp \
  -o include/nlohmann/json.hpp
```

:::

---

## Compile Directly from the Terminal

Header-only — just point the compiler at the include directory:

::: code-group

```bash [macOS (Homebrew)]
clang++ -std=c++20 -I"$(brew --prefix nlohmann-json)/include" main.cpp -o json_demo
```

```bash [Linux (System Package)]
g++ -std=c++20 main.cpp -o json_demo
```

```bash [Single Header]
g++ -std=c++20 -Iinclude main.cpp -o json_demo
```

:::

---

## Verify Your Setup

```cpp
#include <iostream>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {{"library", "nlohmann/json"}, {"ready", true}};
    std::cout << j.dump(2) << '\n';
}
```

---

## In This Series

1. [Creating JSON values](./01-creating-values)
2. [Parsing and dumping](./02-parsing-and-dumping)
3. [Reading values](./03-reading-values)
4. [Types and conversions](./04-types-and-conversions)
5. [Iterating](./05-iterating)
6. [Modifying values](./06-modifying-values)
7. [Your own types](./07-your-own-types)
8. [Streams](./08-streams)
9. [JSON Pointer and Patch](./09-pointer-and-patch)
10. [Common pitfalls](./10-pitfalls)
