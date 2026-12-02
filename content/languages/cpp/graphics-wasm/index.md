---
title: "Graphics & WASM: Getting Started & Installation"
date: 2026-12-01
description: "How to install Emscripten (emsdk), Vulkan SDK, GLFW, and Dear ImGui on macOS, Linux, and Windows for native and WebAssembly C++ graphics."
tags: [cpp, wasm, vulkan, imgui, webgpu]
lang: cpp
topic: graphics-wasm
---

# Graphics & WASM: Getting Started & Installation

Setting up a C++ graphics & WebAssembly toolchain covers two targets:
1. **WebAssembly + WebGPU** via **Emscripten (`emsdk`)**
2. **Native GPU + UI** via **Vulkan SDK**, **GLFW**, and **Dear ImGui**

---

## 1. Install Emscripten (`emsdk`) for WebAssembly

::: code-group

```bash [macOS / Linux]
git clone https://github.com/emscripten-core/emsdk.git ~/emsdk
cd ~/emsdk
./emsdk install latest
./emsdk activate latest
source ./emsdk_env.sh
```

```bash [macOS (Homebrew)]
brew install emscripten
```

```powershell [Windows (PowerShell)]
git clone https://github.com/emscripten-core/emsdk.git C:\emsdk
cd C:\emsdk
.\emsdk.bat install latest
.\emsdk.bat activate latest
.\emsdk_env.bat
```

:::

Verify with `em++ --version`.

---

## 2. Install Vulkan SDK & GLFW (Native)

::: code-group

```bash [macOS (Homebrew)]
# MoltenVK (Vulkan over Metal) + GLFW
brew install molten-vk vulkan-headers vulkan-loader vulkan-tools glfw
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install libvulkan-dev vulkan-tools vulkan-validationlayers-dev libglfw3-dev
```

```bash [Fedora / RHEL]
sudo dnf install vulkan-loader-devel vulkan-headers vulkan-tools vulkan-validation-layers glfw-devel
```

```bash [Arch Linux]
sudo pacman -S vulkan-devel vulkan-tools glfw
```

```powershell [Windows (winget / vcpkg)]
# Official LunarG Vulkan SDK
winget install KhronosGroup.VulkanSDK

# GLFW + ImGui via vcpkg
vcpkg install glfw3 imgui[glfw-binding,vulkan-binding]
```

:::

---

## 3. Add Dear ImGui in CMake

Dear ImGui is designed to be compiled directly into your app via **CMake `FetchContent`** or **vcpkg**:

::: code-group

```cmake [CMake (FetchContent)]
include(FetchContent)

FetchContent_Declare(
  imgui
  GIT_REPOSITORY https://github.com/ocornut/imgui.git
  GIT_TAG        v1.91.5
)
FetchContent_MakeAvailable(imgui)

add_library(imgui STATIC
  ${imgui_SOURCE_DIR}/imgui.cpp
  ${imgui_SOURCE_DIR}/imgui_draw.cpp
  ${imgui_SOURCE_DIR}/imgui_tables.cpp
  ${imgui_SOURCE_DIR}/imgui_widgets.cpp
  ${imgui_SOURCE_DIR}/backends/imgui_impl_glfw.cpp
  ${imgui_SOURCE_DIR}/backends/imgui_impl_vulkan.cpp
)
target_include_directories(imgui PUBLIC
  ${imgui_SOURCE_DIR}
  ${imgui_SOURCE_DIR}/backends
)
```

```json [vcpkg.json]
{
  "name": "gfx-app",
  "version-string": "0.1.0",
  "dependencies": [
    "glfw3",
    {
      "name": "imgui",
      "features": ["glfw-binding", "vulkan-binding"]
    }
  ]
}
```

:::

---

## In This Series

1. [WebAssembly, C++ & WebGPU](./01-webassembly-cpp-webgpu)
2. [Dear ImGui on WASM & Vulkan](./02-imgui-wasm-vulkan)
