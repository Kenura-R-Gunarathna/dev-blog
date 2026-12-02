---
title: "wasm-bindgen: Getting Started & Installation"
date: 2026-12-02
description: "How to install wasm-pack, set up a Rust crate as a WebAssembly library with wasm-bindgen, export a first function and struct to JavaScript, and load it from a Vite app."
tags: [rust, wasm, wasm-bindgen, wasm-pack, javascript]
lang: rust
topic: wasm
---

# wasm-bindgen: Getting Started & Installation

**wasm-bindgen** generates the glue between Rust compiled to WebAssembly and JavaScript. You mark items with `#[wasm_bindgen]`; it produces a `.wasm` file plus a JS module (and TypeScript `.d.ts`) that converts strings, numbers, typed arrays, `Promise`s and DOM objects across the boundary. **wasm-pack** drives the whole build.

---

## 1. Install the Toolchain

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
```

## 2. Create a Library Crate

```bash
cargo new --lib hello-wasm && cd hello-wasm
cargo add wasm-bindgen
```

```toml
# Cargo.toml
[lib]
crate-type = ["cdylib", "rlib"]   # cdylib = the .wasm artifact; rlib keeps `cargo test` working
```

## 3. Export a Function and a Struct

```rust
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn add(a: f64, b: f64) -> f64 {
    a + b
}

#[wasm_bindgen]
pub struct Counter {
    value: u32,                       // private fields stay in wasm memory
}

#[wasm_bindgen]
impl Counter {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Counter { Counter { value: 0 } }

    #[wasm_bindgen(js_name = incrementBy)]   // camelCase name on the JS side
    pub fn increment_by(&mut self, n: u32) -> u32 {
        self.value += n;
        self.value
    }
}
```

## 4. Build and Use It

```bash
wasm-pack build --target web --out-dir pkg
```

```ts
import init, { add, Counter } from './pkg/hello_wasm.js';

await init();                 // fetches and instantiates the .wasm
console.log(add(2, 3));       // 5
const c = new Counter();
c.incrementBy(5);
c.free();                     // release the Rust-side memory
```

With Vite, add `vite-plugin-wasm` (and `vite-plugin-top-level-await` for older targets) so `.wasm` imports resolve.

> [!NOTE]
> `--target web` emits a plain ES module you initialise yourself (`await init()`), which works with any bundler or none. `--target bundler` assumes the bundler handles wasm imports natively.

---

## In This Series

0. [Core Concepts](./00-core-concepts) — what crosses the boundary, importing JS, js-sys/web-sys, closures, async, errors, memory, wasm-pack targets, size
1. [Designing a JavaScript API for a Rust/wasm Module](./01-designing-a-js-api) — a controller handle instead of free functions, a binary wire format, typed arrays, reading state back out, and lifecycle/cleanup
- See also: [eframe on the Web](../egui/04-eframe-on-the-web) for running a full egui app in a canvas
