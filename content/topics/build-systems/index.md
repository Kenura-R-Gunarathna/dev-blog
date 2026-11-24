---
title: "Build Systems & C++ Tooling"
date: 2026-11-24
description: "A practical guide to modern build systems and task runners — comparing Make, Taskfile, CMake + Ninja, Bazel, xmake, and build2, with a quick decision table."
tags: [build-systems, cpp, cmake, ninja, bazel, make, taskfile, xmake, build2]
lang: multi
topic: build-systems
---

# Build Systems & C++ Tooling

Every project eventually outgrows typing `g++ main.cpp` or running five terminal commands from a `README.md`. You need something that tracks what changed, builds dependencies in the right order, wires up third-party libraries, and gives everyone on the team the same one-line commands.

The catch is that "build system" gets used for three different jobs:

1. **Task runners** (`Make`, `Taskfile`) — orchestrating project commands like `test`, `lint`, `docker-up`, or wrapping another build tool.
2. **Compiled-language build systems** (`CMake + Ninja`, `xmake`, `build2`) — managing compiler flags, headers, libraries, precompiled headers, and incremental C/C++ builds.
3. **Polyglot monorepo build systems** (`Bazel`) — modeling C++, Go, TypeScript, Protobuf, and WebAssembly in one hermetic dependency graph with remote caching.

---

## Quick syntax & CLI overview

<div class="syntax-box">
  <div class="syntax-row">
    <code>cmake -B build -G Ninja &amp;&amp; cmake --build build</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bazel build //...   /   bazel test //...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>xmake   /   b2</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>make help   /   task --list</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **CMake + Ninja** *(1)* — configure an out-of-source build directory with Ninja as the generator, then compile incrementally.
- **Bazel** *(2)* — build or test every target in a multi-language monorepo using content-addressed caching.
- **xmake / build2** *(3)* — all-in-one C/C++ build systems with built-in package management (`xmake` via `xmake.lua`, `build2` via `b`).
- **Make / Taskfile** *(4)* — list and run project-level workflow tasks (`Makefile` or `Taskfile.yml`).

---

## Comparing the six tools

| Tool | Primary job | Config file | Package manager | Best strength | Main trade-off |
|---|---|---|---|---|---|
| **Make** | Task runner / simple C/C++ | `Makefile` | None | Pre-installed on almost every Unix machine | Tab-sensitive syntax, weak Windows story, manual header tracking |
| **Taskfile** (`go-task`) | Modern task runner | `Taskfile.yml` | None | Clean YAML, cross-platform, built-in `status:` idempotency | Separate binary to install; not a C++ compiler driver |
| **CMake + Ninja** | C/C++ build system | `CMakeLists.txt` | Pairs with `vcpkg`, `Conan`, or `FetchContent` | Industry standard; supported by every IDE, library, and CI | Verbose legacy baggage if you don't stick to modern target-based style |
| **Bazel** | Multi-language monorepo build | `MODULE.bazel`, `BUILD.bazel` | Bzlmod (Bazel Central Registry) | Hermetic builds, platform transitions (e.g. WASM), remote caching | Steep learning curve; `BUILD.bazel` files need maintenance |
| **xmake** | Modern C/C++ build + packages | `xmake.lua` | Built-in (`xrepo`) | Fast, clean Lua config, batteries-included C++ DX | Smaller ecosystem than CMake; some teams hesitate on Lua |
| **build2** | Integrated C++ toolchain & build | `manifest`, `buildfile` | Built-in (`bpkg`) | First-class C++20 modules & strict reproducible builds | Niche adoption; fewer third-party packages packaged natively |

---

## Which one should I use?

Use this table as your tie-breaker:

| If your project is… | Reach for… | Why |
|---|---|---|
| **A C++ app or library** you want anyone to build | **CMake + Ninja** (+ `vcpkg` or `Conan`) | Every IDE (`clangd`, CLion, VS Code), CI runner, and C++ library expects CMake. Ninja makes incremental rebuilds fast. |
| **A solo or greenfield C++ project** where CMake feels heavy | **xmake** | Clean `xmake.lua`, built-in package fetching, and automatic `compile_commands.json` generation without boilerplate. |
| **Testing C++20 modules** or strict reproducible C++ packaging | **build2** | Designed from scratch around C++ modules, dependency scanning, and unified build + package management. |
| **A multi-language monorepo** (e.g. Go + C++ + TypeScript + WASM) | **Bazel** | One dependency graph across all languages, cross-compilation via platform transitions, and shared remote caching. |
| **A repo needing a simple Unix command menu** with zero installs | **Make** | `make help`, `make test`, `make docker-up` works out of the box on Linux and macOS. |
| **A team project needing cross-platform, idempotent workflows** | **Taskfile** | Readable YAML, native Windows support, parallel `deps:`, and `status:` checks that skip work already done. |

---

## Sections in this guide

### 1. CMake (`cmake/`)
- [Targets & `CMakeLists.txt`](/topics/build-systems/cmake/01-targets-and-cmakelists) — modern targets, `PUBLIC`/`PRIVATE`/`INTERFACE`, and `GLOB_RECURSE` vs. explicit lists
- [Dependencies & `FetchContent`](/topics/build-systems/cmake/02-dependencies-and-fetchcontent) — `FetchContent`, `find_package()`, `vcpkg`, and `Conan`
- [Presets, PCH & Unity Builds](/topics/build-systems/cmake/03-presets-pch-and-unity-builds) — `CMakePresets.json`, `compile_commands.json`, precompiled headers, and unity builds

### 2. Ninja (`ninja/`)
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — `build.ninja`, parallelism, `-t compdb`/`-t graph`, and `clang-scan-deps` for C++20 modules

### 3. Bazel (`bazel/`)
- [Bzlmod & `BUILD.bazel`](/topics/build-systems/bazel/01-bzlmod-and-build-files) — `MODULE.bazel`, targets, visibility, and hermetic builds
- [Multi-Language & WASM](/topics/build-systems/bazel/02-multilanguage-and-wasm) — Go, C++, TypeScript, Protobuf/FlatBuffers, Emscripten transitions, and `archive_override`
- [Gazelle & Caching](/topics/build-systems/bazel/03-gazelle-and-caching) — auto-generating `BUILD.bazel` files, local/remote caching, and `bazel query`

### 4. Make & Taskfile (`make-and-task/`)
- [Makefiles](/topics/build-systems/make-and-task/01-makefiles) — `.PHONY`, tabs, automatic variables, and self-documenting `make help`
- [Taskfiles (`Taskfile.yml`)](/topics/build-systems/make-and-task/02-taskfiles) — YAML task graphs, `deps:`, `status:`, `sources:`/`generates:`, and parallel output

### 5. xmake (`xmake/`)
- [xmake basics](/topics/build-systems/xmake/01-xmake-basics) — `xmake.lua`, `add_requires`, auto-discovered sources, and `compile_commands.json`

### 6. build2 (`build2/`)
- [build2 basics](/topics/build-systems/build2/01-build2-basics) — `b`, `bpkg`, `bdep`, `manifest`, and first-class C++20 modules

### 7. Packages & Auto-Discovery (`packages-and-discovery/`)
- [`vcpkg`, `Conan`, `xmake` & `build2`](/topics/build-systems/packages-and-discovery/01-vcpkg-conan-xmake-build2) — C++ package managers and all-in-one build tools
- [`IWYU`, `clangd` & Dependency Scanners](/topics/build-systems/packages-and-discovery/02-iwyu-clangd-and-scanners) — auto-includes, header cleanup, `clang-scan-deps`, and `Gazelle`

---

## Notes & gotchas

- **CMake is a build-system generator, not a builder:** CMake reads `CMakeLists.txt` and writes build files for **Ninja** (recommended) or Make/MSVC. Always pass `-G Ninja` for faster parallel builds and cleaner output.
- **Don't confuse task runners with build systems:** `Taskfile` and `Make` (when used as a task runner) are great for orchestrating `docker compose`, linters, and build invocations, but let `CMake + Ninja` or `Bazel` track C++ header dependencies.
- **Pair CMake with `compile_commands.json`:** Regardless of which C++ build tool you pick, exporting `compile_commands.json` is what makes `clangd` go-to-definition, diagnostics, and auto-includes work accurately.

---

## See also

- [CMake: Targets & `CMakeLists.txt`](/topics/build-systems/cmake/01-targets-and-cmakelists) — target-based C++ builds from scratch
- [C++20 Modules](/languages/cpp/modern-cpp/28-modules) — how C++20 modules change header inclusion and build scanning
- [Choosing a logging library across languages](/topics/logging/choosing-a-logger) — another multi-language tooling cheat sheet

## Official reference

- [CMake Documentation](https://cmake.org/documentation/)
- [Ninja Build System](https://ninja-build.org/)
- [Bazel Documentation](https://bazel.build/)
- [Task (Taskfile.dev)](https://taskfile.dev/)
- [xmake Documentation](https://xmake.io/)
- [build2 Toolchain](https://build2.org/)
