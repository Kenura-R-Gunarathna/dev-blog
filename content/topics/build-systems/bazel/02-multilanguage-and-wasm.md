---
title: "Bazel: Multi-Language Monorepos, WASM Transitions & archive_override"
date: 2026-11-24
description: "Building Go, C++, TypeScript, and shared Protobuf/FlatBuffers schemas in one Bazel graph — plus Emscripten/WASM platform transitions and resolving BCR conflicts with archive_override."
tags: [build-systems, bazel, monorepo, wasm, emscripten, flatbuffers, protobuf]
lang: multi
topic: build-systems
---

# Bazel: Multi-Language Monorepos, WASM Transitions & `archive_override`

Bazel shines when a single repository combines multiple ecosystems—such as a Go backend, a C++ rendering engine, shared Protobuf/FlatBuffers schemas, and a TypeScript frontend consuming a WebAssembly build of that same C++ engine. Instead of gluing separate build scripts together, one Bazel target can depend directly on artifacts generated in another language or compiled for another CPU architecture.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>platform(name = "&lt;name&gt;", constraint_values = [&lt;os&gt;, &lt;cpu&gt;])</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bazel build //&lt;pkg&gt;:&lt;target&gt; --platforms=//platforms:&lt;name&gt;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>archive_override(module_name = "&lt;mod&gt;", urls = [...], strip_prefix = "...", patch_cmds = [...])</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Define a target platform** *(1)* — describe an OS/CPU combination (such as WASI/WASM32) using `@platforms` constraints.
- **Cross-compile for a platform** *(2)* — instruct Bazel to select toolchains (e.g. `emcc` instead of host `clang++`) for the target graph.
- **Override a BCR module** *(3)* — replace a registry module with an upstream archive and optional patch commands in `MODULE.bazel`.

---

## Explanation

### One dependency graph across languages

In a polyglot monorepo, a single schema file (`.proto` or `.fbs`) often feeds every tier:

1. **`proto_library` / FlatBuffers schema target** defines the canonical contract in `//schemas:market_proto`.
2. **Go (`go_proto_library`)**, **C++ (`cc_proto_library`)**, and **TypeScript (`ts_proto_library` / `aspect_rules_ts`)** each generate language bindings directly from that target—no checked-in generated stubs drifting out of sync.
3. **Frontend depends on C++ WASM:** When `//trading-ui:dev` depends on `//chart:krag_chart_wasm`, editing a `.cpp` file automatically triggers an incremental WASM rebuild before serving the TypeScript app.

### Platform transitions (same C++ source, native & WASM)

A **platform transition** lets Bazel compile the exact same `cc_library` for two different architectures in a single build—for example, a native Vulkan desktop app and an Emscripten WebGPU/WASM module for a React frontend.

When a rule transitions to a WASM platform (or you pass `--platforms=//platforms:wasm`), Bazel automatically switches every `cc_library` in the transitive dependency tree from the host GCC/Clang toolchain to Emscripten's `emcc` toolchain. Both outputs coexist in separate output directories under `bazel-out/`, so native and WASM builds never clobber each other.

### Resolving registry conflicts with `archive_override`

Occasionally, a module in the Bazel Central Registry (BCR) pulls in an outdated or incompatible transitive dependency (for example, an older `rules_foreign_cc` version that breaks on your Bazel release). `archive_override` in `MODULE.bazel` lets you fetch the upstream source archive directly and patch or replace its `MODULE.bazel` with minimal dependencies.

---

## Examples

### 1. Wiring a shared schema across Go, C++, and TypeScript

```python
# schemas/BUILD.bazel
load("@rules_proto//proto:defs.bzl", "proto_library")
load("@rules_cc//cc:defs.bzl", "cc_proto_library")
load("@rules_go//proto:def.bzl", "go_proto_library")

proto_library(
    name = "market_proto",
    srcs = ["market.proto"],
    visibility = ["//visibility:public"],
)

cc_proto_library(
    name = "market_cc_proto",
    deps = [":market_proto"],
    visibility = ["//chart:__subpackages__"],
)

go_proto_library(
    name = "market_go_proto",
    importpath = "github.com/example/theron/schemas/market",
    proto = ":market_proto",
    visibility = ["//backend:__subpackages__"],
)
```

### 2. Platform definition and WASM binary target

Define the target platform once:

```python
# platforms/BUILD.bazel
platform(
    name = "wasm",
    constraint_values = [
        "@platforms//os:wasi",
        "@platforms//cpu:wasm32",
    ],
    visibility = ["//visibility:public"],
)
```

Then declare a WASM binary that reuses the same `krag_chart_lib` as the native desktop binary:

```python
# chart/BUILD.bazel
load("@rules_cc//cc:defs.bzl", "cc_binary")
load("@emsdk//emscripten_toolchain:wasm_rules.bzl", "wasm_cc_binary")

cc_binary(
    name = "krag_chart_wasm_cc",
    srcs = ["src/main_wasm.cpp"],
    deps = [
        ":krag_chart_lib",
        ":webgpu_backend",
    ],
    target_compatible_with = ["@platforms//os:wasi"],
)

# Applies the Emscripten platform transition automatically so callers
# (like TypeScript/Vite targets) don't need --platforms on the CLI.
wasm_cc_binary(
    name = "krag_chart_wasm",
    cc_target = ":krag_chart_wasm_cc",
    visibility = ["//trading-ui:__subpackages__"],
)
```

Now running `bazel build //chart:krag_chart_wasm` (or `bazel run //trading-ui:dev`) compiles `krag_chart_lib` with `emcc`, while `bazel build //chart:krag_chart_native` compiles the exact same library with host GCC/Clang—zero duplicated source files.

### 3. Fixing a transitive dependency conflict with `archive_override`

```python
# MODULE.bazel
# Keep FlatBuffers from pulling an incompatible rules_foreign_cc version
archive_override(
    module_name = "flatbuffers",
    patch_cmds = [
        "printf 'module(name=\"flatbuffers\")\\n"
        "bazel_dep(name=\"rules_cc\", version=\"0.2.17\")\\n"
        "bazel_dep(name=\"platforms\", version=\"1.0.0\")\\n"
        "' > MODULE.bazel"
    ],
    strip_prefix = "flatbuffers-25.12.19",
    urls = ["https://github.com/google/flatbuffers/archive/v25.12.19.tar.gz"],
)
```

---

## Notes & gotchas

- **Debugging WASM transition failures:** If you see `gcc: unrecognized option -msimd128` or similar host-compiler errors, the platform transition didn't fire and host GCC/Clang is seeing Emscripten-only flags. Verify your `platform()` constraints, `wasm_cc_binary` wrapper, or `--platforms` flag.
- **Document every `archive_override`:** Always leave a comment explaining *why* the override exists and which upstream issue or version mismatch it works around, so future maintainers know when it is safe to remove.
- **Use `target_compatible_with` on platform-specific targets:** Marking WASM-only targets with `target_compatible_with = ["@platforms//os:wasi"]` ensures `bazel build //...` on a Linux or macOS host gracefully skips incompatible targets instead of failing.
- **`archive_override` only applies in the root module:** Bzlmod ignores `archive_override` declarations inside transitive dependencies by design.

---

## See also

- [Bazel: Bzlmod (MODULE.bazel), BUILD.bazel & Hermetic Builds](/topics/build-systems/bazel/01-bzlmod-and-build-files) — `MODULE.bazel` basics, visibility, and target labels
- [Bazel: Gazelle, Caching & `bazel query`](/topics/build-systems/bazel/03-gazelle-and-caching) — remote caching for slow Emscripten builds and inspecting cross-language graphs
- [Build Systems & C++ Tooling](/topics/build-systems/) — comparing Bazel against CMake + Ninja, xmake, and build2

## Official reference

- [Bazel Platforms & Transitions](https://bazel.build/extending/platforms)
- [Bazel `archive_override` Reference](https://bazel.build/rules/lib/globals/module#archive_override)
- [Emscripten Bazel SDK (`emsdk`)](https://github.com/emscripten-core/emsdk/tree/main/bazel)
- [Aspect `rules_js` & `rules_ts`](https://docs.aspect.build/rulesets/aspect_rules_ts/)
