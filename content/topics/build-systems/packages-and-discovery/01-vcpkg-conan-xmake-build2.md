---
title: "C++ Package Managers: vcpkg, Conan, xmake & build2"
date: 2026-11-24
description: "Why C++ has no runtime autoloader like PHP Composer or npm, and how vcpkg (vcpkg.json), Conan, xmake, and build2 fetch, build, and link C++ dependencies."
tags: [build-systems, cpp, vcpkg, conan, xmake, build2, package-managers]
lang: cpp
topic: build-systems
---

# C++ Package Managers: `vcpkg`, `Conan`, `xmake` & `build2`

If you come from PHP (Laravel + Composer), TypeScript (npm), or Go (`go mod`), C++ feels oddly manual. In Laravel, you run `composer require`, write `use Foo\Bar;`, and PSR-4 autoloading locates the file at runtime. In C++, you `#include` headers, tell the build system which `.cpp` files to compile, and tell the linker which `.a`/`.so` libraries to link.

That isn't an oversight—it's a direct consequence of how C++ compiles. To bridge the gap, C++ relies on dedicated **package managers** (`vcpkg`, `Conan`) and **all-in-one build + package tools** (`xmake`, `build2`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>vcpkg add port fmt spdlog   /   cmake -B build -DCMAKE_TOOLCHAIN_FILE=$VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>conan install . --output-folder=build --build=missing</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>xmake   /   xmake project -k compile_commands</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>bdep new -t exe my-app &amp;&amp; b</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **vcpkg** *(1)* — add ports to `vcpkg.json` and pass the vcpkg toolchain file to CMake.
- **Conan** *(2)* — resolve and install binary/source packages into `build/` and generate CMake toolchain files.
- **xmake** *(3)* — fetch packages, compile, and link from `xmake.lua`, or export `compile_commands.json` for `clangd`.
- **build2** *(4)* — scaffold a project with `bdep` and build + fetch dependencies via `b` and `bpkg`.

---

## Explanation

### Why C++ has no runtime autoloader

1. **Ahead-of-time native compilation:** There is no runtime VM scanning directories for classes. Every `.cpp` file is compiled independently into machine code (`.o` object files) before the program ever runs.
2. **Textual `#include` model:** `#include <fmt/core.h>` literally pastes header text into your translation unit before compilation. The compiler needs `-I` include paths up front, and the linker needs compiled symbols afterward.
3. **ABI & build-flag sensitivity:** A C++ library compiled with `-std=c++20`, `Debug`, and `libstdc++` often cannot be linked against code built with `-std=c++17`, `Release`, or `libc++`. C++ package managers must track compiler, OS, architecture, standard library, and build flags—not just a semver string.

### Comparing the four tools

| Tool | Model | Manifest file | Pairs with | Best fit |
|---|---|---|---|---|
| **`vcpkg`** | Package manager (source + binary cache) | `vcpkg.json` | CMake, MSBuild, Bazel | Default pairing for modern CMake projects |
| **`Conan`** | Python-based binary & source package manager | `conanfile.txt` / `conanfile.py` | CMake, Meson, Autotools | Strict version pinning, private Artifactory servers, custom compiler profiles |
| **`xmake`** | All-in-one Lua build system + `xrepo` | `xmake.lua` | Built-in | Solo/greenfield C++ repos wanting `npm`-like simplicity |
| **`build2`** | Integrated build system + `bpkg`/`bdep` | `manifest` + `buildfile` | Built-in | First-class C++20 modules and strict reproducible packaging |

---

## Examples

### 1. `vcpkg` (`vcpkg.json` manifest mode)

Maintained by Microsoft, **vcpkg** works seamlessly with CMake. Declare dependencies in `vcpkg.json` checked into your repo:

```json
{
  "name": "my-app",
  "version-string": "0.1.0",
  "dependencies": [
    "fmt",
    "spdlog",
    "nlohmann-json"
  ]
}
```

Configure CMake with the vcpkg toolchain file, and vcpkg automatically downloads, builds, and caches every dependency into `vcpkg_installed/`:

```bash
cmake -B build -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="$VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake"
cmake --build build
```

Then in `CMakeLists.txt`, standard `find_package()` calls just work:

```cmake
find_package(fmt CONFIG REQUIRED)
find_package(spdlog CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE fmt::fmt spdlog::spdlog)
```

### 2. `Conan` (versioned binaries & custom toolchains)

Declare dependencies and CMake generators in `conanfile.txt`:

```ini
[requires]
fmt/11.0.2
spdlog/1.15.0

[generators]
CMakeDeps
CMakeToolchain
```

Install and build:

```bash
conan profile detect --force
conan install . --output-folder=build --build=missing
cmake -B build -G Ninja -DCMAKE_TOOLCHAIN_FILE=build/conan_toolchain.cmake
cmake --build build
```

### 3. `xmake` (all-in-one Lua build + `xrepo`)

**xmake** combines build configuration and package fetching in a single `xmake.lua`:

```lua
add_rules("mode.debug", "mode.release")
add_requires("fmt 11.0.2", "spdlog 1.15.0")

target("my_app")
    set_kind("binary")
    set_languages("cxx20")
    add_files("src/*.cpp")
    add_packages("fmt", "spdlog")
```

Run `xmake` to fetch packages, compile, and link—and `xmake project -k compile_commands` to generate `compile_commands.json` for `clangd`.

### 4. `build2` (integrated toolchain + C++20 modules)

**build2** treats building, testing, and packaging (`bpkg`, `bdep`) as one unified system, with first-class C++20 module support.

Dependencies live in `manifest`:

```text
: 1
name: my-app
version: 0.1.0-a.1
depends: * build2 >= 0.17.0
depends: * bpkg >= 0.17.0
depends: libfmt ^11.0.0
```

And build rules live in `buildfile`:

```text
import libs = libfmt%lib{fmt}
exe{my-app}: {hxx cxx}{**} $libs
```

---

## Notes & gotchas

- **Pick one package manager per repo:** Mixing `FetchContent`, `vcpkg`, and system `apt`/`brew` packages in the same CMake build leads to mismatched header/library versions and subtle ODR (One Definition Rule) violations.
- **Pin your `vcpkg` baseline:** Always commit `vcpkg-configuration.json` (with a `default-registry.baseline` git SHA) alongside `vcpkg.json` so teammates and CI get identical library versions.
- **Conan `build_type` must match CMake:** When using single-config generators like Ninja, pass `-s build_type=Release` to `conan install` and `-DCMAKE_BUILD_TYPE=Release` to `cmake` so debug and release ABIs don't clash.
- **Export `compile_commands.json` regardless of tool:** `clangd` and static analyzers rely on `compile_commands.json` to find headers installed by `vcpkg`, `Conan`, or `xmake`.

---

## See also

- [Auto-Include & Dependency Scanners: IWYU, clangd, clang-scan-deps & Gazelle](/topics/build-systems/packages-and-discovery/02-iwyu-clangd-and-scanners) — automating `#include` lines, C++20 module graphs, and `BUILD.bazel` targets
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — the fast incremental backend paired with CMake + vcpkg/Conan
- [Bazel: Bzlmod (MODULE.bazel), BUILD.bazel & Hermetic Builds](/topics/build-systems/bazel/01-bzlmod-and-build-files) — how Bzlmod manages C++ and polyglot dependencies in monorepos
- [Build Systems & C++ Tooling](/topics/build-systems/) — high-level comparison across all build tools

## Official reference

- [vcpkg Manifest Mode (`vcpkg.json`)](https://learn.microsoft.com/en-us/vcpkg/users/manifests)
- [Conan 2 Documentation](https://docs.conan.io/2/)
- [xmake Documentation](https://xmake.io/)
- [build2 Toolchain Introduction](https://build2.org/build2-toolchain/doc/build2-toolchain-intro.xhtml)
