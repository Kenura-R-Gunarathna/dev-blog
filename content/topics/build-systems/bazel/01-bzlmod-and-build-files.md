---
title: "Bazel: Bzlmod (MODULE.bazel), BUILD.bazel & Hermetic Builds"
date: 2026-11-24
description: "Core Bazel concepts — content-addressed dependency graphs, MODULE.bazel (Bzlmod), BUILD.bazel targets (cc_library, cc_binary, go_binary), package visibility, and hermetic builds."
tags: [build-systems, bazel, bzlmod, monorepo, cpp, go]
lang: multi
topic: build-systems
---

# Bazel: Bzlmod (`MODULE.bazel`), `BUILD.bazel` & Hermetic Builds

A **monorepo** puts your backend, frontend, C++ engine, and shared schemas in one repository so cross-cutting changes land in a single commit. Shell scripts that run `go build`, `cmake`, and `npm` sequentially break down fast: steps run out of order, incremental builds drift, and changing a shared schema requires manual rebuilds across ecosystems.

**Bazel** solves this by modeling the entire repository—regardless of language—as **one content-addressed, hermetic dependency graph**.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>bazel build //&lt;package&gt;:&lt;target&gt;   /   bazel build //...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bazel test //&lt;package&gt;/...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>bazel run //&lt;package&gt;:&lt;binary&gt; -- &lt;args...&gt;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>bazel_dep(name = "&lt;module&gt;", version = "&lt;semver&gt;")</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Build targets** *(1)* — build a single target (`//chart:krag_chart_native`) or every target recursively (`//...`).
- **Run tests** *(2)* — execute tests under a package subtree, skipping cached passing tests whose inputs did not change.
- **Run binaries** *(3)* — build and execute a runnable target; everything after `--` is forwarded to the binary itself.
- **Declare external modules** *(4)* — pull versioned rules and libraries from the Bazel Central Registry (BCR) inside `MODULE.bazel`.

---

## Explanation

### Core concepts: workspaces, packages, targets, and labels

- **Workspace (Module root):** The directory containing `MODULE.bazel` (the root of `//`).
- **Package:** Any directory containing a `BUILD.bazel` (or `BUILD`) file. Packages do not automatically include subdirectories that have their own `BUILD.bazel`.
- **Target:** A rule invocation inside `BUILD.bazel` (such as `cc_library`, `cc_binary`, or `go_binary`).
- **Label:** The canonical address of a target:
  - `//chart:krag_chart_lib` — target `krag_chart_lib` in package `chart`.
  - `:krag_chart_lib` — shorthand for a target in the same `BUILD.bazel`.
  - `@imgui//:imgui` — target `imgui` in the external Bzlmod repository `imgui`.
  - `//backend/...` — all targets in `backend` and every subpackage underneath it.

### `MODULE.bazel` (Bzlmod)

Modern Bazel (6+, default in 7 and 8) replaces legacy `WORKSPACE` files with **Bzlmod**. A single `MODULE.bazel` at the repository root declares external dependencies across every language using Minimal Version Selection (MVS) against the Bazel Central Registry (BCR).

### Visibility

By default, every target in a `BUILD.bazel` file is **private** to its own package. Other packages can only depend on it if the target explicitly grants access via `visibility`:

- `["//visibility:private"]` — default; only targets in the same `BUILD.bazel` can depend on it.
- `["//visibility:public"]` — any package in the workspace (and downstream modules) can depend on it.
- `["//backend:__subpackages__"]` — restricted to `//backend` and all packages beneath it.
- `package(default_visibility = ["//visibility:public"])` — sets the package-wide default at the top of `BUILD.bazel`.

Enforcing visibility prevents internal implementation libraries from leaking across service or module boundaries.

### Hermetic builds

Bazel executes every compile, link, and test action inside a **sandbox** containing only the inputs explicitly declared in `srcs`, `hdrs`, `deps`, and `data`.

- Undeclared headers or stray environment variables cannot silently affect a build.
- Every action is keyed by a cryptographic hash of its exact inputs, compiler flags, and toolchain.
- If two machines run the same action with the same inputs, they produce the same output—enabling trustworthy incremental rebuilds and shared remote caching.

---

## Examples

### 1. Declaring dependencies in `MODULE.bazel`

```python
# MODULE.bazel
module(
    name = "theron_qt",
    version = "0.1.0",
)

# C++ & WebAssembly
bazel_dep(name = "rules_cc",    version = "0.2.17")
bazel_dep(name = "emsdk",       version = "5.0.5")
bazel_dep(name = "imgui",       version = "1.92.6-docking.bcr.1")
bazel_dep(name = "flatbuffers", version = "25.1.24")

# Go
bazel_dep(name = "rules_go",    version = "0.60.0")
bazel_dep(name = "gazelle",     version = "0.43.0")

# TypeScript / JavaScript
bazel_dep(name = "aspect_rules_js", version = "3.0.3")
bazel_dep(name = "aspect_rules_ts", version = "3.8.8")

# Shared schemas
bazel_dep(name = "rules_proto", version = "7.1.0")
```

### 2. C++ library and binary with explicit visibility (`chart/BUILD.bazel`)

```python
# chart/BUILD.bazel
load("@rules_cc//cc:defs.bzl", "cc_binary", "cc_library")

cc_library(
    name = "krag_chart_lib",
    srcs = ["src/renderer.cpp", "src/indicators.cpp"],
    hdrs = ["include/renderer.hpp", "include/indicators.hpp"],
    includes = ["include"],
    visibility = ["//chart:__subpackages__", "//trading-ui:__pkg__"],
    deps = [
        "@flatbuffers//:flatbuffers",
        "@imgui//:imgui",
    ],
)

cc_binary(
    name = "krag_chart_native",
    srcs = ["src/main_native.cpp"],
    deps = [
        ":krag_chart_lib",
        ":vulkan_backend",
    ],
)
```

### 3. Go binary target (`backend/BUILD.bazel`)

```python
# backend/BUILD.bazel
load("@rules_go//go:def.bzl", "go_binary")

go_binary(
    name = "theron",
    srcs = glob(["*.go"]),
    visibility = ["//visibility:public"],
    deps = [
        "//backend/collector",
        "//backend/server",
        "@com_github_spf13_cobra//:cobra",
    ],
)
```

### 4. Building, testing, and running targets

```bash
# Build everything in the repository
bazel build //...

# Run unit tests under //backend
bazel test //backend/...

# Build and run the Go server with CLI flags
bazel run //backend:theron -- serve --collect
```

Bazel builds `krag_chart_lib`, `collector`, and `server` first, caches their outputs by input hash, and only rebuilds targets whose inputs actually changed.

---

## Notes & gotchas

- **Keep `.bazelignore` updated:** Add non-Bazel directories like `node_modules`, `build/`, or `dist/` to `.bazelignore` so `bazel build //...` doesn't crawl them or choke on generated `BUILD` files.
- **Headers must be listed in `hdrs` (or `srcs`):** Because Bazel builds in a sandbox, omitting a header from `hdrs` causes a `file not found` compile error even though the file exists on disk.
- **`//...` skips `manual` targets:** Targets tagged with `tags = ["manual"]` are excluded from wildcard builds—useful for platform-specific or slow integration targets.
- **Overkill for small single-language repos:** If your project is pure C++ or pure Go, `CMake + Ninja` or `go build` is much faster to onboard new contributors.

---

## See also

- [Bazel: Multi-Language Monorepos & WASM Transitions](/topics/build-systems/bazel/02-multilanguage-and-wasm) — wiring Go, C++, TypeScript, shared schemas, Emscripten WASM, and `archive_override`
- [Bazel: Gazelle, Caching & `bazel query`](/topics/build-systems/bazel/03-gazelle-and-caching) — auto-generating `BUILD.bazel` files, `.bazelrc` caching, and inspecting the graph
- [Build Systems & C++ Tooling](/topics/build-systems/) — deciding between Bazel, CMake + Ninja, xmake, and build2

## Official reference

- [Bazel Bzlmod User Guide](https://bazel.build/external/overview)
- [Bazel C/C++ Rules (`rules_cc`)](https://bazel.build/reference/be/c-cpp)
- [Bazel Visibility Reference](https://bazel.build/concepts/visibility)
- [Bazel Central Registry (BCR)](https://registry.bazel.build/)
