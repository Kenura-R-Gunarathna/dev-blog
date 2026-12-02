---
title: "Extism: Core Concepts"
date: 2026-12-02
description: "The basics of Extism for beginners: host, plugin and PDK, the Manifest and its limits, creating a Plugin with or without WASI, calling functions with bytes, strings and JSON, plugin state, host functions, writing a tiny Rust plugin, error handling, performance, and when to choose Extism over wasmtime or a native library."
tags: [rust, extism, wasm, plugins, basics]
lang: rust
topic: wasm
---

# Extism: Core Concepts

## 1. Host, Plugin, PDK

```mermaid
flowchart LR
    subgraph Host["Host program (Rust, Go, Python, JS ...)"]
        SDK["Extism host SDK<br/>extism crate"]
    end
    subgraph Sandbox["Wasm sandbox (Wasmtime)"]
        P["Plugin .wasm<br/>exports functions"]
    end
    SDK -- "call(name, input bytes)" --> P
    P -- "output bytes" --> SDK
    P -. "host functions, if granted" .-> SDK
```

| Term | Meaning |
|---|---|
| **Host** | The program that loads and calls plugins, using a host SDK (`extism` crate for Rust) |
| **Plugin** | A `.wasm` module exporting functions that take bytes and return bytes |
| **PDK** | Plugin Development Kit — the library a plugin author uses (Rust, C/C++, Go, Zig, AssemblyScript, JS, ...) to read input, write output, log, and call host functions |

The contract is deliberately simple: **every call is bytes in, bytes out.** Strings and JSON are conventions on top.

---

## 2. The Manifest

A `Manifest` describes *what* to load and *what it may do*:

```rust
use extism::{Manifest, Wasm};

let manifest = Manifest::new([Wasm::file("rules.wasm")])   // or Wasm::url(..), Wasm::data(bytes)
    .with_config_key("mode", "strict")                     // key/value config the plugin can read
    .with_allowed_host("api.example.com")                  // HTTP allowlist (deny by default)
    .with_timeout(std::time::Duration::from_secs(2));      // kill runaway calls
```

Other options (names may vary slightly between 1.x releases; check the docs for your version): memory page limits, allowed filesystem paths mapped into the sandbox, and hashes to verify the module. By default a plugin has **no** network, filesystem or environment access.

---

## 3. Creating a Plugin

```rust
use extism::Plugin;

let mut plugin = Plugin::new(&manifest, [], true)?;
//                                      ^   ^ enable WASI (needed by plugins built for wasm32-wasi,
//                                      |     e.g. C/C++ with wasi-sdk, or anything using stdio)
//                                      host functions to expose (none here)
```

Creating a plugin compiles the module — the expensive part. **Create once, call many times.**

---

## 4. Calling Functions

```rust
// &str in, &str out
let out: &str = plugin.call("greet", "world")?;

// bytes
let out: Vec<u8> = plugin.call::<&[u8], Vec<u8>>("process", &input_bytes)?;

// JSON via the Json wrapper (types implement serde traits)
use extism::convert::Json;
#[derive(serde::Serialize)] struct Req { candles: Vec<f64> }
#[derive(serde::Deserialize, Debug)] struct Resp { score: f64 }

let Json(resp): Json<Resp> = plugin.call("score", Json(Req { candles: vec![1.0, 2.0] }))?;
```

The input type must implement Extism's `ToBytes`, the output `FromBytes`; strings, byte slices/vectors and `Json<T>` are provided. Borrowed outputs like `&str` point into plugin memory and are only valid until the next call.

Check whether a function exists with `plugin.function_exists("score")`.

---

## 5. State Between Calls

A plugin instance keeps its linear memory and globals between calls. That enables session-style APIs:

```rust
plugin.call::<&str, &str>("reset", "")?;
plugin.call::<&str, &str>("feed", &batch_text)?;
let report: &str = plugin.call("report", "")?;
```

It also means calls on one `Plugin` are **sequential** (`call` takes `&mut self`). For parallelism, create one plugin per thread (or a pool), or guard it with a `Mutex`.

---

## 6. Host Functions

Plugins can call back into the host for capabilities you choose to grant (a database lookup, a clock, logging). Conceptually:

1. Define a host function with the `host_fn!` macro (or `Function::new`), giving it a name, input/output types, and optional `UserData<T>` — shared state the host function can read and mutate.
2. Pass it in the functions list of `Plugin::new`.
3. The plugin declares it as an import (in the Rust PDK via `#[host_fn] extern "ExtismHost" { ... }`) and calls it like a normal function.

Keep host functions small and explicit — each is a hole in the sandbox you are deliberately opening.

---

## 7. Writing a Tiny Plugin (Rust PDK)

For completeness, the plugin side:

```toml
# plugin/Cargo.toml
[lib]
crate-type = ["cdylib"]

[dependencies]
extism-pdk = "1"
```

```rust
use extism_pdk::*;

#[plugin_fn]
pub fn greet(name: String) -> FnResult<String> {
    Ok(format!("Hello, {name}!"))
}
```

```bash
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown
# -> target/wasm32-unknown-unknown/release/plugin.wasm
```

`#[plugin_fn]` handles reading the input bytes, converting them to your argument type, and writing the output. Returning `Err` reports an error to the host.

---

## 8. Error Handling

`call` returns `Result<T, extism::Error>`. Errors come from:

- the plugin returning an error (its message is passed through),
- a **trap** (panic, out-of-bounds, `unreachable`) inside the module,
- a timeout or memory limit,
- input/output conversion (e.g. invalid JSON).

After a trap, consider the instance suspect; recreating it is the safe recovery.

---

## 9. Performance Notes

- Instantiate once; reuse the `Plugin`.
- Every call copies input and output across the boundary — **batch** work into fewer, larger calls rather than one call per item.
- Prefer compact inputs (binary or a terse text format) for hot paths; JSON is fine for occasional calls.
- Wasmtime compiles ahead of time on load, so the first `Plugin::new` is slow and later calls are near-native.

---

## 10. Extism vs Wasmtime vs a Native Library

| Option | Choose when |
|---|---|
| **Extism** | You want simple bytes-in/bytes-out plugins, PDKs in many languages, built-in sandbox config (HTTP allowlist, timeouts) and the same module usable from many host languages |
| **Wasmtime directly** | You need the full Wasm/WASI component model, custom memory sharing, fine-grained fuel/epoch control, or zero framework overhead |
| **Native library (FFI)** | The code is trusted, performance-critical, and only needs to run on platforms you can compile for |

---

## Common Mistakes

- Forgetting `true` for WASI when the module was built for WASI → missing import errors at load.
- Recreating the plugin for every call.
- Keeping a borrowed `&str` output after the next call.
- Calling per item in a tight loop instead of batching.
- Putting Extism in a `wasm32` build — it's a native host SDK; gate it with `cfg(not(target_arch = "wasm32"))`.

---

## Where This Shows Up in FlowLens

- The native chart loads the C++ rules engine as a plugin with a reset/feed/query session and a one-line-per-candle text protocol — [Hosting a C++ Rules Engine as a wasm Plugin](./01-hosting-wasm-plugins).
- How the local and backend analytics snapshots are reconciled — [Order-Flow & Market Analytics](/projects/flowlens-chart/04-order-flow-analytics).

## Next

- [Hosting a C++ Rules Engine as a wasm Plugin](./01-hosting-wasm-plugins)
