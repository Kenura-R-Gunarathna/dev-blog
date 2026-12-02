---
title: "Rust: Toolchain Setup & Installation"
date: 2026-12-02
description: "How to install Rust with rustup on macOS, Linux, and Windows, manage crates with cargo, and configure clippy and rustfmt."
tags: [rust, setup]
lang: rust
topic: setup
---

# Rust: Toolchain Setup & Installation

Rust ships with **`rustup`** (toolchain manager) and **`cargo`** (build system, package manager, test runner, and doc generator in one).

---

## Install Rust by OS

::: code-group

```bash [macOS / Linux]
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```

```powershell [Windows (winget)]
winget install Rustlang.Rustup
```

:::

### Daily Cargo Commands

```bash
cargo new my-app && cd my-app   # scaffold binary crate
cargo add serde --features derive
cargo run                       # build + run (debug)
cargo run --release             # optimized build
cargo test                      # run unit & integration tests
cargo clippy                    # idiomatic linter
cargo fmt                       # auto-format
```

---

## In This Section

- [Rust Basics](./basics/) — quick references plus 14 detailed topic folders (program structure, variables, strings, loops, ownership, structs/enums, errors, traits, collections, smart pointers, modules & Cargo, concurrency, testing)
- [Rust Advanced](./advanced/) — advanced traits, lifetimes & variance, macros, unsafe & FFI, async internals, memory layout, performance, type-driven design, atomics, no_std
- [Rust Patterns from a Real Codebase](./basics/01-patterns-from-a-real-codebase) · [Testing & Parity Fixtures](./basics/02-testing-and-parity-fixtures)
- [egui & eframe](./egui/) — Immediate-mode GUI (native + WASM)
- [Extism](./extism/) — WebAssembly plugin host & PDK
- [Serde](./serde/) — Zero-copy serialization & deserialization
- [Tokio & WebSockets](./tokio/) — Async runtime, channels, and networking
- [wasm-bindgen](./wasm-bindgen/) — Rust ↔ JavaScript interop in WebAssembly
- [Rust Production APIs (Axum, SQLx, `cargo-chef` & Azure)](/topics/backend-apis/03-axum-production-api)
