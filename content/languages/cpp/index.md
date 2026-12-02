---
title: "C++: Toolchain Setup & Installation"
date: 2026-12-01
description: "How to install C++20/23 compilers (Clang, GCC, MSVC), CMake, Ninja, and package managers (vcpkg, Conan) on macOS, Linux, and Windows."
tags: [cpp, setup]
lang: cpp
topic: setup
---

# C++: Toolchain Setup & Installation

Everything you need to compile and run modern C++ (C++20 / C++23) across macOS, Linux, and Windows — compiler, build system (`CMake` + `Ninja`), and package manager (`vcpkg` or `Conan`).

---

## Install Compiler & Build Tools by OS

::: code-group

```bash [macOS (Homebrew)]
# Apple Clang + command-line tools
xcode-select --install

# Modern LLVM Clang, CMake, Ninja, pkg-config (optional: gcc)
brew install llvm cmake ninja pkg-config
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install build-essential clang cmake ninja-build pkg-config gdb lldb
```

```bash [Fedora / RHEL]
sudo dnf groupinstall "Development Tools"
sudo dnf install gcc-c++ clang cmake ninja-build pkgconf-pkg-config lldb
```

```bash [Arch Linux]
sudo pacman -S base-devel clang cmake ninja pkgconf gdb lldb
```

```powershell [Windows (winget / MSYS2)]
# Option A: Visual Studio Build Tools (MSVC) + CMake + Ninja
winget install Microsoft.VisualStudio.2022.BuildTools Kitware.CMake Ninja-build.Ninja

# Option B: MSYS2 (UCRT64 GCC/Clang environment)
winget install MSYS2.MSYS2
# Inside MSYS2 UCRT64 terminal:
pacman -S mingw-w64-ucrt-x86_64-toolchain mingw-w64-ucrt-x86_64-cmake mingw-w64-ucrt-x86_64-ninja
```

:::

---

## Install a C++ Package Manager

For third-party libraries (beyond OS packages), install **vcpkg** or **Conan 2**:

::: code-group

```bash [vcpkg (macOS / Linux)]
git clone https://github.com/microsoft/vcpkg.git ~/vcpkg
~/vcpkg/bootstrap-vcpkg.sh
export VCPKG_ROOT="$HOME/vcpkg"
export PATH="$VCPKG_ROOT:$PATH"
```

```powershell [vcpkg (Windows)]
git clone https://github.com/microsoft/vcpkg.git C:\vcpkg
C:\vcpkg\bootstrap-vcpkg.bat
setx VCPKG_ROOT "C:\vcpkg"
```

```bash [Conan 2 (All OSes)]
pip install --user conan
# Or with uv:
uv tool install conan
conan profile detect --force
```

:::

---

## Verify Your Setup

```bash
# Check compiler & build tools
c++ --version
cmake --version
ninja --version

# Quick C++20 compile check
c++ -std=c++20 -O2 -Wall -Wextra main.cpp -o app && ./app
```

---

## C++ Library Installation Guides

Each third-party library section has its own OS & build-system installation page:

| Library | Category | Startup & Install Guide |
|---|---|---|
| **CLI11** | Command-line parsing | [CLI11 Installation](./CLI11/) |
| **{fmt}** | Fast formatting | [{fmt} Installation](./fmt/) |
| **nlohmann/json** | JSON serialization | [nlohmann/json Installation](./json/) |
| **Quill** | Low-latency async logging | [Quill Installation](./quill/) |
| **spdlog** | General-purpose logging | [spdlog Installation](./spdlog/) |
| **zstd** | Compression | [zstd Installation](./zstd/) |
| **Graphics & WASM** | Emscripten, Vulkan, ImGui, WebGPU | [Graphics & WASM Setup](./graphics-wasm/) |
| **Embedded (ESP-IDF)** | ESP32-S3, I2S audio, DMA, real-time DSP | [Embedded (ESP-IDF) Setup](./embedded/) |
| **Modern C++ (20/23)** | Language & stdlib evolution | [Modern C++ Overview](./modern-cpp/) |
