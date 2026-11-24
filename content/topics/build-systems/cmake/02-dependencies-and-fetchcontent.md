---
title: "Dependencies: FetchContent, CPM, xrepo-cmake & vcpkg"
date: 2026-11-24
description: "How to manage third-party C++ libraries in CMake — comparing FetchContent, CPM.cmake, xrepo-cmake, vcpkg (manifest mode), and Conan."
tags: [build-systems, cmake, cpp, cpm, xrepo, vcpkg, conan]
lang: cpp
topic: build-systems
---

# CMake Dependencies: `FetchContent`, `CPM.cmake`, `xrepo-cmake`, `vcpkg` & `Conan`

CMake separates **how you link a dependency** (`target_link_libraries(app PRIVATE fmt::fmt)`) from **where that dependency comes from**. Whether a library is built from source at configure time or prebuilt by a package manager, your target definitions stay clean and portable.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>FetchContent_Declare(&lt;name&gt; GIT_REPOSITORY &lt;url&gt; GIT_TAG &lt;tag-or-sha&gt; [GIT_SHALLOW TRUE])</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>FetchContent_MakeAvailable(&lt;name&gt;...)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>CPMFindPackage(&quot;gh:&lt;owner&gt;/&lt;repo&gt;@&lt;version&gt;&quot;)</code>
    <span class="syntax-num">(3) CPM.cmake</span>
  </div>
  <div class="syntax-row">
    <code>xrepo_package(&quot;&lt;pkg&gt; &lt;version&gt;&quot;)</code>
    <span class="syntax-num">(4) xrepo-cmake</span>
  </div>
  <div class="syntax-row">
    <code>find_package(&lt;PackageName&gt; [&lt;version&gt;] [CONFIG] REQUIRED)</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>cmake -B build -G Ninja -DCMAKE_TOOLCHAIN_FILE=&lt;path/to/toolchain.cmake&gt;</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

1. Registers a remote dependency (Git repo or archive URL) to be downloaded at configure time via built-in `FetchContent`.
2. Populates the declared dependency and calls `add_subdirectory()` so its targets become available.
3. **`CPM.cmake`** — checks for a local install first, otherwise downloads, caches (`CPM_SOURCE_CACHE`), and builds from GitHub/URLs with zero external tools.
4. **`xrepo-cmake`** — pulls prebuilt or source packages from `xmake-repo`, `vcpkg`, or `Conan` directly inside `CMakeLists.txt`.
5. Locates an already-installed package (system, `vcpkg`, `Conan`, or `CMAKE_PREFIX_PATH`) and imports its targets.
6. Wires a package manager's toolchain file (`vcpkg.cmake` or `conan_toolchain.cmake`) into CMake so `find_package()` resolves managed dependencies automatically.

---

## Explanation

### When to use each approach

| Strategy | External tool needed? | Best for | Trade-off |
|---|---|---|---|
| **Built-in `FetchContent`** | None (built into CMake) | Simple projects needing 1–2 modern CMake libraries (`fmt`, `nlohmann_json`, `Catch2`) | Recompiled on clean builds unless `FETCHCONTENT_BASE_DIR` is shared |
| **`CPM.cmake`** | None (1 tiny `.cmake` script) | Projects wanting `FetchContent` + local-install fallback + automatic source caching (`CPM_SOURCE_CACHE`) | Still builds deps from source; best for light-to-medium CMake libraries |
| **`xrepo-cmake`** | `xmake` / `xrepo` | Getting the exact Xmake package experience (prebuilt binaries from `xmake-repo`, `vcpkg`, or `Conan`) while keeping CMake + Ninja | Requires `xrepo` installed on the build machine |
| **`vcpkg` (Manifest Mode)** | `vcpkg` | Heavy C++ libraries (`Boost`, `OpenCV`, `Qt`, `gRPC`, `OpenSSL`) where building from source via CPM takes too long | Adds `vcpkg.json` + `CMAKE_TOOLCHAIN_FILE` |
| **`Conan` (2.x)** | `conan` (Python) | Enterprise/cross-platform teams needing private binary artifactory caching | Adds `conanfile.txt` + pre-configure `conan install` step |

### Why pinning matters in `FetchContent`

Always pin `GIT_TAG` to an immutable **release tag** or full **40-character commit SHA** (or use `URL` + `URL_HASH SHA256=...`). Pointing `GIT_TAG` at `main` causes CMake to contact the remote on every reconfigure and breaks reproducible builds.

### `find_package()` + `FIND_PACKAGE_ARGS`

Since CMake 3.24, `FetchContent_Declare(... FIND_PACKAGE_ARGS)` lets CMake try `find_package()` first and automatically fall back to downloading and building from source if the package is not installed.

---

## Examples

### Pulling a pinned dependency with `FetchContent`

```cmake
include(FetchContent)

FetchContent_Declare(
  fmt
  GIT_REPOSITORY https://github.com/fmtlib/fmt.git
  GIT_TAG        11.0.2
  GIT_SHALLOW    TRUE
)

FetchContent_Declare(
  nlohmann_json
  URL      https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
  URL_HASH SHA256=d6c65aca6b1ed68e7a182f4757257b107ae403032760ed6ef121c9d55e81757d
)

FetchContent_MakeAvailable(fmt nlohmann_json)

target_link_libraries(calc_cli
  PRIVATE
    fmt::fmt
    nlohmann_json::nlohmann_json
)
```

### Zero-tool caching & local fallback with `CPM.cmake`

Drop `cmake/CPM.cmake` into your repo (one lightweight script wrapping `FetchContent`). Anyone building your project just runs standard `cmake -B build -G Ninja` — no package manager required:

```cmake
include(cmake/CPM.cmake)

# Checks if already installed locally; otherwise downloads, caches, and builds
CPMFindPackage("gh:fmtlib/fmt#11.0.2")
CPMFindPackage("gh:nlohmann/json@3.11.3")

target_link_libraries(calc_cli
  PRIVATE
    fmt::fmt
    nlohmann_json::nlohmann_json
)
```

Tip: set `export CPM_SOURCE_CACHE=$HOME/.cache/CPM` in your shell so every project shares downloaded sources without re-cloning.

### Pulling prebuilt packages in CMake with `xrepo-cmake`

[`xrepo-cmake`](https://github.com/xmake-io/xrepo-cmake) brings Xmake's `xrepo` package manager directly into `CMakeLists.txt`, letting you fetch prebuilt binaries or source packages from `xmake-repo`, `vcpkg`, or `Conan` while keeping CMake + Ninja as your build system:

```cmake
include(cmake/xrepo.cmake)

xrepo_package("fmt 11.0.2")
xrepo_package("spdlog 1.15.0")
# Also works with other ecosystems:
# xrepo_package("vcpkg::sqlite3")

add_executable(calc_cli src/main.cpp)
xrepo_target_packages(calc_cli PRIVATE fmt spdlog)
```

### Consuming installed packages with `find_package()`

```cmake
find_package(fmt CONFIG REQUIRED)
find_package(spdlog CONFIG REQUIRED)

target_link_libraries(calc_cli
  PRIVATE
    fmt::fmt
    spdlog::spdlog
)
```

### Wiring `vcpkg` via `CMAKE_TOOLCHAIN_FILE`

With a `vcpkg.json` manifest in the repository root:

```json
{
  "name": "my-project",
  "version-string": "0.1.0",
  "dependencies": [
    "fmt",
    "spdlog"
  ]
}
```

Pass the `vcpkg` toolchain file at configure time (or put it in `CMakePresets.json`):

```bash
cmake -B build -G Ninja \
  -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_TOOLCHAIN_FILE="$VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake"
```

### Wiring `Conan` (2.x) via `conan_toolchain.cmake`

With a `conanfile.txt` in the repository root:

```ini
[requires]
fmt/11.0.2
spdlog/1.15.0

[generators]
CMakeDeps
CMakeToolchain
```

Install dependencies and configure CMake using the generated toolchain:

```bash
conan install . --output-folder=build --build=missing -s build_type=Release
cmake -B build -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE=build/conan_toolchain.cmake \
  -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel
```

---

## Notes & gotchas

- **`FetchContent` runs at configure time:** If you are offline, configure fails unless `-DFETCHCONTENT_FULLY_DISCONNECTED=ON` is set with an already-populated `_deps/` cache (or `-DFETCHCONTENT_BASE_DIR=/path/to/shared-cache` is reused across build directories).
- **`GIT_SHALLOW TRUE` only works with branches/tags, not raw commit SHAs:** If you pin a commit hash with `GIT_TAG <sha>`, omit `GIT_SHALLOW TRUE` or use a release tarball with `URL` + `URL_HASH` for faster downloads.
- **Keep `CMakeLists.txt` package-manager-agnostic:** Never hardcode `vcpkg.cmake` or `conan_toolchain.cmake` inside `CMakeLists.txt`. Pass `CMAKE_TOOLCHAIN_FILE` on the command line or via `CMakePresets.json` so contributors and CI can swap dependency providers without editing build scripts.
- **Prefer `CONFIG` mode in `find_package()`:** Modern libraries ship `<Package>Config.cmake` files with imported namespaced targets (`fmt::fmt`). Using `CONFIG` avoids falling back to stale `Find*.cmake` modules that only export legacy variables.

---

## See also

- [Modern CMake: Targets & CMakeLists.txt](/topics/build-systems/cmake/01-targets-and-cmakelists) — `PUBLIC`/`PRIVATE`/`INTERFACE` target propagation
- [CMake Presets, PCH, Unity Builds & compile_commands.json](/topics/build-systems/cmake/03-presets-pch-and-unity-builds) — storing `CMAKE_TOOLCHAIN_FILE` cleanly in `CMakePresets.json`
- [vcpkg, Conan, xmake & build2](/topics/build-systems/packages-and-discovery/01-vcpkg-conan-xmake-build2) — comparing C++ package managers and auto-discovery workflows
- [Build Systems & C++ Tooling](/topics/build-systems/) — overview of build systems and tooling

## Official reference

- [CMake `FetchContent` module](https://cmake.org/cmake/help/latest/module/FetchContent.html)
- [CPM.cmake (CMake Package Manager)](https://github.com/cpm-cmake/CPM.cmake)
- [xrepo-cmake (Xmake packages in CMake)](https://github.com/xmake-io/xrepo-cmake)
- [CMake `find_package` documentation](https://cmake.org/cmake/help/latest/command/find_package.html)
- [vcpkg CMake integration guide](https://learn.microsoft.com/en-us/vcpkg/users/buildsystems/cmake-integration)
- [Conan 2 `CMakeToolchain` reference](https://docs.conan.io/2/reference/tools/cmake/cmaketoolchain.html)
