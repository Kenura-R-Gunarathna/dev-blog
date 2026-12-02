---
title: "Extism: Getting Started & Installation"
date: 2026-12-02
description: "How to add the Extism host SDK to a Rust project, load a WebAssembly plugin from a file, call an exported function with string input/output, and where the Extism guide on this blog picks up."
tags: [rust, extism, wasm, plugins]
lang: rust
topic: wasm
---

# Extism: Getting Started & Installation

**Extism** is a framework for running WebAssembly *plugins* inside a host program. The host (here: Rust) loads a `.wasm` file and calls its exported functions with bytes or strings in and out; the plugin can be written in any language with an Extism PDK (Rust, C/C++, Go, Zig, JS, ...). It runs on the Wasmtime engine and sandboxes the plugin — no file or network access unless the host grants it.

Why you'd use it: **one implementation of some logic, many hosts.** The [FlowLens chart](/projects/flowlens-chart/) runs the backend's C++ market-rules engine, compiled once to `sf_core.wasm`, in the browser *and* inside the native Rust desktop app.

---

## 1. Add the Host Crate

```bash
cargo add extism@1
```

Extism pulls in Wasmtime, so expect a noticeably longer first build and a larger binary. It is a **native-only** dependency — keep it out of `wasm32` builds:

```toml
[target.'cfg(not(target_arch = "wasm32"))'.dependencies]
extism = "1"
```

## 2. Load a Plugin and Call It

```rust
use extism::{Manifest, Plugin, Wasm};

fn main() -> Result<(), extism::Error> {
    let manifest = Manifest::new([Wasm::file("plugin.wasm")]);
    let mut plugin = Plugin::new(&manifest, [], true)?;    // no host functions; WASI enabled

    let out: &str = plugin.call("greet", "world")?;          // &str in, &str out
    println!("{out}");
    Ok(())
}
```

`call::<I, O>` converts input and output with Extism's `ToBytes`/`FromBytes` traits; `&str`, `String`, `&[u8]`, `Vec<u8>` and JSON wrappers work out of the box.

A plugin is **stateful**: globals inside the `.wasm` survive between calls on the same `Plugin`, which is what makes the "reset → feed → query" session pattern in the next guide possible.

---

## In This Series

0. [Core Concepts](./00-core-concepts) — host, plugin and PDK, the Manifest, calling with bytes/strings/JSON, plugin state, host functions, a tiny plugin
1. [Hosting a C++ Rules Engine as a wasm Plugin](./01-hosting-wasm-plugins) — finding the module, a text event protocol, a session API, typed JSON results, graceful absence, and tests that skip when the module isn't built
