---
title: "Bazel: Gazelle, Local & Remote Caching, and bazel query"
date: 2026-11-24
description: "Automating BUILD.bazel maintenance with Gazelle (Go & gazelle_cc), speeding up builds with local disk and remote BuildBuddy caching in .bazelrc, and inspecting dependency graphs with bazel query."
tags: [build-systems, bazel, gazelle, caching, buildbuddy, query]
lang: multi
topic: build-systems
---

# Bazel: Gazelle, Local & Remote Caching, and `bazel query`

Writing `BUILD.bazel` files by hand and waiting for cold C++/WASM builds are the two biggest pain points when adopting Bazel. **Gazelle** eliminates manual `deps` maintenance, **local & remote caching** makes clean and CI builds near-instant, and **`bazel query`** lets you inspect and debug the dependency graph directly.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>bazel run //:gazelle -- update</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bazel build //&lt;pkg&gt;:&lt;target&gt; --config=buildbuddy</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>bazel query 'deps(//&lt;pkg&gt;:&lt;target&gt;)'</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>bazel query 'rdeps(//..., //&lt;pkg&gt;:&lt;target&gt;)'</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Sync `BUILD.bazel` files** *(1)* — scan source imports (`import`, `#include`) and update `BUILD.bazel` targets automatically.
- **Build with a `.bazelrc` cache profile** *(2)* — activate remote caching or remote execution defined under `build:buildbuddy`.
- **Forward dependencies (`deps`)** *(3)* — list every target that `//pkg:target` transitively depends on.
- **Reverse dependencies (`rdeps`)** *(4)* — find every target in the repo affected when `//pkg:target` changes.

---

## Explanation

### Gazelle (`gazelle` & `gazelle_cc`)

Maintaining `BUILD.bazel` `deps` arrays by hand gets repetitive as a codebase grows. **Gazelle** parses source files and keeps `BUILD.bazel` targets in sync:

- **Go:** Reads Go `import` statements and maps `github.com/foo/bar/baz` to `@com_github_foo_bar//baz` (or local `//backend/...` packages).
- **C++ (`gazelle_cc`):** Scans `#include` directives and generates or updates `cc_library`, `cc_binary`, and `cc_test` targets automatically. Add `#include "engine/order_book.hpp"` to a `.cpp` file, run Gazelle, and Bazel's `deps` list updates itself.
- **Directives (`# gazelle:...`):** Comments in `BUILD.bazel` let you customize Gazelle's behavior (for example, `# gazelle:ignore` to prevent Gazelle from touching a hand-crafted target).

### Local disk cache & remote caching (`.bazelrc`)

Because Bazel actions are hermetic and content-addressed, every compiled object file, WASM bundle, and test result is keyed by the hash of its inputs:

- **Local disk cache (`--disk_cache`):** Stores action outputs in a shared folder on your machine (e.g. `~/.cache/bazel-disk`). Switching git branches or running `bazel clean` no longer forces full recompiles.
- **Remote cache (`--remote_cache`):** Shares action outputs across CI runners and developer laptops (using BuildBuddy, NativeLink, Bazel Remote, or EngFlow). An Emscripten WASM build that takes several minutes locally downloads from the remote cache in seconds if CI has already built that commit.

### Inspecting the graph with `bazel query`

`bazel query` runs a query language over Bazel's target dependency graph without building anything. Common functions include:

- `deps(X)` / `deps(X, N)` — transitive dependencies of `X` (optionally limited to depth `N`).
- `rdeps(universe, X)` — all targets in `universe` that depend on `X`.
- `somepath(A, B)` / `allpaths(A, B)` — shows *why* target `A` depends on target `B`.
- `kind("cc_.*", //...)` — filter targets by rule type using a regex.

---

## Examples

### 1. Defining a root `//:gazelle` target

```python
# BUILD.bazel (repo root)
load("@gazelle//:def.bzl", "gazelle")

# gazelle:prefix github.com/example/theron
gazelle(
    name = "gazelle",
)
```

Run it whenever you add files or imports:

```bash
# Update all BUILD.bazel files across the workspace
bazel run //:gazelle -- update

# Preview changes without writing files (great for CI checks)
bazel run //:gazelle -- update --mode=diff
```

### 2. Configuring local and remote caching in `.bazelrc`

```ini
# .bazelrc

# Local disk cache (persists across bazel clean and git branch switches)
build --disk_cache=~/.cache/bazel-disk

# Remote cache + Build Event Service (e.g. BuildBuddy)
build:buildbuddy --remote_cache=grpcs://remote.buildbuddy.io
build:buildbuddy --remote_executor=grpcs://remote.buildbuddy.io
build:buildbuddy --bes_results_url=https://app.buildbuddy.io/invocation/
```

Use the profile on demand:

```bash
bazel build //chart:krag_chart_wasm --config=buildbuddy
```

### 3. Practical `bazel query` one-liners

```bash
# Why does //trading-ui:dev depend on @flatbuffers?
bazel query 'somepath(//trading-ui:dev, @flatbuffers//:flatbuffers)'

# Which targets are affected if I edit //chart:krag_chart_lib?
bazel query 'rdeps(//..., //chart:krag_chart_lib)'

# List all C++ test targets in the monorepo
bazel query 'kind("cc_test", //...)'

# Export the dependency graph of //backend:theron as Graphviz DOT
bazel query 'deps(//backend:theron, 2)' --output=graph > graph.dot
```

---

## Notes & gotchas

- **Keep secrets out of `.bazelrc`:** Put personal API keys or auth headers in `.bazelrc.user` (gitignored) and load it via `try-import %workspace%/.bazelrc.user` at the bottom of `.bazelrc`.
- **Disk cache grows unbounded:** Bazel does not automatically prune `--disk_cache` unless you configure `--experimental_disk_cache_gc_max_size` (Bazel 7+) or clean old files periodically.
- **`bazel query` vs. `bazel cquery`:** `bazel query` evaluates the *unconfigured* graph (before `select()` and platform transitions). To inspect the exact post-transition graph for WASM or a specific OS, use `bazel cquery` instead.
- **Check Gazelle drift in CI:** Running `bazel run //:gazelle -- update --mode=diff` in CI catches forgotten `BUILD.bazel` updates early.

---

## See also

- [Bazel: Bzlmod (MODULE.bazel), BUILD.bazel & Hermetic Builds](/topics/build-systems/bazel/01-bzlmod-and-build-files) — core Bazel targets, `MODULE.bazel`, and hermeticity
- [Bazel: Multi-Language Monorepos & WASM Transitions](/topics/build-systems/bazel/02-multilanguage-and-wasm) — platform transitions where remote caching saves the most time
- [Auto-Include & Dependency Scanners: IWYU, clangd, clang-scan-deps & Gazelle](/topics/build-systems/packages-and-discovery/02-iwyu-clangd-and-scanners) — how Gazelle compares with `clangd`, IWYU, and `clang-scan-deps`
- [Practical Makefiles](/topics/build-systems/make-and-task/01-makefiles) — wrapping Bazel commands in a clean `Makefile`

## Official reference

- [Gazelle Documentation](https://github.com/bazelbuild/bazel-gazelle)
- [Bazel Remote Caching Guide](https://bazel.build/remote/caching)
- [Bazel Query Language Reference](https://bazel.build/query/language)
- [Bazel Configured Query (`cquery`)](https://bazel.build/query/cquery)
