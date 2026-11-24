---
title: "build2 basics"
date: 2026-11-24
description: "Getting started with build2: unified C++ build system, package manager (bpkg), project scaffolding (bdep), and first-class C++20 modules."
tags: [build-systems, build2, cpp, modules]
lang: cpp
topic: build-systems
---

# build2

**build2** is an open-source, all-in-one C/C++ build toolchain designed from the ground up around **modern C++20 modules**, strict dependency tracking, and reproducible package management — replacing CMake + Ninja + vcpkg with one cohesive toolset.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>bdep new -l c++ -t exe <i>myapp</i></code>
    <span class="syntax-num">(1) scaffold a new project</span>
  </div>
  <div class="syntax-row">
    <code>bdep init -C @clang cc config.cxx=clang++</code>
    <span class="syntax-num">(2) create a build config</span>
  </div>
  <div class="syntax-row">
    <code>b</code>
    <span class="syntax-num">(3) build current project</span>
  </div>
  <div class="syntax-row">
    <code>b test</code>
    <span class="syntax-num">(4) build &amp; run tests</span>
  </div>
</div>

- **`b`** — the build system itself (fast, parallel, understands C++ headers and C++20 modules natively).
- **`bpkg`** — the package manager (fetches, verifies, and builds packages from [cppget.org](https://cppget.org/)).
- **`bdep`** — the project manager (scaffolds projects, manages multiple build configurations like `@debug` and `@release`, and syncs dependencies).

---

## Explanation

Unlike CMake (which generates files for Ninja or Make) or Make (which doesn't know C++ syntax), **`build2` parses C++ dependency graphs directly**:

1. Every project has a **`manifest`** file (metadata + `depends:` list) and a **`buildfile`** (declarative target rules).
2. `build2` automatically scans `#include`s and `import`/`export module` statements — no separate `clang-scan-deps` glue needed.
3. Dependencies declared in `manifest` are fetched and compiled into isolated build configurations via `bdep sync`, so debug/release/sanitizer builds never pollute each other.

---

## Examples

### 1. Minimal `buildfile` for an executable + library

```makefile
libs =
import libs += libfmt%lib{fmt}

exe{myapp}: {hxx ixx txx cxx}{** -*.test...} $libs testscript

cxx.poptions =+ "-I$out_root" "-I$src_root"
```

Notice `{hxx ixx txx cxx}{**}` — `build2` uses typed file wildcards (`hxx` headers, `ixx`/`mxx` module interfaces, `cxx` sources) so new files are picked up cleanly without brittle regex globs.

### 2. Declaring dependencies in `manifest`

```text
: 1
name: myapp
version: 0.1.0-a.0.z
summary: My C++20 application
license: MIT
depends: * build2 >= 0.17.0
depends: * bpkg >= 0.17.0
depends: libfmt ^10.0.0
```

Then build and test:

```bash
bdep sync       # fetches & builds libfmt from cppget.org
b               # compiles myapp in parallel
b test          # runs tests
```

---

## Notes & gotchas

- **Best-in-class C++20 modules support:** `build2` was one of the earliest toolchains to support C++20 modules cleanly across GCC, Clang, and MSVC.
- **Smaller package registry than vcpkg/Conan:** `cppget.org` has high-quality, curated packages, but far fewer libraries than `vcpkg`. Wrapping an unpackaged CMake library for `build2` takes extra work.
- **Different mental model:** Its syntax (`exe{...}`, `lib{...}`, `manifest`, `bdep`) has a learning curve if your team is already comfortable with CMake, so it shines most in greenfield C++20/23 projects or libraries targeting strict reproducibility.

---

## See also

- [Build Systems Hub](/topics/build-systems/) — comparing build2 against CMake, Ninja, Bazel, and xmake
- [xmake basics](/topics/build-systems/xmake/01-xmake-basics) — Lua-based all-in-one alternative
- [C++20 Modules](/languages/cpp/modern-cpp/28-modules) — how `export module` and `import` work

## Official reference

- [build2 Toolchain Documentation](https://build2.org/doc.xhtml)
- [cppget.org Package Repository](https://cppget.org/)
