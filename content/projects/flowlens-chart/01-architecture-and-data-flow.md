---
title: "01. Architecture, Crate Layout & the Event Bus"
date: 2026-12-02
description: "How the FlowLens chart is structured: one Rust crate building a native binary and a wasm library, a data-source-agnostic library fed only by MarketEvent messages, the AppConfig vs AppFileConfig split, settings vs runtime state, and the shared handles that let JavaScript read state back."
tags: [rust, architecture, egui, wasm, events, configuration]
lang: rust
topic: gui
project: flowlens-chart
---

# 01. Architecture, Crate Layout & the Event Bus

## 1. One Crate, Two Targets

```toml
[package]
name = "chart"
edition = "2024"

[lib]
crate-type = ["cdylib", "rlib"]      # cdylib -> wasm for the browser; rlib -> main.rs + tests

[[bin]]
name = "chart"
path = "src/main.rs"
```

| Build | Command | Entry point | Who feeds data |
|---|---|---|---|
| Native desktop | `cargo run --release` | `src/main.rs` → `eframe::run_native` | Tokio pipeline talking to Binance |
| Browser | `wasm-pack build --target web` | `start_chart(canvas)` in `lib.rs` | `src_web/feed.ts` talking to the FlowLens server |

Dependencies are split by target (`[target.'cfg(not(target_arch = "wasm32"))'.dependencies]` for Tokio, reqwest, rustls, parquet, zstd, extism, dotenvy; `cfg(target_arch = "wasm32")` for wasm-bindgen, web-sys, console_error_panic_hook, getrandom/js). Inside the code, native-only fields and modules are gated with `#[cfg(not(target_arch = "wasm32"))]` — for example `pub mod rules_host;` and the `rules_host` field on the app.

Details: [eframe on the Web](/languages/rust/egui/04-eframe-on-the-web).

---

## 2. The Library Never Fetches

`lib.rs` has no URLs, no sockets, no HTTP client. `NetworkConfig` is three empty strings by default:

```rust
#[derive(Clone, Debug, Default)]
pub struct NetworkConfig {
    pub symbol: String,
    pub timeframe: String,
    pub ws_endpoint_url: String,
}
```

The consumers decide everything about data:

- `main.rs` builds a Binance `NetworkConfig` from `public/config.json`, spawns its pipeline, and passes the config to the app only so the header can show the symbol.
- The browser build never touches `NetworkConfig`; `feed.ts` pushes candles through `ChartController`.

This is why the native app could stream Binance directly while the web build moved to FlowLens's own C++ server **without a single change to `lib.rs`**.

---

## 3. The Event Bus: `MarketEvent`

Everything that changes the chart from outside is a message on one `crossbeam_channel`:

```rust
pub enum MarketEvent {
    // data
    HistoricalCandleBatch(Vec<Candle>),
    LiveCandleTick(Candle),
    PrependCandles(Vec<Candle>),
    FootprintAddTrade { bar_idx: usize, price: f64, qty: f64, is_buyer_maker: bool },
    HeatmapAddSnapshot(HeatmapSnapshot),
    LoadHeatmapHistory(Vec<HeatmapSnapshot>),
    OpenInterestBatch(Vec<OiPoint>),
    OpenInterestTick(OiPoint),
    SetAnalyticsSnapshot(Box<AnalyticsSnapshot>),
    LoadLiqHeatmap(String),
    // resets
    ClearCandles, ClearHeatmap, ClearOpenInterest,
    // view commands
    GoToTime { time_ms: f64 },
    FitTimeRange { from_ms: f64, to_ms: f64 },
    FocusRegion { start_time_ms: f64, end_time_ms: f64, price_min: f64, price_max: f64 },
    SetHistoryBounds { from_ms: i64, to_ms: i64 },
    // settings
    SetChartType(ChartType),
    SetHeatmapEnabled(bool),
    SetVrvpConfig(VrvpConfig),
    SetTimezoneOffset(i32),
    SetLocale(String),
    // overlays
    SetScenarioOverlay(String),
    SetTradeScenarioOverlay(String),
    SetForecastOverlay(String),
    AddCustomAlgorithm { algorithm_type: String, id: String, anchors_json: String, params_json: String },
    // status
    ConnectionStatusMessage(String),
    // ... about 70 variants in total
}
```

```mermaid
sequenceDiagram
    participant Prod as Producers (Tokio tasks / JS controller / the app itself)
    participant Ch as crossbeam channel
    participant U as update() each frame
    Prod->>Ch: send(MarketEvent)
    Note over Ch: unbounded, never blocks
    U->>Ch: while let Ok(e) = try_recv()
    U->>U: match on the event, mutate self
    U->>U: recompute caches if inputs changed
    U->>U: draw panels, plots, overlays
```

Why a channel and not shared state behind a mutex:

- **The app owns its state.** Candles, footprints and config are plain fields with no locks; the render code borrows them freely.
- **One ingestion path for both builds.** Native tasks and JS calls produce identical events.
- **The app can message itself.** The Time Tools modal and the history-paging logic send `GoToTime` / `FitTimeRange` into their own channel, so "the user picked a date" and "the host told us to go to a date" run the same code (and tests can assert on the channel — see [06](./06-testing-and-lessons)).

The pattern in isolation: [Rust Patterns — data-carrying enum as a message bus](/languages/rust/basics/01-patterns-from-a-real-codebase#1-a-data-carrying-enum-as-a-message-bus).

---

## 4. Data Model

```rust
#[derive(Clone, Debug)]
pub struct Candle {
    pub open_time_milliseconds: u64,
    pub open_price: f64,
    pub high_price: f64,
    pub low_price: f64,
    pub close_price: f64,
    pub base_volume: f64,
    /// Volume from aggressive buyers lifting asks. NaN = unknown (older stored bars).
    pub taker_buy_base_volume: f64,
}

impl Candle {
    pub fn is_bullish(&self) -> bool { self.close_price >= self.open_price }
    pub fn taker_buy_known(&self) -> bool { self.taker_buy_base_volume.is_finite() }
    /// For displays that need *some* split; CVD never uses this (it skips unknown bars).
    pub fn taker_buy_or_even(&self) -> f64 {
        if self.taker_buy_known() { self.taker_buy_base_volume } else { self.base_volume * 0.5 }
    }
}
```

Taker-buy volume is what makes real order-flow analytics possible: buy − sell = `2 × taker_buy − volume`. Representing "unknown" as `NaN` (rather than `0`, which reads as "all selling") was a deliberate fix — see [04](./04-order-flow-analytics#3-cumulative-volume-delta-cvd).

The app keeps **index-parallel vectors**: `candles: Vec<Candle>` and `footprints: Vec<FootprintCandle>` always have the same length and order, so every renderer can use the same index-based X window. Every mutation site (batch load, live tick, prepend) updates both.

Other per-series state lives beside them: `oi_points: Vec<OiPoint>` (placed by time, not index), `heatmap_engine: MarketDepthEngine`, `liq_heat: LiqHeatLayer`, `analytics_snapshot: Option<AnalyticsSnapshot>`, `structure_lab: structure_lab::Output`, `candle_patterns`, scenario overlays and user drawings.

---

## 5. Configuration: Two Trees

| | `AppConfig` (`lib.rs`) | `AppFileConfig` (`main.rs`) |
|---|---|---|
| Holds | Visual & behavioural settings | Data-source settings |
| Examples | chart type, footprint tuning, heatmap palette, viewport limits, layout, theme, layer order | symbol, timeframe, backfill limits, heatmap bin/window, every base URL |
| Source | `Default` + State Inspector + `ChartController` setters | `public/config.json` at startup |
| Editable live | Yes | No (restart, or symbol/timeframe via supervisor) |

```rust
#[derive(Clone, Debug, Default)]
pub struct AppConfig {
    pub chart_type: ChartType,
    pub cvd: CvdConfig,
    pub footprint: FootprintConfig,
    pub ema_ribbon: EmaRibbonConfig,
    pub supply_demand: SupplyDemandConfig,
    pub fvg: FvgConfig,
    pub big_trades: BigTradesConfig,
    pub heatmap: HeatmapConfig,
    pub market_structure: MarketStructureConfig,
    pub candle_patterns: CandlePatternsConfig,
    pub vrvp: VrvpConfig,
    pub range_vp: RangeVpConfig,
    pub volume_profile_display_mode: VolumeProfileDisplayMode,
    pub layer_order: LayerOrderConfig,
    pub network: NetworkConfig,
    pub indicators: IndicatorConfig,
    pub viewport: ViewportConfig,
    pub layout: LayoutConfig,
    pub theme: Theme,
}
```

Why a tree instead of top-level `const`s: fields can be bound to Inspector widgets and changed at runtime, the names are namespaced at the call site (`config.viewport.min_visible_candles`), and the tree can later derive serde to persist preferences.

**Settings vs state.** `config` holds settings and defaults. What the user does at runtime — the current visible span, live margin, Y zoom, axis being dragged — are plain fields on `TradingApplication`, *seeded* from config at construction:

```rust
visible_candle_span: config.viewport.default_visible_candles,
live_margin: config.viewport.default_live_margin,
y_zoom_factor: 1.0,
```

**A known inconsistency** (documented, deliberately not yet fixed): the native loader falls back to defaults for *every* field if `config.json` fails to parse, while the web loader merges the parsed object over defaults (`{ ...DEFAULT_CONFIG, ...json }`). The same typo behaves differently on the two builds.

The theme is generated by a `macro_rules!` macro so each of its 25 colours is declared once — see [Rust Patterns §4](/languages/rust/basics/01-patterns-from-a-real-codebase#4-macro_rules-to-declare-things-once).

---

## 6. Reading State Back Out

The channel is one-way. Four values must flow *out* to JavaScript, so `start_chart` creates shared handles and gives one clone to the app, one to the controller:

| Handle | Type | Semantics | Used for |
|---|---|---|---|
| `range_vp_drawing_count` | `Arc<AtomicUsize>` | state, polled | Show "Clear VP" button only when there's something to clear |
| `visible_time_range` | `Arc<RwLock<(i64, i64)>>` | state, polled | Highlight the visible rows in linked table panels |
| `last_clicked_region` | `Arc<RwLock<Option<String>>>` | event, read-and-clear | Clicking a zone selects the matching row in a table panel |
| `time_request` | `Arc<RwLock<Option<String>>>` | event, read-and-clear | "Load older candles, then go to this date" |

Plus one global slot (`OnceLock<RwLock<Option<(String, String)>>>`) for the symbol/timeframe picked in the Inspector, read with `takeStreamChange()`.

---

## 7. The Frame, End to End

```mermaid
flowchart TB
    A["set_visuals (theme)"] --> B["State Inspector window (Order::Foreground)"]
    B --> C["Drain MarketEvent channel"]
    C --> D["ensure_texture: order-book + liquidation heatmaps"]
    D --> E["refresh_local_analytics (native, Extism)"]
    E --> F["ensure_structure_lab / ensure_candle_patterns<br/>geo-state strips + range scanner: a few windows per frame"]
    F --> G["request_repaint"]
    G --> H["Time Tools modal"]
    H --> I["Header panel: symbol, OHLC readout, status, buttons"]
    I --> J["Central panel: price plot → splitter → volume plot"]
    J --> K["Hover cards (Order::Tooltip)"]
    K --> L["Publish read-back values (VP count, visible range)"]
```

The next two pages zoom into the data side ([02](./02-live-data-pipeline)) and the drawing side ([03](./03-rendering-engine-and-navigation)).
