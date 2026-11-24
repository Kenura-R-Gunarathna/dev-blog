---
title: "xmake basics"
date: 2026-11-24
description: "Getting started with xmake: clean xmake.lua targets, automatic package fetching (add_requires), cross-compilation, and automatic compile_commands.json."
tags: [build-systems, xmake, cpp, packages]
lang: cpp
topic: build-systems
---

# xmake

**xmake** is a lightweight, cross-platform C/C++ build utility written in Lua that combines **building** and **package management** into one tool — feeling closer to Rust's `cargo` or `pnpm` than traditional CMake + vcpkg.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>xmake</code>
    <span class="syntax-num">(1) configure, fetch deps &amp; build</span>
  </div>
  <div class="syntax-row">
    <code>xmake run</code>
    <span class="syntax-num">(2) run default binary target</span>
  </div>
  <div class="syntax-row">
    <code>xmake f -m release</code>
    <span class="syntax-num">(3) switch build mode</span>
  </div>
  <div class="syntax-row">
    <code>xmake project -k compile_commands</code>
    <span class="syntax-num">(4) export for clangd</span>
  </div>
</div>

- **`xmake.lua`** — the single project file at your repo root (no separate `vcpkg.json` or `CMakePresets.json` required).
- **`add_requires(...)`** — automatically downloads, builds, and caches libraries from `xmake-repo` (or `vcpkg`/`conan`/`brew`).
- **`add_files("src/*.cpp")`** — glob-based source discovery out of the box.

---

## Explanation

In a typical CMake setup, you juggle three layers: a generator (`CMake`), a builder (`Ninja`), and a package manager (`vcpkg`/`Conan`). **xmake** collapses all three into a single binary:

1. You declare your dependencies (`add_requires("fmt", "spdlog")`) and targets (`target("app")`) in `xmake.lua`.
2. Running `xmake` automatically downloads missing packages into a global cache, compiles them once, and builds your project in parallel.
3. Because `xmake.lua` is real Lua, conditional flags (debug vs release, macOS vs Linux, sanitizers) stay short and readable.

---

## Examples

### 1. Complete `xmake.lua` with packages & auto-discovered sources

```lua
set_project("myapp")
set_languages("c++20")
add_rules("mode.debug", "mode.release")

-- Automatically fetch & cache third-party libraries (like Cargo / pnpm)
add_requires("fmt", "nlohmann_json", "spdlog")

-- Automatically regenerate compile_commands.json on every build for clangd
add_rules("plugin.compile_commands.autoupdate", { outputdir = "build" })

target("myapp")
    set_kind("binary")
    add_files("src/**.cpp")
    add_includedirs("include")
    add_packages("fmt", "nlohmann_json", "spdlog")
```

Build and run:

```bash
xmake           # fetches fmt/json/spdlog on first run, then builds
xmake run       # runs build/.../myapp
xmake f -m release && xmake
```

### 2. Using a library from `vcpkg` or `conan` inside `xmake.lua`

If a package isn't in `xmake-repo`, prefix it with the package manager name:

```lua
add_requires("vcpkg::sqlite3")
add_requires("conan::zlib/1.3.1")
```

---

## Notes & gotchas

- **Great for solo/greenfield C++, smaller ecosystem than CMake:** Almost every open-source C++ library ships a `CMakeLists.txt`, whereas fewer ship `xmake.lua`. For libraries you plan to publish for others to consume, CMake is still the safest standard.
- **Built-in C++20 modules support:** `xmake` supports `.mpp`/`.cppm` C++20 modules with `add_files("src/*.mpp")` and automatically runs dependency scanning.
- **Fast local caching:** Downloaded & compiled packages live in `~/.xmake/packages`, so creating a second project that uses `fmt` and `spdlog` reuses them immediately.

---

## See also

- [Build Systems Hub](/topics/build-systems/) — comparing xmake against CMake, Ninja, Bazel, and build2
- [build2 basics](/topics/build-systems/build2/01-build2-basics) — another unified C++ build + package toolchain
- [`vcpkg`, `Conan`, `xmake` & `build2`](/topics/build-systems/packages-and-discovery/01-vcpkg-conan-xmake-build2) — comparing C++ package managers side-by-side

## Official reference

- [xmake Documentation](https://xmake.io/)
- [xmake-repo Package Index](https://github.com/xmake-io/xmake-repo)
