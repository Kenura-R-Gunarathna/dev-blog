---
title: "Cargo: Dependencies, Features & Workspaces"
date: 2026-12-02
description: "Everything in Cargo.toml you meet in a real project: semantic versioning of dependencies, features and default-features, target-specific dependencies, dev-dependencies, profiles, build.rs, Cargo.lock, workspaces, and the cargo commands you use daily."
tags: [rust, basics, cargo, dependencies, features, workspaces]
lang: rust
topic: fundamentals
---

# Cargo: Dependencies, Features & Workspaces

---

## 1. Anatomy of `Cargo.toml`

```toml
[package]
name = "chart"
version = "0.1.0"
edition = "2024"            # language edition: syntax/lint defaults, not the compiler version

[lib]
crate-type = ["cdylib", "rlib"]

[[bin]]
name = "chart"
path = "src/main.rs"

[dependencies]
egui = "0.30"
serde = { version = "1.0", features = ["derive"] }
crossbeam-channel = "0.5"

[dev-dependencies]          # only for tests, examples, benches
approx = "0.5"

[target.'cfg(not(target_arch = "wasm32"))'.dependencies]
tokio = { version = "1", features = ["rt-multi-thread", "macros", "time"] }

[target.'cfg(target_arch = "wasm32")'.dependencies]
wasm-bindgen = "0.2"

[profile.release]
opt-level = 3
lto = true
```

---

## 2. Version Requirements

Cargo uses semantic versioning, and a bare version means **"compatible with"** (caret):

| Written | Accepts |
|---|---|
| `"1.0"` / `"^1.0"` | `>=1.0.0, <2.0.0` |
| `"0.30"` | `>=0.30.0, <0.31.0` — for 0.x, the minor number is the breaking one |
| `"~1.2"` | `>=1.2.0, <1.3.0` |
| `"=0.30.1"` | exactly that |
| `">=1.2, <1.5"` | a range |

`Cargo.lock` records the exact versions resolved. **Commit it for applications** (reproducible builds); for libraries it's optional.

```bash
cargo add serde --features derive     # edits Cargo.toml for you
cargo add tokio@1 -F rt-multi-thread,macros
cargo update                          # move to newest compatible versions (rewrites Cargo.lock)
cargo update -p egui                  # just one crate
cargo tree                            # dependency graph
cargo tree -i zstd-sys                # who pulls this in?
```

---

## 3. Features

Features are **compile-time switches** a crate exposes for optional code and dependencies.

```toml
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "json"] }
```

- `default-features = false` drops the crate's defaults (here: OpenSSL-based TLS), then you add exactly what you need.
- Features are **additive and unified**: if two crates in your graph enable different features of the same dependency, it is built once with the union of both.

Defining your own:

```toml
[features]
default = ["native"]
native = ["dep:tokio"]       # enabling `native` also enables the optional tokio dependency
heatmap-seed = ["dep:parquet", "dep:zstd"]

[dependencies]
tokio = { version = "1", optional = true }
parquet = { version = "60", optional = true, default-features = false }
zstd = { version = "0.14", optional = true }
```

```rust
#[cfg(feature = "heatmap-seed")]
async fn fetch_orderbook_seed() { /* ... */ }
```

```bash
cargo build --no-default-features --features heatmap-seed
```

---

## 4. Target-Specific Dependencies and `cfg`

When code must compile for different platforms, gate **both** the dependency and the code:

```toml
[target.'cfg(not(target_arch = "wasm32"))'.dependencies]
zstd = "0.14.0"      # C code: does not build for wasm32-unknown-unknown
extism = "1"         # Wasmtime host: native only
```

```rust
#[cfg(not(target_arch = "wasm32"))]
pub mod rules_host;

#[cfg(target_arch = "wasm32")]
console_error_panic_hook::set_once();
```

Common `cfg` keys: `target_arch`, `target_os` (`"linux"`, `"macos"`, `"windows"`), `target_family` (`"unix"`, `"wasm"`), `debug_assertions`, `test`, `feature = "..."`. Combine with `all(...)`, `any(...)`, `not(...)`.

---

## 5. Profiles

```toml
[profile.dev]
opt-level = 1                 # a little optimisation keeps debug builds of GUI/maths code usable

[profile.dev.package."*"]
opt-level = 3                 # optimise dependencies fully even in dev (they rarely change)

[profile.release]
lto = "thin"
codegen-units = 1
strip = true

[profile.release.package.chart]   # example: smaller wasm
opt-level = "z"
```

> [!TIP]
> Heavy numeric or rendering code can be 10–50× slower in a debug build. FlowLens notes that one structure-lab loop takes "tens [of ms] in a debug build"; the `[profile.dev.package."*"]` trick makes dependencies like egui fast without slowing your own compile loop.

---

## 6. `build.rs` and `.cargo/config.toml`

- `build.rs` runs **before** compiling the crate: generate code, compile C/C++ (`cc` crate), set `cargo:rustc-cfg=...`. FlowLens's is intentionally empty (`fn main() {}`) — its C++ now arrives as a separate wasm module instead.
- `.cargo/config.toml` holds per-project build settings, e.g. linker flags for one target:

```toml
[target.wasm32-unknown-unknown]
rustflags = ["-C", "link-arg=-zstack-size=16777216"]
```

---

## 7. Workspaces

Several related packages sharing one `Cargo.lock` and `target/` directory:

```toml
# Cargo.toml at the repository root
[workspace]
members = ["apps/chart", "crates/rules", "tools/*"]
resolver = "3"

[workspace.dependencies]          # declare versions once
serde = { version = "1.0", features = ["derive"] }
egui = "0.30"
```

```toml
# apps/chart/Cargo.toml
[dependencies]
serde = { workspace = true }
egui.workspace = true
```

```bash
cargo build -p chart           # one member
cargo test --workspace         # all members
```

---

## 8. Daily Commands

```bash
cargo check                     # type-check only: the fastest feedback loop
cargo build / cargo build --release
cargo run -- --some-arg         # args after `--` go to your program
cargo run --bin chart
cargo test [name-filter]
cargo fmt                       # rustfmt
cargo clippy -- -D warnings     # lints
cargo doc --open                # docs for your crate and all dependencies
cargo build --target wasm32-unknown-unknown
cargo clean
```

`env!("CARGO_MANIFEST_DIR")` gives the package folder at compile time — use it to find files relative to the crate regardless of where the binary is run from.

## Common Mistakes

- Enabling a feature on the wrong crate (features belong to the dependency that defines them).
- Assuming `default-features = false` on your crate affects a dependency that *another* crate also uses with defaults (feature unification will turn them back on).
- Forgetting the target-specific dependency table and getting C-compiler errors in the wasm build.
- Not committing `Cargo.lock` for an application.

## Next

- [Threads & Channels](../concurrency/01-threads-and-channels)
