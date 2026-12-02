---
title: "CLI11: Getting Started & Installation"
date: 2026-12-01
description: "How to install CLI11 on macOS, Linux, and Windows, wire it into CMake, vcpkg, Conan, or single-header builds, and verify your setup."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# CLI11: Getting Started & Installation

**CLI11** is a modern, header-only C++11+ command-line parser with zero external dependencies. It supports flags, typed options, subcommands, validators, environment variables, and INI/TOML config files out of the box.

| Property | Value |
|---|---|
| **Repository** | `github.com/CLIUtils/CLI11` |
| **Distribution** | Header-only (optional single-header `CLI11.hpp`) |
| **Minimum Standard** | C++11 |
| **CMake Target** | `CLI11::CLI11` |
| **Include** | `#include <CLI/CLI.hpp>` (or `#include "CLI11.hpp"`) |

---

## Install via OS Package Manager

::: code-group

```bash [macOS (Homebrew)]
brew install cli11
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install libcli11-dev
```

```bash [Fedora / RHEL]
sudo dnf install cli11-devel
```

```bash [Arch Linux]
sudo pacman -S cli11
```

```powershell [Windows (vcpkg / MSYS2)]
# vcpkg
vcpkg install cli11

# MSYS2 (MinGW64 / UCRT64)
pacman -S mingw-w64-ucrt-x86_64-cli11
```

:::

---

## Build System & Package Manager Integration

::: code-group

```cmake [CMake (find_package)]
cmake_minimum_required(VERSION 3.16)
project(my_cli LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)

find_package(CLI11 CONFIG REQUIRED)

add_executable(my_cli main.cpp)
target_link_libraries(my_cli PRIVATE CLI11::CLI11)
```

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  cli11
  GIT_REPOSITORY https://github.com/CLIUtils/CLI11.git
  GIT_TAG        v2.4.2
)
FetchContent_MakeAvailable(cli11)

add_executable(my_cli main.cpp)
target_link_libraries(my_cli PRIVATE CLI11::CLI11)
```

```json [vcpkg.json]
{
  "name": "my-cli",
  "version-string": "0.1.0",
  "dependencies": ["cli11"]
}
```

```ini [Conan 2 (conanfile.txt)]
[requires]
cli11/2.4.2

[generators]
CMakeDeps
CMakeToolchain
```

```bash [Single Header (Zero Setup)]
# Download the amalgamated single header into include/
curl -fsSL https://github.com/CLIUtils/CLI11/releases/download/v2.4.2/CLI11.hpp \
  -o include/CLI11.hpp
```

:::

---

## Compile Directly from the Terminal

Because CLI11 is header-only, you only need the include path — no `-l` link flag is required:

::: code-group

```bash [macOS (Homebrew)]
clang++ -std=c++20 -I"$(brew --prefix cli11)/include" main.cpp -o my_cli
```

```bash [Linux (System Package)]
g++ -std=c++20 main.cpp -o my_cli
```

```bash [Single Header]
g++ -std=c++20 -Iinclude main.cpp -o my_cli
```

:::

---

## Verify Your Setup

```cpp
#include <CLI/CLI.hpp> // or "CLI11.hpp" for single-header
#include <iostream>
#include <string>

int main(int argc, char** argv) {
    CLI::App app{"CLI11 install check"};
    std::string name = "world";
    app.add_option("-n,--name", name, "Who to greet");
    CLI11_PARSE(app, argc, argv);

    std::cout << "Hello, " << name << "!\n";
}
```

Run `./my_cli --help` or `./my_cli --name Kenura` to verify everything compiles and parses cleanly.

---

## In This Series

1. [Your first command-line app](./01-first-app)
2. [Positionals and errors](./02-positionals-and-errors)
3. [Validators](./03-validators)
4. [Subcommands](./04-subcommands)
5. [Config files and environment variables](./05-config-and-env)
6. [Common pitfalls](./06-pitfalls)
