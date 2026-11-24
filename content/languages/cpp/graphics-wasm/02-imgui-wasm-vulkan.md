---
title: "One C++ App, Two Targets: ImGui on Vulkan and WebAssembly"
date: 2026-05-03
description: "How to write a single C++ ImGui application that compiles to a native Vulkan desktop binary and a WebAssembly module in the browser — using Bazel platform transitions and Emscripten, without #ifdefs in your application code."
tags: [cpp, wasm, imgui, vulkan, bazel]
lang: cpp
topic: graphics-wasm
---

# One C++ App, Two Targets: ImGui on Vulkan and WebAssembly

## The Problem: Two Platforms, One Codebase

Most UI frameworks make you choose: build for desktop (native, fast) or build for web (JavaScript, runs everywhere). If you want both, you write it twice — once in C++, once in TypeScript/React — and then spend the next year keeping them in sync.

There's a different approach: write the application logic once in C++, and compile it to both targets. Native binary for desktop with Vulkan. WebAssembly module for the browser. Same source, different compilation backend.

This is possible because of two things working together:
1. **Dear ImGui** — an immediate-mode GUI library designed to be backend-agnostic
2. **Emscripten** — a compiler toolchain that turns C++ into WebAssembly

## What Is Immediate-Mode GUI?

Traditional UI frameworks (React, Qt, GTK) are **retained-mode**: you create widgets, the framework owns them, and you update them when state changes. There's a widget tree that persists between frames.

ImGui is **immediate-mode**: every frame, you call functions that describe what to draw *right now*. There's no widget state — you pass current values in, you read user input out, and the frame is done. No widget tree. No event callbacks. No retained state.

```cpp
// This runs every frame (~60fps)
void RenderUI(const std::vector<Candle>& candles, float* selected_price) {
    ImGui::Begin("Trading Chart");

    // Display candle data
    if (ImPlot::BeginPlot("BTCUSDT")) {
        ImPlot::PlotCandlestick("price",
            opens.data(), closes.data(),
            lows.data(), highs.data(),
            candles.size());
        ImPlot::EndPlot();
    }

    // Input — returns true when user changed the value
    ImGui::InputFloat("Price Level", selected_price);

    ImGui::End();
}
```

This code is **identical** whether you're running on Vulkan (Linux desktop) or WebGPU (Firefox). The rendering backend is swapped by the compiler, not by application code.

## The Bazel Platform Transition

Bazel's platform transitions let you compile the same target for different platforms in one build. The setup:

```python
# platforms/BUILD.bazel
platform(
    name = "wasm",
    constraint_values = [
        "@platforms//os:wasi",
        "@platforms//cpu:wasm32",
    ],
)
```

```python
# chart/BUILD.bazel

# Shared library — same source for both targets
cc_library(
    name = "krag_chart_lib",
    srcs = glob(["src/**/*.cpp"]),
    deps = ["@imgui", "@implot", "@fmt"],
)

# Native Vulkan binary (default platform — host GCC)
cc_binary(
    name = "krag_chart_native",
    deps = [":krag_chart_lib", ":vulkan_backend"],
)

# WASM binary (Bazel transitions to Emscripten compiler for entire dep tree)
cc_binary(
    name = "krag_chart_wasm",
    deps = [":krag_chart_lib", ":webgpu_backend"],
    target_compatible_with = ["@platforms//os:wasi"],
)
```

When you run `bazel build //chart:krag_chart_wasm`, Bazel sees the `wasm` platform constraint and switches the entire compiler toolchain to Emscripten (`emcc`) for this target and all its dependencies. The same `krag_chart_lib` is compiled *twice* — once for native, once for WASM — without any source changes.

**How it fails**: if you see `gcc: unrecognized option -msimd128`, the platform transition isn't working. That flag (`-msimd128`) is Emscripten-specific. If GCC is receiving it, Bazel is using the wrong compiler — check your `platforms/` configuration and `.bazelrc`.

## Emscripten Link Flags

The WASM target links with specific Emscripten options:

```python
copts = [
    "-sSINGLE_FILE=1",    # embed WASM as base64 inside the JS output
    "-sEXPORT_ES6=1",     # produce an ES module (importable by Vite/webpack)
    "-pthread",           # enable multithreading via SharedArrayBuffer
    "-sUSE_WEBGPU=1",     # link WebGPU bindings (browser's GPU API)
],
```

`-sSINGLE_FILE=1` is the key choice for deployment. Without it, Emscripten produces two files: `krag-chart.js` (loader) and `krag-chart.wasm` (binary). With it, the WASM bytecode is base64-encoded directly into the JS file. One file, no separate WASM URL to serve, no MIME type configuration, works on any static host.

The size cost: base64 adds ~33% overhead. For a trading chart loaded once per session, this is acceptable.

## The SharedArrayBuffer Constraint

`-pthread` requires `SharedArrayBuffer`. `SharedArrayBuffer` requires the page to be **cross-origin isolated**. Cross-origin isolation requires two specific HTTP headers on your page:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without these headers, `SharedArrayBuffer` is `undefined` in the browser, and Emscripten's thread initialization fails at runtime — often silently or with a confusing error.

In the Vite dev server config:

```typescript
// vite.config.mts
export default defineConfig({
    server: {
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp',
        },
    },
})
```

**Proxy warning**: if you proxy the dev server through another server (nginx, a load balancer), the proxy must forward these headers. Many default proxy configurations strip custom headers. If the WASM loads but hangs when spawning threads, missing COOP/COEP headers are the most common cause.

## The Worker URL Rewrite

This is a subtle bug that takes time to track down the first time.

Emscripten's pthread implementation creates Web Workers for threading. It generates code like:

```javascript
new Worker(new URL('krag_chart_wasm.js', import.meta.url), {type: 'module'})
```

The filename `krag_chart_wasm` is the Bazel target name, hardcoded at link time. But after the `genrule` extracts and renames the output, the file is called `krag-chart.js`. The URL doesn't match.

Vite's `worker-import-meta-url` plugin processes `new Worker(new URL(...))` at build time. If the filename is wrong, the worker fails to load and threading breaks.

The fix is a `sed` rewrite in the Bazel `genrule`:

```python
genrule(
    name = "stage_dist",
    srcs = [":krag_chart_wasm"],
    outs = ["dist/krag-chart.js"],
    cmd = """
        tar -xf $(location :krag_chart_wasm) -C $(@D)/dist/
        sed -i 's/krag_chart_wasm/krag-chart/g' $(@D)/dist/krag-chart.js
    """,
)
```

The symptom when this goes wrong: the WASM module initializes (you see the ImGui window), but it hangs when trying to spawn any thread. The browser DevTools Network tab shows a 404 for the worker URL.

## Loading the WASM in React

The React frontend imports the WASM module as a local npm package:

```json
{
  "dependencies": {
    "@krag-labs/krag-chart": "file:../chart/package"
  }
}
```

Loading it lazily (the module is large — no point blocking page load):

```typescript
// Load once, keep alive for the session
let chartReady = false;

async function initChart() {
    if (chartReady) return;
    const { default: init } = await import('@krag-labs/krag-chart');
    await init();  // initializes WASM runtime, starts threads
    chartReady = true;
}
```

After `init()` returns, the C++ application is running inside the browser tab. It has its own ImGui event loop, its own WebGPU render pass, its own thread pool. From that point, JavaScript and C++ communicate through shared memory buffers and exported WASM functions.

## Vulkan vs WebGPU

The two rendering backends expose very similar APIs (they're both modern, explicit GPU APIs), but differ in what they give you:

**Vulkan** (native): full control over command buffers, render passes, memory management. Predictable frame times. No driver abstraction layer doing things behind your back. Best for production desktop performance.

**WebGPU** (WASM): a subset of GPU functionality that browsers expose. Emscripten maps your WebGPU calls to the browser's WebGPU API. Less control than Vulkan, but runs securely in a sandboxed browser environment.

For an ImGui application, this difference is mostly invisible. ImGui's rendering emits draw lists; the backend converts them to GPU commands. Whether those GPU commands go to Vulkan or WebGPU, the rendered pixels look the same.

## What You Actually Gain

Write the chart once. Fix a bug once. Add a new indicator once. Both the desktop app and the web version get the update in the same commit.

The alternative — a TypeScript/React reimplementation — guarantees divergence. The C++ version gets optimizations. The TypeScript version gets a different design. Users on different platforms see different behavior. That's the real cost of maintaining two implementations.

---

## See also

- [WebAssembly Deep Dive: C++, Emscripten, WebGPU, and the Browser's New Runtime](/languages/cpp/graphics-wasm/01-webassembly-cpp-webgpu) — WASM linear memory, COOP/COEP headers, and Emscripten flags

## Official reference

- [Dear ImGui (GitHub)](https://github.com/ocornut/imgui)
- [Bazel Platforms documentation](https://bazel.build/extending/platforms)
- [Emscripten documentation](https://emscripten.org/docs/)
