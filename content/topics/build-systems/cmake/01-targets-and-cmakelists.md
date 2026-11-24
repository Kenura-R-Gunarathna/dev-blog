---
title: "Modern CMake: Targets & CMakeLists.txt"
date: 2026-11-24
description: "How to structure modern target-based CMakeLists.txt files — covering add_library, add_executable, PUBLIC/PRIVATE/INTERFACE visibility, and file(GLOB_RECURSE ... CONFIGURE_DEPENDS) vs explicit source lists."
tags: [build-systems, cmake, cpp]
lang: cpp
topic: build-systems
---

# Modern CMake: Targets & `CMakeLists.txt`

Old CMake tutorials teach you to dump global `include_directories()` and `add_definitions()` at the top of a file. That style breaks the moment your project grows beyond a single binary.

**Modern CMake** is **target-based**: you model libraries and executables as targets, and attach headers, compiler flags, and dependencies directly to each target with `PUBLIC`, `PRIVATE`, or `INTERFACE`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>add_library(&lt;name&gt; [STATIC | SHARED | OBJECT | INTERFACE] [&lt;source&gt;...])</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>add_executable(&lt;name&gt; [&lt;source&gt;...])</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>target_include_directories(&lt;target&gt; &lt;INTERFACE|PUBLIC|PRIVATE&gt; &lt;dir&gt;...)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>target_link_libraries(&lt;target&gt; &lt;PRIVATE|PUBLIC|INTERFACE&gt; &lt;item&gt;...)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>file(GLOB_RECURSE &lt;var&gt; CONFIGURE_DEPENDS "&lt;glob&gt;")</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Declares a library target (`STATIC` archive, `SHARED` dynamic library, `OBJECT` collection, or `INTERFACE` header-only library).
2. Declares an executable target built from the given source files.
3. Attaches header search paths directly to `<target>` instead of leaking them globally.
4. Links libraries (and propagates their `PUBLIC`/`INTERFACE` usage requirements) into `<target>`.
5. Discovers matching files on disk and instructs the generator (e.g., Ninja) to re-run CMake if files are added or removed.

---

## Explanation

### `PUBLIC`, `PRIVATE`, and `INTERFACE` visibility

Visibility keywords are the core of modern CMake. They answer one question: **"Who needs this?"**

| Keyword | Used when building *this* target? | Propagated to targets that link against it? | Typical use case |
|---|---|---|---|
| **`PRIVATE`** | Yes | No | Internal `.cpp` dependencies (e.g., `spdlog` used only inside `calc.cpp`, never mentioned in `calc.hpp`) |
| **`PUBLIC`** | Yes | Yes | Types or headers exposed in your public `.hpp` API (e.g., `fmt` or `include/` headers) |
| **`INTERFACE`** | No | Yes | Header-only libraries (`add_library(my_hdrs INTERFACE)`) or usage-requirement-only targets |

If `calc.hpp` includes `<fmt/core.h>`, then `mathlib` must link `fmt::fmt` as `PUBLIC` so any consumer automatically gets `fmt`'s include paths and compile definitions. If only `calc.cpp` includes `<spdlog/spdlog.h>`, link `spdlog::spdlog` as `PRIVATE`.

### Explicit file lists vs. `file(GLOB_RECURSE ... CONFIGURE_DEPENDS)`

CMake's official recommendation is to **list source files explicitly** in `CMakeLists.txt`. When you edit `CMakeLists.txt` to add a new `.cpp` file, Ninja or Make sees that `CMakeLists.txt` changed and automatically re-runs CMake. With a plain `file(GLOB ...)`, adding `src/vector.cpp` on disk does not trigger a reconfigure, so the new file is silently ignored.

If you prefer automatic discovery, always pass **`CONFIGURE_DEPENDS`**: it tells the build generator to verify the glob before each build and re-run CMake if any matching file was added or deleted. It adds a tiny `stat` overhead per build, which is negligible for small-to-medium repositories.

---

## Examples

### Clean project layout and `CMakeLists.txt`

A standard layout separates public headers (`include/`), private implementation (`src/`), and entry points (`app/`):

```text
my-project/
├── CMakeLists.txt
├── include/
│   └── mathlib/
│       └── calc.hpp
├── src/
│   ├── calc.cpp
│   └── matrix.cpp
└── app/
    └── main.cpp
```

```cmake
cmake_minimum_required(VERSION 3.25)
project(my_project VERSION 0.1.0 LANGUAGES CXX)

# Enforce C++20 without compiler-specific extensions (e.g., -std=c++20, not gnu++20)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# 1. Define a static library target with explicit sources
add_library(mathlib STATIC
  src/calc.cpp
  src/matrix.cpp
)

# Attach include paths to the target, not globally
target_include_directories(mathlib
  PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_compile_features(mathlib PUBLIC cxx_std_20)

# 2. Define an executable target
add_executable(calc_cli
  app/main.cpp
)

# Link mathlib into calc_cli (inherits mathlib's PUBLIC include dirs and C++20 requirement)
target_link_libraries(calc_cli
  PRIVATE
    mathlib
)
```

### Header-only `INTERFACE` library

```cmake
add_library(math_constants INTERFACE)
target_include_directories(math_constants
  INTERFACE
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)
```

### Globbing safely with `CONFIGURE_DEPENDS`

```cmake
file(GLOB_RECURSE MATHLIB_SOURCES CONFIGURE_DEPENDS
  "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp"
)
add_library(mathlib STATIC ${MATHLIB_SOURCES})
```

### Configure, build, and test out-of-source

```bash
cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
ctest --test-dir build --output-on-failure
```

---

## Notes & gotchas

- **Out-of-source builds only:** Never run `cmake .` in the repository root. Always pass `-B build` so generated files stay isolated and `rm -rf build` gives you a clean slate.
- **Avoid global commands:** Do not mix `target_include_directories()` or `target_compile_options()` with legacy `include_directories()`, `add_definitions()`, or `link_libraries()`. Global calls leak flags into unrelated targets and hide missing dependencies.
- **Name alias targets cleanly:** For libraries consumed by subprojects, define an alias like `add_library(my_project::mathlib ALIAS mathlib)` so internal and external consumers use the same namespaced target name.
- **`CONFIGURE_DEPENDS` caveat:** CMake docs note that `CONFIGURE_DEPENDS` is supported reliably by Ninja, Makefiles, Visual Studio, and Xcode, though very large trees with thousands of files can see noticeable pre-build stat latency.

---

## See also

- [CMake Dependencies: FetchContent, find_package, vcpkg & Conan](/topics/build-systems/cmake/02-dependencies-and-fetchcontent) — pulling and linking third-party C++ libraries
- [CMake Presets, PCH, Unity Builds & compile_commands.json](/topics/build-systems/cmake/03-presets-pch-and-unity-builds) — reproducible presets and faster C++ compiles
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — why Ninja is the default high-speed generator behind CMake
- [Build Systems & C++ Tooling](/topics/build-systems/) — overview of build systems and tooling

## Official reference

- [CMake `add_library` documentation](https://cmake.org/cmake/help/latest/command/add_library.html)
- [CMake `target_link_libraries` documentation](https://cmake.org/cmake/help/latest/command/target_link_libraries.html)
- [CMake `target_include_directories` documentation](https://cmake.org/cmake/help/latest/command/target_include_directories.html)
- [CMake `file(GLOB_RECURSE)` documentation](https://cmake.org/cmake/help/latest/command/file.html#glob-recurse)
