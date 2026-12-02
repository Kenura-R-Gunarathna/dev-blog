---
title: "serde: Getting Started & Installation"
date: 2026-12-02
description: "How to add serde and serde_json to a Rust project, derive Serialize/Deserialize, round-trip your first JSON value, and where the serde guide on this blog picks up."
tags: [rust, serde, json]
lang: rust
topic: serialization
---

# serde: Getting Started & Installation

**serde** is Rust's serialization framework. You derive `Serialize` / `Deserialize` on your types once; format crates (`serde_json`, `toml`, `bincode`, `rmp-serde`, ...) then read and write them. There is no reflection at runtime — the derive generates plain code at compile time, so it is fast.

---

## 1. Add the Crates

```bash
cargo add serde --features derive
cargo add serde_json
```

---

## 2. First Round-Trip

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct Candle {
    time: i64,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
}

fn main() -> Result<(), serde_json::Error> {
    let text = r#"{"time":1733097600000,"open":97000.5,"high":97100,"low":96950,"close":97080.2}"#;

    let c: Candle = serde_json::from_str(text)?;     // JSON -> struct
    println!("{c:?}");

    let back = serde_json::to_string_pretty(&c)?;     // struct -> JSON
    println!("{back}");
    Ok(())
}
```

For JSON whose shape you don't know (or don't want a struct for), use the dynamic `serde_json::Value`:

```rust
let v: serde_json::Value = serde_json::from_str(text)?;
let close = v["close"].as_f64();     // Option<f64>; indexing a missing key gives Value::Null, not a panic
```

---

## In This Series

0. [Core Concepts](./00-core-concepts) — the data model, derive, attributes, enum representations, borrowing, custom (de)serializers, other formats
1. [JSON Patterns for Real APIs](./01-json-patterns-for-real-apis) — renaming cryptic fields, numbers sent as strings, defaults for missing fields, accepting several shapes with `untagged` + `alias`, mixing typed and dynamic parsing, and config files that survive bad input
