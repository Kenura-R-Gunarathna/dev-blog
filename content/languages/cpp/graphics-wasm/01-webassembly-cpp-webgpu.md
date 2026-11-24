---
title: "WebAssembly Deep Dive: C++, Emscripten, WebGPU, and the Browser's New Runtime"
date: 2026-05-03
description: "Everything you need to know about WebAssembly — what it is, how C++ compiles to it with Emscripten, how WebGPU gives it GPU access in the browser, and how it compares to JavaScript and native binaries."
tags: [wasm, cpp, webgpu, emscripten, tools, architecture]
lang: cpp
topic: graphics-wasm
---

# WebAssembly Deep Dive: C++, Emscripten, WebGPU, and the Browser's New Runtime

## What Is WebAssembly?

WebAssembly (WASM) is a binary instruction format that runs in the browser at near-native speed. It's not JavaScript, not a plugin, and not a virtual machine in the traditional sense. It's a compact binary format that browsers can parse and execute much faster than JavaScript.

Think of it this way: JavaScript is text that the browser interprets at runtime. WebAssembly is pre-compiled binary — closer to what your CPU actually executes. The browser still sandboxes it (it can't access files or the OS directly), but within the browser sandbox, WASM code runs fast.

The most important thing WASM enables: **write in any language, run in the browser**. C++, Rust, Go, C — if a compiler can target WASM, that code runs in any modern browser without plugins.

## How C++ Becomes WebAssembly: Emscripten

Emscripten is the toolchain that compiles C++ to WebAssembly. Instead of GCC or Clang producing native machine code, Emscripten's `emcc` compiler produces a `.wasm` binary and a JavaScript loader.

The output is a pair of files:
- `app.wasm` — the compiled binary in WebAssembly format
- `app.js` — JavaScript glue code that loads the WASM, sets up the memory, and bridges browser APIs

### Compiling Hello World

```bash
# Install Emscripten
git clone https://github.com/emscripten-core/emsdk.git
cd emsdk && ./emsdk install latest && ./emsdk activate latest
source ./emsdk_env.sh

# Compile
emcc hello.cpp -o hello.html
# → produces hello.html, hello.js, hello.wasm
```

The `hello.html` is a test page. Open it in a browser and the C++ runs. That's all it takes for simple programs.

### Compiling a Real Application

```bash
emcc \
  src/main.cpp src/chart.cpp src/renderer.cpp \
  -I include/ \
  -O3 \                          # optimize for size+speed
  -sSINGLE_FILE=1 \              # embed WASM as base64 in JS (one file output)
  -sEXPORT_ES6=1 \               # emit ES module (importable by Vite)
  -pthread \                     # enable threading via SharedArrayBuffer
  -sUSE_WEBGPU=1 \               # enable WebGPU bindings
  -sINITIAL_MEMORY=67108864 \    # 64MB starting heap
  -o dist/app.js
```

Key flags explained:

**`-sSINGLE_FILE=1`** — By default you get `app.js` + `app.wasm` as two separate files. `SINGLE_FILE` base64-encodes the WASM into the JS file. One file, no CORS issues, simpler deployment. Costs ~33% larger file size.

**`-sEXPORT_ES6=1`** — Emit an ES module instead of a legacy script. Lets modern bundlers (Vite, webpack) import it with `import init from './app.js'`.

**`-pthread`** — Enable Web Workers-based threading. Requires `SharedArrayBuffer`, which requires cross-origin isolation headers (explained below).

**`-O3`** — Full optimization. WASM compiled at -O3 can be 2–5× faster than -O0. Always use for production.

## Memory Model: The WASM Heap

C++ programs use dynamic memory (`malloc`, `new`). In a native binary, this goes to the OS heap. In WASM, it goes to a **linear memory** — a contiguous `ArrayBuffer` shared between the WASM module and JavaScript.

```cpp
// C++ side
int* data = new int[1000];   // allocates in WASM linear memory
data[0] = 42;
```

```javascript
// JavaScript can read the same memory
const wasmMemory = instance.exports.memory;
const view = new Int32Array(wasmMemory.buffer);
console.log(view[ptr / 4]);  // ptr is the C++ pointer value
```

This shared memory is what enables zero-copy data transfer between JavaScript and WASM — pass a pointer, not a copy. For a trading chart receiving large trade arrays, this matters.

The initial memory size is set at compile time (`-sINITIAL_MEMORY`). You can allow it to grow with `-sALLOW_MEMORY_GROWTH=1`, but memory growth is slower than pre-allocating.

## Threading: SharedArrayBuffer and COOP/COEP

WASM threads use Web Workers. Multiple C++ threads each get a Web Worker, and they share memory via `SharedArrayBuffer`. This is how `std::thread`, OpenMP, and other threading APIs work in WASM.

The catch: browsers disabled `SharedArrayBuffer` in 2018 after the Spectre vulnerability. It was re-enabled in 2020, but only for **cross-origin isolated** pages — pages served with two specific HTTP headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

These headers tell the browser the page can't communicate with other origins in a way that would enable timing attacks. Without them, `SharedArrayBuffer` is `undefined` and any multithreaded WASM code fails to initialize.

For development (Vite):
```typescript
// vite.config.ts
export default {
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
}
```

For production, your CDN or server must set these headers. Cloudflare Workers can do it easily; static S3 hosting cannot.

## WebGPU: GPU Access from WASM

WebGPU is the browser's modern GPU API — replacing WebGL with an API similar to Vulkan/Metal/D3D12. It gives you:
- Compute shaders (GPU-parallel computation, not just rendering)
- Explicit command buffers and render passes
- Better performance and less driver overhead than WebGL

Emscripten maps your WebGPU C++ code to the browser's WebGPU API automatically when you link with `-sUSE_WEBGPU=1`:

```cpp
// This C++ code runs on WebGPU in the browser
WGPUDevice device = /* ... get device from browser ... */;

WGPURenderPassDescriptor renderPass = {};
renderPass.colorAttachmentCount = 1;
// ... setup ...

WGPUCommandEncoder encoder = wgpuDeviceCreateCommandEncoder(device, nullptr);
WGPURenderPassEncoder pass = wgpuCommandEncoderBeginRenderPass(encoder, &renderPass);

// Draw ImGui (or any geometry)
wgpuRenderPassEncoderDraw(pass, vertexCount, 1, 0, 0);

wgpuRenderPassEncoderEnd(pass);
WGPUCommandBuffer cmd = wgpuCommandEncoderFinish(encoder, nullptr);
wgpuQueueSubmit(queue, 1, &cmd);
```

The same API also works on native (using `wgpu-native` or Dawn). This enables a single rendering backend for both browser (WebGPU via Emscripten) and desktop (WebGPU native).

## WebGPU vs WebGL

| | WebGL | WebGPU |
|---|---|---|
| API style | OpenGL-like (implicit state machine) | Vulkan-like (explicit, modern) |
| Compute shaders | No (via extensions only) | Yes (first-class) |
| Multi-threading | Very limited | Supported |
| Performance overhead | Higher (driver does more work) | Lower (you control more) |
| Browser support | Universal | Chrome, Firefox (2024+), Safari (partial) |
| Learning curve | Lower | Higher |

For a trading chart where you want compute shaders (GPU-accelerated candle aggregation, heatmaps) and good performance, WebGPU is the right choice for new projects. For maximum browser compatibility today, WebGL is still safer.

## WASM vs JavaScript: When WASM Wins

WASM isn't always faster than JavaScript. Modern JS engines (V8, SpiderMonkey) are heavily optimized and JIT-compile JavaScript to machine code. For many workloads they're comparable.

WASM wins when:

**1. Compute-heavy algorithms** — Image processing, physics simulation, signal processing, financial calculations. WASM's ahead-of-time compilation is consistently faster than JIT for CPU-bound work.

**2. Existing C/C++/Rust codebase** — Port an existing high-performance library to the browser without rewriting it.

**3. Predictable performance** — JIT compilation can cause latency spikes (GC pauses, re-JIT). WASM execution is more deterministic. Important for real-time rendering.

**4. Memory control** — WASM gives you manual memory management. No garbage collector pauses. Critical for latency-sensitive applications.

JavaScript wins when:
- DOM manipulation (WASM can't touch the DOM directly)
- Small, simple logic
- Rapid iteration (JS reloads instantly, WASM requires recompilation)
- First load size matters (JS can be smaller and tree-shaken)

## WASM vs Native Binary

| | Native Binary | WebAssembly |
|---|---|---|
| Performance | 100% (baseline) | ~70-90% typical |
| Distribution | OS-specific, install required | URL, any browser |
| Sandboxing | OS-level | Browser sandbox (no file/OS access) |
| Memory | Full OS heap | Linear buffer (limited) |
| Threading | Full POSIX threads | Web Workers + SharedArrayBuffer |
| GPU | Direct Vulkan/Metal/D3D12 | WebGPU (subset) |
| Startup time | Instant | WASM parse + compile (~50ms-2s) |
| Debug experience | Full debugger | Source maps, limited |

WASM is roughly 10-30% slower than native for compute-heavy code, faster for memory-constrained scenarios (compact linear memory). For a trading chart, 70-90% of native performance in a browser tab is excellent — it enables the chart to run anywhere without installation.

## Practical: Loading WASM in a React App

```typescript
// Load lazily — WASM is large, don't block initial render
let initialized = false;

export async function initWasm() {
  if (initialized) return;
  
  // Dynamic import — Vite/webpack bundle it separately
  const { default: init } = await import('./dist/krag-chart.js');
  await init();  // initializes WASM runtime, allocates heap, starts threads
  
  initialized = true;
}

// React component
function ChartContainer() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initWasm().then(() => setReady(true));
  }, []);

  if (!ready) return <div>Loading chart engine...</div>;
  return <canvas id="chart-canvas" />;  // WASM renders here
}
```

The WASM module receives a `<canvas>` element and takes over rendering. From that point, all GPU commands come from C++ via WebGPU, not from JavaScript. JavaScript's job is just to pass trade data to the WASM module and handle UI events outside the canvas.

## The WASM Build Pipeline Summary

```
C++ source files
    │
    ▼
emcc (Emscripten compiler)
    │ -O3 -sSINGLE_FILE -sEXPORT_ES6 -pthread -sUSE_WEBGPU
    ▼
krag-chart.js  (base64 WASM + JS glue + thread worker)
    │
    ▼
Vite bundler  (imports as ES module, handles worker URL)
    │
    ▼
Browser bundle
    │
    ▼
Browser executes WASM → WebGPU renders → trading chart
```

Each stage has its own failure modes (worker URL mismatch, missing COOP/COEP headers, wrong memory size). Understanding the full pipeline makes debugging much faster when things go wrong.

---

## See also

- [One C++ App, Two Targets: ImGui on Vulkan and WebAssembly](/languages/cpp/graphics-wasm/02-imgui-wasm-vulkan) — building a single C++ ImGui app for both desktop Vulkan and browser WebAssembly

## Official reference

- [Emscripten documentation](https://emscripten.org/docs/)
- [WebGPU specification (W3C)](https://www.w3.org/TR/webgpu/)
- [WebAssembly specification](https://webassembly.github.io/spec/core/)
