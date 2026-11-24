---
title: "How Ninja Works: Fast Low-Level Builds & C++20 Modules"
date: 2026-11-24
description: "Why Ninja exists as a generated low-level build executor — covering cmake -B build -G Ninja, build.ninja anatomy, ninja -j/-v/-t tools, and C++20 module scanning with clang-scan-deps."
tags: [build-systems, ninja, cmake, cpp]
lang: cpp
topic: build-systems
---

# How Ninja Works: Fast Low-Level Builds & C++20 Modules

**Ninja** is deliberately *not* meant to be hand-written. Think of it as the **assembly language of build systems**: a higher-level meta-build tool like **CMake**, **Meson**, or **GN** resolves your targets, flags, and platform conditionals, then emits a flat, pre-evaluated `build.ninja` graph that Ninja executes at maximum speed.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>ninja -C build [-j &lt;N&gt;] [-v] [&lt;target&gt;...]</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>ninja -C build -t compdb [&lt;rule&gt;...] &gt; compile_commands.json</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>ninja -C build -t graph [&lt;target&gt;] | dot -Tsvg &gt; graph.svg</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

1. Generates `build/build.ninja` using CMake's Ninja generator.
2. Runs Ninja in `build/` with optional concurrency limit (`-j <N>`), verbose command printing (`-v`), and specific targets.
3. Exports a Clang compilation database (`compile_commands.json`) directly from the Ninja build graph.
4. Outputs the dependency DAG in Graphviz DOT format for visual inspection.

---

## Explanation

### Why Ninja exists

Traditional `Make` was designed for humans to write: it evaluates wildcards, string functions, conditionals, and recursive sub-`make` invocations every time you run a build. In large C++ repositories (Ninja was originally created for Chromium), Make can spend seconds just figuring out that *nothing* needs to be rebuilt.

Ninja strips all of that out:
- **Zero branching or globbing at build time:** All logic is resolved ahead of time by CMake or Meson.
- **Flat dependency graph:** One `build.ninja` file knows every input, output, and header dependency (`.d` / `.ninja_deps` binary log), enabling sub-50ms no-op incremental checks.
- **Automatic parallelism:** Unlike `make` (which defaults to `-j 1`), Ninja automatically defaults to saturating all CPU cores (`nproc + 2`).
- **Compact status output:** Prints a single updating progress line `[42/128] Building CXX object ...` unless a command fails or `-v` is passed.

### `build.ninja` anatomy

A `build.ninja` file has only three core concepts:
1. **Variables** (`cxx = clang++`, `cxxflags = -O2 -std=c++20`)
2. **`rule` blocks** — reusable command templates with `$in` (inputs), `$out` (outputs), and `depfile` (header dependency tracking)
3. **`build` edges** — concrete output-to-input mappings that instantiate a `rule`

### How Ninja + `clang-scan-deps` powers C++20 modules

With traditional `#include` headers, a build system can compile every `.cpp` file in any order because header dependencies don't produce intermediate build artifacts. **C++20 named modules** break that assumption: if `main.cpp` does `import math;`, the compiler *cannot* compile `main.cpp` until `math.cppm` has been compiled into a Binary Module Interface (BMI, e.g. `.pcm` / `.ifc`).

CMake and Ninja solve this using **dynamic dependencies (`dyndep`)**:
1. **Scan phase:** Before compiling, Ninja runs a fast dependency scanner (`clang-scan-deps`, `gcc-deps`, or MSVC `/scanDependencies`) on each `.cpp`/`.cppm` file to find `export module` and `import` statements without doing full codegen.
2. **Collate phase:** CMake's `cmake -E cmake_ninja_dyndep` collates the JSON scan results into a `.dd` dyndep file mapping each `import` to the exact `.pcm` BMI file it needs.
3. **Dynamic scheduling:** Ninja reads the `.dd` file mid-build (`dyndep = ...`) and automatically orders compilation so every module's BMI is built before any consumer imports it—preserving full parallelism across independent modules.

---

## Examples

### Minimal `build.ninja` file

You rarely write this by hand, but reading it makes debugging CMake builds effortless:

```ninja
cxx = clang++
cxxflags = -std=c++20 -O2 -Wall

rule compile
  command = $cxx $cxxflags -MMD -MF $out.d -c $in -o $out
  depfile = $out.d
  deps = gcc
  description = CXX $out

rule link
  command = $cxx $in -o $out
  description = LINK $out

build calc.o: compile src/calc.cpp
build main.o: compile app/main.cpp
build calc_cli: link calc.o main.o

default calc_cli
```

### Everyday Ninja commands and inspection tools

```bash
# Build with verbose compiler commands (great for debugging flags/includes)
ninja -C build -v

# Limit parallelism on memory-constrained machines (e.g., heavy template/LTO builds)
ninja -C build -j 4

# Explain why Ninja is rebuilding a target
ninja -C build -d explain

# Inspect build graph as Graphviz DOT
ninja -C build -t graph calc_cli | dot -Tsvg > graph.svg

# Export compile_commands.json for all compile rules
ninja -C build -t compdb > compile_commands.json

# List all available subtools (clean, targets, deps, inputs, commands, browse)
ninja -t list
```

### Enabling C++20 modules with CMake + Ninja

CMake 3.28+ supports C++20 modules out of the box with the Ninja generator via `FILE_SET CXX_MODULES`:

```cmake
cmake_minimum_required(VERSION 3.28)
project(mod_demo LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(mathmod STATIC)
target_sources(mathmod
  PUBLIC
    FILE_SET CXX_MODULES FILES
      src/math.cppm
)

add_executable(app app/main.cpp)
target_link_libraries(app PRIVATE mathmod)
```

Configure and build with Ninja (Clang 17+ or GCC 14+):

```bash
cmake -B build -G Ninja -DCMAKE_CXX_COMPILER=clang++
cmake --build build --verbose
```

In the verbose log, you will see Ninja invoke `clang-scan-deps` to produce `.ddi` files, run `cmake_ninja_dyndep` to generate `CXX.dd`, compile `math.cppm` into a `.pcm` BMI, and then compile `main.cpp` referencing that BMI.

---

## Notes & gotchas

- **Don't hand-maintain `build.ninja`:** If you need a hand-written task runner, use [Make or Taskfile](/topics/build-systems/make-and-task/01-makefiles). Use Ninja as the backend for CMake, Meson, or GN.
- **Limit `-j` during heavy linking:** Defaulting to all CPU cores is great for compiling `.cpp` files, but running 16 parallel LTO links can exhaust RAM. Use `JOB_POOLS` in CMake (`CMAKE_JOB_POOL_LINK`) or pass `-j` to cap link concurrency.
- **C++20 module scanning requires Ninja 1.11+:** Older Ninja versions lack the `dyndep` support required by CMake's C++20 module scanning pipeline; `Unix Makefiles` does not support CMake C++20 modules.
- **Hidden build logs:** Ninja stores its build history and header dependency cache in `.ninja_log` and `.ninja_deps` inside the build directory—never commit them to Git.

---

## See also

- [Modern CMake: Targets & CMakeLists.txt](/topics/build-systems/cmake/01-targets-and-cmakelists) — generating `build.ninja` from modern target-based CMake
- [CMake Presets, PCH, Unity Builds & compile_commands.json](/topics/build-systems/cmake/03-presets-pch-and-unity-builds) — configuring Ninja as your default preset generator
- [Makefiles & Taskfiles](/topics/build-systems/make-and-task/01-makefiles) — when you want a human-written task runner instead of a generated build graph
- [Bazel: Bzlmod & BUILD Files](/topics/build-systems/bazel/01-bzlmod-and-build-files) — hermetic, remotely cached builds for monorepos
- [Build Systems & C++ Tooling](/topics/build-systems/) — overview of build systems and tooling

## Official reference

- [Ninja build system manual](https://ninja-build.org/manual.html)
- [CMake Ninja generator documentation](https://cmake.org/cmake/help/latest/generator/Ninja.html)
- [CMake `cxxmodules` guide](https://cmake.org/cmake/help/latest/manual/cmake-cxxmodules.7.html)
- [Clang `clang-scan-deps` documentation](https://clang.llvm.org/docs/StandardCPlusPlusModules.html)
