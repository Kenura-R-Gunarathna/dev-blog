---
title: "Tokio & WebSockets: Getting Started & Installation"
date: 2026-12-02
description: "How to add Tokio, tokio-tungstenite, reqwest and rustls to a Rust project, open a first WebSocket connection with TLS, and where the Tokio guides on this blog pick up."
tags: [rust, tokio, async, websocket, reqwest]
lang: rust
topic: async
---

# Tokio & WebSockets: Getting Started & Installation

**Tokio** is Rust's most widely used async runtime: a scheduler that runs `async` tasks on a thread pool, plus timers, I/O and synchronisation primitives. The guides here pair it with:

| Crate | Role |
|---|---|
| `tokio` | Runtime, `spawn`, `time::sleep`, `time::timeout` |
| `tokio-tungstenite` | WebSocket client/server on top of Tokio |
| `futures-util` | `StreamExt::next()` / `SinkExt::send()` for the socket |
| `reqwest` | Async HTTP client for REST backfills |
| `rustls` | Pure-Rust TLS (no OpenSSL to install) |
| `crossbeam-channel` | Fast channel from async tasks to a non-async UI thread |

---

## 1. Add the Crates

```bash
cargo add tokio --features rt-multi-thread,macros,time
cargo add tokio-tungstenite --features rustls-tls-native-roots
cargo add futures-util
cargo add reqwest --no-default-features --features rustls-tls,json
cargo add rustls --features ring
cargo add serde --features derive
cargo add serde_json crossbeam-channel
```

`--no-default-features` on `reqwest` drops its default native-TLS (OpenSSL) backend so the whole binary uses rustls.

> [!WARNING]
> **rustls 0.23+ needs a crypto provider.** If more than one is compiled in (or none is chosen), the first TLS handshake panics with *"no process-level CryptoProvider available"*. Install one explicitly at the top of `main`:
> ```rust
> let _ = rustls::crypto::ring::default_provider().install_default();
> ```

---

## 2. A First WebSocket Client

```rust
use futures_util::{SinkExt, StreamExt};
use tokio_tungstenite::{connect_async, tungstenite::Message};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let _ = rustls::crypto::ring::default_provider().install_default();

    let url = "wss://fstream.binance.com/market/stream?streams=btcusdt@kline_1m";
    let (mut ws, _response) = connect_async(url).await?;

    while let Some(msg) = ws.next().await {
        match msg? {
            Message::Text(text) => println!("{text}"),
            Message::Ping(p) => ws.send(Message::Pong(p)).await?,   // keep the server happy
            Message::Close(_) => break,
            _ => {}
        }
    }
    Ok(())
}
```

```bash
cargo run
```

This works until the network hiccups — then it either exits or, worse, hangs forever. The first guide fixes both.

---

## In This Series

0. [Async Rust Basics](./00-async-basics) — futures, async/await, runtimes, tasks, join!/select!, timers, channels, Mutex choice, spawn_blocking
1. [A Resilient Reconnecting WebSocket Pipeline](./01-resilient-websocket-pipeline) — REST backfill then live stream, idle timeouts for half-open sockets, reconnect loops, gap backfill with detached tasks, polling REST-only data, and decoding Parquet/zstd downloads
2. [Bridging Async Tasks and a UI Thread](./02-bridging-async-and-ui-threads) — Tokio on a background thread, `crossbeam-channel` into egui, a supervisor that restarts the whole pipeline when the user switches symbol
