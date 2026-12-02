---
title: "02. The Live Data Pipeline"
date: 2026-12-02
description: "How market data reaches the FlowLens chart: the native Binance Futures pipeline (REST backfill, combined WebSocket, half-open socket timeouts, gap backfill, live L2 order book, open-interest polling, CryptoHFTData Parquet seed), the restart supervisor, and the web feed's binary frames from the FlowLens server."
tags: [rust, tokio, websocket, binance, order-book, parquet, pipeline]
lang: rust
topic: gui
project: flowlens-chart
---

# 02. The Live Data Pipeline

The chart has two data feeds that produce the same `MarketEvent`s:

| | Native (`src/main.rs`) | Web (`src_web/feed.ts`) |
|---|---|---|
| Source | Binance Futures directly | FlowLens C++ `trading_server` |
| Transport | `reqwest` + `tokio-tungstenite` (JSON) | `fetch` + `WebSocket` (binary frames) |
| Into the chart | `crossbeam Sender<MarketEvent>` | `ChartController` methods |
| Status | Marked `TEMPORARY[binance-direct]` — to be pointed at the FlowLens backend later | Production path |

This page walks the native pipeline in full and then the web feed. The general Tokio techniques are taught in [Tokio & WebSockets](/languages/rust/tokio/).

---

## 1. Startup (Native)

```rust
fn main() -> eframe::Result<()> {
    // Load the repo-root .env (shared with the C++ server), resolved at compile time from the manifest dir
    let _ = dotenvy::from_path(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../.env"));
    // rustls 0.23+: pick the crypto provider explicitly
    let _ = rustls::crypto::ring::default_provider().install_default();
    load_locale();                                           // public/locales/en.json, optional

    let (event_sender, event_receiver) = crossbeam_channel::unbounded::<MarketEvent>();
    let file_config = load_app_config();                     // public/config.json, defaults on error
    let network_config = binance_network_config(&file_config);

    let (stream_change_tx, stream_change_rx) = std::sync::mpsc::channel::<(String, String)>();
    let bg_sender = event_sender.clone();
    std::thread::spawn(move || supervise_stream_pipeline(bg_sender, network_config, file_config, stream_change_rx));

    eframe::run_native(/* ... TradingApplication ... .with_stream_change_handler(..) */)
}
```

`dotenvy::from_path` never overrides variables already exported in the shell, so `.env` is a convenience, not a requirement.

The WebSocket URL is assembled from config so a change of symbol changes the subscription:

```rust
fn binance_network_config(cfg: &AppFileConfig) -> NetworkConfig {
    let s = cfg.symbol.to_lowercase();
    NetworkConfig {
        symbol: cfg.symbol.clone(),
        timeframe: cfg.timeframe.clone(),
        // 1m klines, aggregate trades (footprint) and full-depth 100ms L2 diffs on one socket
        ws_endpoint_url: format!("{}?streams={s}@kline_{}/{s}@aggTrade/{s}@depth@100ms", cfg.ws_base_url, cfg.timeframe),
    }
}
```

---

## 2. The Pipeline, Step by Step

```mermaid
flowchart TB
    S0["spawn: open-interest feed<br/>(history once, then poll every 5 s)"]
    S0b["spawn: CryptoHFTData seed<br/>(only if CRYPTOHFTDATA_API_KEY is set)"]
    S1["REST depth snapshot (1000 levels)<br/>→ seed LiveOrderBook → first HeatmapAddSnapshot"]
    S2["REST klines (1,500 bars) → HistoricalCandleBatch"]
    S3{"connect_async(combined stream)"}
    S4["read loop with 30 s idle timeout"]
    K["@kline → LiveCandleTick<br/>gap? spawn backfill_gap<br/>closed? heatmap snapshot"]
    T["@aggTrade → FootprintAddTrade(usize::MAX)"]
    D["@depth → update book<br/>≥1 s since last? HeatmapAddSnapshot"]
    R["sleep 2 s, reconnect"]
    S0 --> S1
    S0b --> S1
    S1 --> S2 --> S3
    S3 -->|ok| S4
    S3 -->|err| R
    S4 --> K & T & D
    S4 -->|timeout / Close / Err| R --> S3
```

### Step 0 — side tasks

Open interest has no WebSocket stream, so it gets its own task: one history request (Binance has no 1m OI history; a 1m chart is backfilled with 5m points), then a 5 s poll of `/fapi/v1/openInterest` and `/fapi/v1/premiumIndex` (for the mark price, to convert contracts to USD). Each reading is snapped to the current candle's open time: `time_ms / step_ms * step_ms`.

### Step 1 — seed the order book

A 1,000-level REST snapshot fills the `LiveOrderBook` (`BTreeMap<i64, f64>` per side, prices scaled by 1e8 because `f64` isn't `Ord`). From then on, every `@depth@100ms` diff updates it.

### Step 2 — history

1,500 klines (Binance's per-request maximum — the market-structure zones need roughly 650 bars of warm-up on 1m). Each row's index 9, the **taker-buy base volume**, is kept: it is the real aggressive-buy volume, not an estimate.

### Step 3/4 — the live loop

Three message kinds share one socket, dispatched by stream name. The loop is wrapped in two guards:

- **`tokio::time::timeout(30 s, ws.next())`** — catches half-open TCP connections (sleep/wake, VPN switch, NAT timeout) where neither `Close` nor `Err` would ever arrive. Without it the chart froze on its last candle with no error.
- **An outer reconnect loop** with a 2 s pause; `Ping` frames are answered with `Pong`.

Three fallbacks also handle *single*-stream message shapes (`{"k": ...}`, `{"e": "aggTrade"}`, `{"e": "depthUpdate"}`), so the same code works if the URL is switched to a non-combined endpoint.

---

## 3. Gap Backfill

If a live kline's open time is more than `live_gap_threshold_ms` (120 s) after the previous one, the pipeline spawns `backfill_gap` — a REST fetch of the missing range with a 30 s timeout (reqwest has no default timeout) — so the read loop never waits on HTTP. This ports the C++ server's own `backfillGaps` technique.

> [!WARNING]
> **Open issue found while writing this up.** The backfilled candles are sent as `LiveCandleTick`s, but that handler only *replaces the newest candle* or *appends a newer one*. The live candle that revealed the gap is forwarded immediately after the spawn, so by the time the backfill returns, all its candles are older than the newest and are dropped. Fixing it needs an insert-by-time path on the receiving side (or forwarding the live candle only after the backfill). The same handler also only accepts kline streams ending in `@kline_1m`, so a native timeframe switch to 5m loses live candles.

---

## 4. Order-Book Snapshots for the Heatmap

The UI doesn't need 10 full books per second. `LiveOrderBook::build_snapshot` reduces a book to what the heatmap draws:

```rust
pub fn build_snapshot(&self, ts: u64, bin_usd: f64, window_pct: f64) -> Option<HeatmapSnapshot> {
    let mid = self.mid_price()?;
    let (lo, hi) = (mid * (1.0 - window_pct), mid * (1.0 + window_pct));   // ±3 % of mid
    let mut bin_map: BTreeMap<i64, f64> = BTreeMap::new();
    let mut add = |p: f64, q: f64| {
        if p >= lo && p <= hi && q > 0.0 {
            *bin_map.entry((p / bin_usd).round() as i64).or_insert(0.0) += p * q;   // USD notional
        }
    };
    for (&k, &q) in &self.bids { add(Self::key_price(k), q); }
    for (&k, &q) in &self.asks { add(Self::key_price(k), q); }
    let bins = bin_map.into_iter()
        .map(|(b, notional)| HeatmapBin { price: b as f64 * bin_usd + bin_usd * 0.5, notional })  // bucket centre
        .collect();
    Some(HeatmapSnapshot { ts, mid, bins })
}
```

Snapshots are emitted at most once a second from depth diffs, and once per closed candle.

---

## 5. Cold-Start Heatmap Seed (Parquet over HTTP)

A live heatmap starts empty. If `CRYPTOHFTDATA_API_KEY` is set, a background task downloads the last complete UTC hour of BTCUSDT order-book ticks and replays them:

1. Build the path `binance_futures/<YYYY-MM-DD>/<HH>/BTCUSDT_orderbook.parquet` for *now − 1 h*.
2. Download; if the body doesn't start with `PAR1`, it's zstd-wrapped — `zstd::stream::decode_all`.
3. Read rows with `parquet::file::reader::SerializedFileReader`; prices and quantities are **decimal strings** in this dataset (exact precision), so `Field::Str` is parsed alongside `Field::Double`.
4. Sort ticks by time and replay them into a book, sampling one snapshot per minute (`build_heatmap_snapshots_from_ticks`). Sampling waits until the book has both sides, so a one-sided start doesn't waste a slot.
5. Send `LoadHeatmapHistory(snapshots)`.

Nothing is cached on disk; every start fetches fresh. A known data gap: the vendor publishes each hour's file some minutes after the hour ends, so starting shortly after an hour boundary can 404 — the heatmap then just starts empty.

`zstd` and `parquet` are native-only dependencies (zstd's C code doesn't build for `wasm32-unknown-unknown`).

---

## 6. Switching Symbol or Timeframe

The Inspector's stream selector (BTC/ETH/SOL/BNB/XRP × 1m…1h) calls the host's `StreamChangeHandler`. Natively that sends `(symbol, timeframe)` to the supervisor thread, which:

1. drains any queued requests and keeps only the newest,
2. `shutdown_timeout(2 s)` on the old Tokio runtime — cancelling *every* task (socket, pollers, pending backfills) at once,
3. sends `ClearCandles` + `ClearHeatmap` (only after the old tasks are gone, so no stale `BTCUSDT` candle lands on the new `ETHUSDT` chart),
4. starts a fresh runtime with the new config.

Full walkthrough: [Bridging Async Tasks and a UI Thread](/languages/rust/tokio/02-bridging-async-and-ui-threads#3-a-supervisor-that-restarts-everything).

---

## 7. The Web Feed (`feed.ts`)

The browser build talks to FlowLens's own server, not Binance:

```mermaid
sequenceDiagram
    participant F as feed.ts
    participant S as trading_server
    participant C as ChartController (wasm)
    F->>F: loadConfig() + loadLocale() + resolveAuthToken()
    F->>S: GET /api/history?tf=1m&limit=1500
    F->>C: push_binary_tick(32-byte candle) × N
    F->>S: GET /api/depth/snapshot
    F->>C: heatmapAddSnapshot(ts, mid, Float64Array, Float64Array)
    F->>S: GET /api/open-interest + poll /open-interest/now every 5 s
    F->>S: WebSocket (?token=JWT), subscribe chart/BTCUSDT/<tf>, depth/BTCUSDT
    loop binary frames
        S-->>F: 18 B trade | n×25 B depth | 33 B tagged candle
        F->>C: footprintAddTrade | heatmapAddSnapshot | push_binary_tick
    end
```

Frame kinds are told apart **by byte length**, matching the C++ `shared_types.h` structs:

| Length | Meaning | Decoded as |
|---|---|---|
| 18 | one trade | price `f32` @9, qty `f32` @13, is-buyer-maker `u8` @17 |
| 25 × n | depth diffs (one, or a coalesced batch) | side `u8` @8, price `f64` @9, qty `f64` @17 per record |
| 33 | candle + timeframe tag | 32-byte candle + tag `u8` @32 (only the configured timeframe is forwarded) |

The 33-byte candle is the chart's 32-byte wire format plus a tag, so the feed re-encodes it with `encodeCandleWire` and hands it straight to `push_binary_tick`.

Robustness on the web side:

- **Auth:** a configured `authToken` wins; otherwise `POST /auth/login` with configured credentials; neither means an unauthenticated server.
- **Reconnect:** `onclose` → 2 s → `connectLiveStream`; `onerror` → `close()` so the same path runs.
- **Timeframe changes** bump a `generation` counter; any history/OI response stamped with an older generation is dropped. The WS subscription is moved with `unsubscribe`/`subscribe` messages, `1m` being always streamed.
- **Depth:** the browser keeps its own `Map<price, qty>` book from the diffs and emits at most one snapshot per second.

---

## 8. Config File

One `public/config.json` is read by both builds — natively from disk, on the web via `fetch('./config.json')`:

```json
{
  "symbol": "BTCUSDT",
  "timeframe": "1m",
  "initialBackfillLimit": 1500,
  "restBaseUrl": "http://127.0.0.1:9001/api",
  "wsUrl": "ws://127.0.0.1:9001/",
  "authEmail": "",
  "authPassword": "",
  "authToken": "",
  "heatmapEnabled": true
}
```

Fields one build doesn't know are ignored by the other; fields it needs but that are absent come from its defaults (`#[serde(rename_all = "camelCase", default)]` natively, object spread on the web). Every Binance/vendor base URL is a config field so that an endpoint move — which already happened once, when Binance put futures streams under `/market` — is a JSON edit.
