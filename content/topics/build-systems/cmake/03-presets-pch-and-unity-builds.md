---
title: "CMake Presets, PCH, Unity Builds & compile_commands.json"
date: 2026-11-24
description: "Speed up C++ builds and standardize workflows with CMakePresets.json, CMAKE_EXPORT_COMPILE_COMMANDS, target_precompile_headers, and CMAKE_UNITY_BUILD."
tags: [build-systems, cmake, cpp, ninja]
lang: cpp
topic: build-systems
---

# CMake Presets, PCH, Unity Builds & `compile_commands.json`

Once your targets and dependencies are clean, the next bottleneck is developer ergonomics and compile times. Modern CMake includes built-in support for **reproducible presets**, **editor/tooling compilation databases**, **precompiled headers (PCH)**, and **unity builds**—all without third-party scripts.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>cmake --preset &lt;configure-preset&gt; &amp;&amp; cmake --build --preset &lt;build-preset&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>set(CMAKE_EXPORT_COMPILE_COMMANDS ON)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>target_precompile_headers(&lt;target&gt; &lt;PRIVATE|PUBLIC|INTERFACE&gt; &lt;header&gt;...)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>cmake -B build -G Ninja -DCMAKE_UNITY_BUILD=ON</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

1. Configures and builds using named configurations from `CMakePresets.json`.
2. Emits `build/compile_commands.json` so `clangd`, `clang-tidy`, and `IWYU` know exact compiler flags.
3. Precompiles frequently included headers once per target instead of re-parsing them in every `.cpp` file.
4. Batches multiple `.cpp` files into combined translation units to slash clean build times.

---

## Explanation

### 1. `CMakePresets.json`

Instead of documenting long `cmake -B ... -G Ninja -DCMAKE_TOOLCHAIN_FILE=...` incantations in a `README.md`, `CMakePresets.json` checks your standard configure, build, and test presets into version control. IDEs (VS Code, CLion, Visual Studio) and CI pipelines read the exact same file. Personal machine overrides go in a git-ignored `CMakeUserPresets.json`.

### 2. `compile_commands.json` (`CMAKE_EXPORT_COMPILE_COMMANDS`)

Setting `CMAKE_EXPORT_COMPILE_COMMANDS` to `ON` tells CMake (with `Ninja` or `Unix Makefiles`) to emit `build/compile_commands.json`—a JSON array of the exact compiler command for every translation unit.

Tools that consume it:
- **`clangd`** (VS Code / Neovim / Zed) for accurate autocomplete, diagnostics, and auto-includes
- **`clang-tidy`** for static analysis
- **`include-what-you-use` (IWYU)** for pruning unnecessary `#include` directives

### 3. Precompiled headers (`target_precompile_headers`)

If 50 `.cpp` files all include `<vector>`, `<string>`, `<unordered_map>`, and `<fmt/core.h>`, the compiler parses those headers 50 times. `target_precompile_headers()` compiles them once into a binary PCH artifact and force-includes it into every source file of that target.

Use `PRIVATE` unless you intentionally want downstream targets to inherit the PCH, or `REUSE_FROM <other_target>` to share one compiled PCH across multiple targets with identical compiler flags.

### 4. Unity / jumbo builds (`CMAKE_UNITY_BUILD`)

Unity builds generate wrapper `.cpp` files that `#include` batches of your source files together. The compiler parses shared headers once per batch and can optimize across translation units, often cutting clean build times by **2–4×**.

---

## Examples

### `CMakePresets.json` with shared base preset

```json
{
  "version": 6,
  "configurePresets": [
    {
      "name": "base",
      "hidden": true,
      "generator": "Ninja",
      "binaryDir": "${sourceDir}/build/${presetName}",
      "cacheVariables": {
        "CMAKE_EXPORT_COMPILE_COMMANDS": "ON"
      }
    },
    {
      "name": "debug",
      "inherits": "base",
      "cacheVariables": {
        "CMAKE_BUILD_TYPE": "Debug"
      }
    },
    {
      "name": "release",
      "inherits": "base",
      "cacheVariables": {
        "CMAKE_BUILD_TYPE": "Release",
        "CMAKE_UNITY_BUILD": "ON"
      }
    }
  ],
  "buildPresets": [
    { "name": "debug", "configurePreset": "debug" },
    { "name": "release", "configurePreset": "release" }
  ],
  "testPresets": [
    {
      "name": "debug",
      "configurePreset": "debug",
      "output": { "outputOnFailure": true }
    }
  ]
}
```

Run it from the command line:

```bash
cmake --preset debug
cmake --build --preset debug
ctest --preset debug
ln -sf build/debug/compile_commands.json compile_commands.json
```

### Precompiled headers per target (and reusing them)

```cmake
target_precompile_headers(mathlib
  PRIVATE
    <vector>
    <string>
    <unordered_map>
    <fmt/core.h>
)

# Reuse mathlib's PCH in another target with matching compiler flags
target_precompile_headers(mathlib_tests REUSE_FROM mathlib)
```

### Enabling unity builds per target

```cmake
set_target_properties(mathlib PROPERTIES
  UNITY_BUILD ON
  UNITY_BUILD_BATCH_SIZE 8
)

# Exclude a file that defines conflicting macros or anonymous-namespace symbols
set_source_files_properties(src/legacy_parser.cpp PROPERTIES
  SKIP_UNITY_BUILD_INCLUSION ON
)
```

---

## Notes & gotchas

- **`CMAKE_EXPORT_COMPILE_COMMANDS` does not work with Visual Studio or Xcode generators:** It works with `Ninja` and `Unix Makefiles`. On Windows, use `Ninja` (from a Developer Command Prompt or Clang/LLVM) if you need `compile_commands.json`.
- **Unity builds can expose ODR/namespace bugs:** Merging `.cpp` files into one translation unit can trigger collisions between duplicate `static` helpers, anonymous namespaces, macros, or `using namespace` declarations. Keep a non-unity CI build or mark problem files with `SKIP_UNITY_BUILD_INCLUSION ON`.
- **Don't overstuff your PCH:** Only put stable, heavy headers (STL, third-party libraries) in `target_precompile_headers`. Adding frequently edited project headers forces a full target rebuild whenever that header changes.
- **Commit `CMakePresets.json`, ignore `CMakeUserPresets.json`:** Add `CMakeUserPresets.json` to `.gitignore` so local paths (such as personal toolchain or `ccache` settings) never leak into Git.

---

## See also

- [Modern CMake: Targets & CMakeLists.txt](/topics/build-systems/cmake/01-targets-and-cmakelists) — structuring targets and visibility keywords
- [CMake Dependencies: FetchContent, find_package, vcpkg & Conan](/topics/build-systems/cmake/02-dependencies-and-fetchcontent) — wiring third-party libraries into presets
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — understanding `build.ninja`, parallel execution, and `ninja -t compdb`
- [Build Systems & C++ Tooling](/topics/build-systems/) — overview of build systems and tooling

## Official reference

- [CMake `CMakePresets.json` specification](https://cmake.org/cmake/help/latest/manual/cmake-presets.7.html)
- [CMake `CMAKE_EXPORT_COMPILE_COMMANDS`](https://cmake.org/cmake/help/latest/variable/CMAKE_EXPORT_COMPILE_COMMANDS.html)
- [CMake `target_precompile_headers`](https://cmake.org/cmake/help/latest/command/target_precompile_headers.html)
- [CMake `CMAKE_UNITY_BUILD`](https://cmake.org/cmake/help/latest/variable/CMAKE_UNITY_BUILD.html)
