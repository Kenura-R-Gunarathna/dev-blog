---
title: "Tokio: Bridging Async Tasks and a UI Thread"
date: 2026-12-02
description: "How a desktop egui app runs a Tokio network pipeline next to a non-async render loop: a runtime on its own thread, crossbeam-channel into the UI, a supervisor that cancels everything by dropping the runtime, coalescing rapid user requests, and avoiding stale events after a restart."
tags: [rust, tokio, crossbeam, channels, concurrency, egui]
lang: rust
topic: async
---

# Tokio: Bridging Async Tasks and a UI Thread

GUI frameworks like eframe own the main thread and call your `update()` every frame — they are not async. Network code wants an async runtime. The [FlowLens chart](/projects/flowlens-chart/) joins the two with three pieces: a **runtime on a background thread**, a **channel into the UI**, and a **supervisor** that can tear the whole pipeline down and rebuild it.

```mermaid
flowchart LR
    subgraph Main["Main thread"]
        UI["eframe update()<br/>try_recv() drain"]
    end
    subgraph Sup["Supervisor thread (std)"]
        S["supervise_stream_pipeline()<br/>owns the tokio Runtime"]
    end
    subgraph RT["Tokio runtime (worker pool)"]
        P["network pipeline"] --> G["gap backfill tasks"]
        P --> OI["open-interest poller"]
        P --> Seed["heatmap seed download"]
    end
    UI -- "std::mpsc (symbol, timeframe)" --> S
    S -- "Runtime::new / shutdown_timeout" --> RT
    RT -- "crossbeam Sender<MarketEvent>" --> UI
```

---

## 1. Why Not `#[tokio::main]`?

`#[tokio::main]` turns `main` into an async function on the runtime. eframe's `run_native` must run on the main thread and blocks until the window closes — so the runtime has to live somewhere else. The chart starts a plain `std::thread`, and *that* thread creates the runtime:

```rust
fn main() -> eframe::Result<()> {
    let _ = rustls::crypto::ring::default_provider().install_default();

    let (event_sender, event_receiver) = crossbeam_channel::unbounded::<MarketEvent>();
    let (stream_change_tx, stream_change_rx) = std::sync::mpsc::channel::<(String, String)>();

    let bg_sender = event_sender.clone();
    std::thread::spawn(move || {
        supervise_stream_pipeline(bg_sender, network_config, file_config, stream_change_rx);
    });

    eframe::run_native("Live Chart", native_options, Box::new(move |cc| {
        Ok(Box::new(
            TradingApplication::with_config(app_config, event_receiver, event_sender, /* ... */)
                .with_stream_change_handler(move |symbol, tf| {
                    let _ = stream_change_tx.send((symbol.to_string(), tf.to_string()));
                }),
        ))
    }))
}
```

---

## 2. The Channel into the UI

`crossbeam_channel::unbounded` gives a multi-producer channel whose `Sender` is `Clone + Send` and works from sync *and* async code (sending never blocks on an unbounded channel):

```rust
// From any Tokio task
let _ = tx.send(MarketEvent::LiveCandleTick(candle));

// From the UI thread, every frame — never blocks
while let Ok(event) = self.event_receiver.try_recv() {
    match event { /* ... */ }
}
```

Why `crossbeam_channel` and not `tokio::sync::mpsc`?

| | `crossbeam_channel` | `tokio::sync::mpsc` |
|---|---|---|
| Receive from a non-async thread | `try_recv()` / `recv()` | `try_recv()` / `blocking_recv()` |
| Send from async code | `send()` (non-blocking if unbounded) | `send().await` / `try_send()` |
| Works on `wasm32` | Yes | Needs the Tokio runtime |
| Same type for native and web builds | ✅ | ❌ |

The last row decided it: the browser build has no Tokio at all, and JavaScript callbacks push into the very same `Sender<MarketEvent>` (see [wasm-bindgen](../wasm-bindgen/01-designing-a-js-api)).

Ignoring the send result (`let _ =`) is deliberate: if the UI has closed, the receiver is gone and there is nothing useful to do with the error.

> [!TIP]
> **Unbounded vs bounded.** Unbounded is simple, and safe here because the UI drains everything at 60 fps and the producer is throttled (1 heatmap snapshot/s). If a producer could outrun the consumer for long — e.g. the UI is minimised and not repainting — use `bounded(n)` with `try_send` and decide what to drop.

### Waking the UI

The chart calls `ctx.request_repaint()` every frame, so new events are always picked up within a frame. An app that idles should instead clone the `egui::Context` into the producer and call `ctx.request_repaint()` right after `send` — `Context` is `Send + Sync` and cheap to clone.

---

## 3. A Supervisor that Restarts Everything

When the user picks another symbol or timeframe in the UI, every task — WebSocket loop, pollers, pending backfills — must stop, and a fresh pipeline must start. Tracking `JoinHandle`s for all of them is fiddly. The chart uses a simpler, stronger tool: **one runtime per pipeline, and dropping the runtime cancels every task on it.**

```rust
fn supervise_stream_pipeline(
    event_sender: crossbeam_channel::Sender<MarketEvent>,
    initial_network: NetworkConfig,
    file_config: AppFileConfig,
    changes: std::sync::mpsc::Receiver<(String, String)>,
) {
    let start = |network: NetworkConfig, cfg: AppFileConfig| {
        let runtime = tokio::runtime::Runtime::new().expect("Failed to create Tokio runtime");
        runtime.spawn(run_binance_futures_network_pipeline(event_sender.clone(), network, cfg));
        runtime                                     // returned, so it stays alive
    };

    let mut runtime = Some(start(initial_network, file_config.clone()));

    // Blocks this (non-async) thread until the UI asks for a change
    while let Ok(mut requested) = changes.recv() {
        // Several quick picks: only the last one matters
        while let Ok(newer) = changes.try_recv() {
            requested = newer;
        }
        let (symbol, timeframe) = requested;

        // Stop the old pipeline and WAIT for it, so none of its events land after the clear
        if let Some(old) = runtime.take() {
            old.shutdown_timeout(Duration::from_secs(2));
        }
        let _ = event_sender.send(MarketEvent::ClearCandles);
        let _ = event_sender.send(MarketEvent::ClearHeatmap);
        let _ = event_sender.send(MarketEvent::ConnectionStatusMessage(format!("Switching to {symbol} {timeframe}…")));

        let mut cfg = file_config.clone();
        cfg.symbol = symbol;
        cfg.timeframe = timeframe;
        runtime = Some(start(binance_network_config(&cfg), cfg));
    }
}
```

What each piece buys you:

- **`Runtime::new()` per pipeline** — a hard boundary. `shutdown_timeout` cancels all tasks (they are dropped at their next `.await`) and waits up to 2 s for worker threads to finish.
- **Order: shutdown → clear → start.** If you cleared first, an in-flight task from the old pipeline could deliver one last `BTCUSDT` candle into the freshly cleared `ETHUSDT` chart. Waiting for shutdown before sending `ClearCandles` closes that window.
- **Coalescing with `try_recv`** — a user scrolling through a dropdown can fire five changes in a second. Draining the queue and keeping only the newest avoids five pointless restarts.
- **`std::sync::mpsc` for control** — the supervisor is a plain thread, so a blocking `recv()` is exactly right; when the UI drops its sender (app exit), `recv()` returns `Err` and the loop ends.

> [!NOTE]
> A runtime-per-restart is cheap at human speeds (a few per minute). For a server restarting thousands of task groups per second, use `tokio_util::sync::CancellationToken` or a `JoinSet` with `abort_all()` instead.

---

## 4. The Same Problem in the Browser: Generation Counters

The web build has no threads to kill. Its feed (TypeScript) protects against stale responses with a **generation number**: bump it on every change and drop any response that comes back stamped with an older one.

```ts
let generation = 0;

export async function changeTimeframe(timeframe: string) {
  const gen = ++generation;
  callbacks.onReset?.();                       // clear the chart's old series
  const count = await fetchHistory(callbacks.onRawBinaryTick, gen);
  if (gen === generation) setStatusMessage(`${count} bars loaded`);
}

async function fetchHistory(onTick, gen = generation) {
  const json = await (await fetch(`${restBaseUrl}/history?tf=${tf}`)).json();
  if (gen !== generation) return 0;            // the user moved on while this was in flight
  for (const b of json) onTick(encodeCandleWire(/* ... */));
  return json.length;
}
```

Same idea works in Rust async code when you can't cancel: carry an `Arc<AtomicU64>` generation, capture it when a task starts, and check it before sending results.

---

## 5. Host Callbacks Out of the UI

The UI announces "user picked ETHUSDT 5m" through a boxed closure registered by the host, so the library never knows *how* data is fetched:

```rust
pub type StreamChangeHandler = Box<dyn Fn(&str, &str)>;

// in TradingApplication, when the combo box changes:
if let Some(handler) = &self.stream_change_handler {
    handler(&symbol, &timeframe);
}
```

- Native: the closure sends on the `std::mpsc` channel to the supervisor (section 1).
- Web: there is no closure; the choice is written into a global slot that JavaScript polls every 300 ms via `controller.takeStreamChange()`, and the TS feed re-subscribes.

---

## Summary

| Concern | Native (Tokio) | Web (JS) |
|---|---|---|
| Where network code runs | Runtime on a background thread | Browser event loop (`fetch`, `WebSocket`) |
| Into the UI | `crossbeam Sender<MarketEvent>` | `ChartController` methods → same `Sender` |
| Restart on symbol change | Drop runtime (`shutdown_timeout`), clear, start | Generation counter, `onReset`, re-subscribe |
| Out of the UI | `StreamChangeHandler` closure → `std::mpsc` | Global slot polled by JS |
