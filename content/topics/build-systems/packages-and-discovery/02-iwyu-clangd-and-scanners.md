---
title: "Auto-Include & Dependency Scanners: IWYU, clangd, clang-scan-deps & Gazelle"
date: 2026-11-24
description: "How C++ automates #include management and build-graph discovery — covering clangd auto-include, Include-What-You-Use (IWYU), clang-scan-deps for C++20 modules, and Gazelle (gazelle_cc) for Bazel."
tags: [build-systems, cpp, clangd, iwyu, clang-scan-deps, gazelle, modules]
lang: cpp
topic: build-systems
---

# Auto-Include & Dependency Scanners: `IWYU`, `clangd`, `clang-scan-deps` & `Gazelle`

Package managers fetch and build third-party libraries, but they don't manage the `#include` lines inside your `.cpp` files or the target dependency lists inside your build files. Four specialized tools fill that gap at different stages of the C++ workflow:

- **`clangd`** — inserts `#include` directives automatically while you type.
- **`Include-What-You-Use (IWYU)`** — audits existing files to remove dead includes and add missing direct includes.
- **`clang-scan-deps`** — scans C++20 `import`/`export module` statements before compilation so build systems compile module interfaces in order.
- **`Gazelle` (`gazelle_cc`)** — scans `#include` statements and auto-generates `BUILD.bazel` targets and `deps`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>cmake -B build -G Ninja -DCMAKE_EXPORT_COMPILE_COMMANDS=ON</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>include-what-you-use -p build src/main.cpp   /   iwyu_tool.py -p build</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>clang-scan-deps -format=p1689 -- clang++ -std=c++20 -c src/main.cpp -o build/main.o</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>bazel run //:gazelle -- update</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Compilation database** *(1)* — generate `compile_commands.json`, the shared input that `clangd`, IWYU, and `clang-scan-deps` read to know exact compiler flags and `-I` include paths.
- **Include-What-You-Use** *(2)* — analyze a single file or an entire build directory and report headers to add or remove.
- **C++20 module dependency scan** *(3)* — emit a P1689 JSON dependency graph describing which module interfaces a translation unit imports or provides.
- **Gazelle** *(4)* — synchronize `BUILD.bazel` `cc_library`/`cc_binary` targets from C++ `#include` directives.

---

## Explanation

### 1. `clangd` auto-include (while you type)

With `compile_commands.json` present, **`clangd`** indexes your project and third-party headers in the background. When you type `spdlog::info(...)` or `std::format(...)`, `clangd` offers an autocomplete suggestion that **automatically inserts `#include <spdlog/spdlog.h>` or `#include <format>`** at the top of the file.

This is the closest day-to-day equivalent to an IDE auto-importing a class in PHP or TypeScript.

### 2. Include-What-You-Use (`IWYU`)

Over time, C++ files accumulate dead `#include`s (which slow down compilation) and rely on *transitive* `#include`s (which break unexpectedly when a dependency refactors its internal headers). **`include-what-you-use`** parses your `compile_commands.json` and computes the exact minimal set of headers each file directly uses.

### 3. `clang-scan-deps` (for C++20 modules)

With C++20 modules, a `.cpp` file that writes `import my_module;` cannot be compiled until `my_module.cppm` is compiled into a Binary Module Interface (BMI) first. Because `import` order matters, Ninja and CMake can't compile `.cpp` files in arbitrary parallel order.

**`clang-scan-deps`** solves this by scanning source files *before* compilation and emitting a P1689 JSON (or Make) dependency graph of which module imports which. CMake 3.28+ invokes `clang-scan-deps` (or `gcc-deps` / MSVC's scanner) automatically under the hood whenever you use `FILE_SET CXX_MODULES` with Ninja.

### 4. `Gazelle` (`gazelle_cc`) for Bazel

In a Bazel C++ codebase, manually listing every `deps = ["//foo:bar"]` in `BUILD.bazel` is tedious. **Gazelle** with the C/C++ extension (`gazelle_cc`) scans your `#include` statements and **auto-generates `cc_library`, `cc_binary`, and `cc_test` targets** in `BUILD.bazel`. Add `#include "engine/order_book.hpp"` to a `.cpp` file, run Gazelle, and Bazel's `deps` array updates itself.

---

## Examples

### 1. Running IWYU directly through CMake or `iwyu_tool.py`

```bash
# Run IWYU on every compiled translation unit via CMake
cmake -B build -G Ninja \
  -DCMAKE_CXX_INCLUDE_WHAT_YOU_USE="include-what-you-use"
cmake --build build

# Or run across the whole project using compile_commands.json and auto-fix
iwyu_tool.py -p build | fix_includes.py
```

### 2. Controlling IWYU with pragma comments in umbrella headers

```cpp
// include/engine/engine.hpp
#pragma once

#include "engine/order_book.hpp" // IWYU pragma: export
#include "engine/types.hpp"      // IWYU pragma: keep
```

`// IWYU pragma: export` tells IWYU that callers including `engine.hpp` intentionally receive symbols from `order_book.hpp` rather than needing to include internal headers directly.

### 3. Scanning C++20 module dependencies with `clang-scan-deps`

```bash
# Inspect P1689 module dependencies for a single source file
clang-scan-deps -format=p1689 -- \
  clang++ -std=c++20 -c src/main.cpp -o build/main.o
```

Sample P1689 JSON output:

```json
{
  "rules": [
    {
      "primary-output": "build/main.o",
      "requires": [
        { "logical-name": "my_module" }
      ]
    }
  ]
}
```

### 4. Auto-updating Bazel C++ targets with Gazelle

```bash
# Scan C++ #include statements and update BUILD.bazel deps
bazel run //:gazelle -- update
```

---

## Notes & gotchas

- **IWYU can be opinionated about private/detail headers:** Standard library and third-party headers sometimes split implementations into internal files (e.g. `<bits/stl_vector.h>`). Use IWYU mapping files (`.imp`) and `// IWYU pragma: export` / `keep` comments in your own headers so IWYU suggests public headers.
- **`clang-scan-deps` requires a matching compiler version:** Keep `clang-scan-deps` and `clang++` from the exact same LLVM release, especially when using C++20 modules.
- **Symlink `compile_commands.json` to the repo root:** `clangd` searches upward from the open file and checks `build/`, but symlinking `build/compile_commands.json` to the project root guarantees consistent indexing across editors and build directories.
- **Check `clangd` header insertion style:** If `clangd` inserts unwanted headers, tune `Completion.HeaderInsertion: Never` (or `IWYU`) in your project's `.clangd` config file.

---

## See also

- [C++ Package Managers: vcpkg, Conan, xmake & build2](/topics/build-systems/packages-and-discovery/01-vcpkg-conan-xmake-build2) — fetching and linking the third-party libraries these scanners inspect
- [Bazel: Gazelle, Caching & `bazel query`](/topics/build-systems/bazel/03-gazelle-and-caching) — configuring `//:gazelle` and checking `BUILD.bazel` drift in CI
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — how Ninja consumes dynamic dependencies (`dyndep`) emitted by `clang-scan-deps`
- [Build Systems & C++ Tooling](/topics/build-systems/) — hub comparing all C++ build systems and tooling

## Official reference

- [clangd Features & Auto-Include](https://clangd.llvm.org/features)
- [Include-What-You-Use (IWYU)](https://include-what-you-use.org/)
- [clang-scan-deps Documentation](https://clang.llvm.org/docs/ClangScanDeps.html)
- [Gazelle Documentation](https://github.com/bazelbuild/bazel-gazelle)
