---
title: "wasm-bindgen: Designing a JavaScript API for a Rust/wasm Module"
date: 2026-12-02
description: "API design lessons from a Rust/egui chart embedded in a SolidJS dashboard: an async factory instead of a constructor, a controller that forwards everything through a channel, a 32-byte binary candle format, typed arrays for bulk data, JSON for structured data, reading state back through shared handles, and lifecycle cleanup."
tags: [rust, wasm, wasm-bindgen, javascript, api-design, binary-protocol]
lang: rust
topic: wasm
---

# wasm-bindgen: Designing a JavaScript API for a Rust/wasm Module

The browser build of the [FlowLens chart](/projects/flowlens-chart/) exposes about 80 methods to JavaScript. The library has **no networking code at all** — JS fetches data and pushes it in. This guide covers the API decisions that made that work.

```mermaid
flowchart LR
    subgraph JS["JavaScript (SolidJS)"]
        Feed["feed.ts<br/>fetch + WebSocket"]
        Comp["SolidTradingChart.tsx"]
    end
    subgraph WASM["Rust / wasm"]
        Ctrl["ChartController<br/>(wasm_bindgen)"]
        Ch[("crossbeam channel<br/>MarketEvent")]
        App["TradingApplication<br/>(eframe::App)"]
        Shared["Arc RwLock / AtomicUsize<br/>read-back slots"]
    end
    Feed -- "push_binary_tick(Uint8Array)<br/>heatmapAddSnapshot(Float64Array…)" --> Ctrl
    Comp -- "setChartType, setHeatmapEnabled…" --> Ctrl
    Ctrl --> Ch --> App
    App --> Shared
    Ctrl -- "getVisibleTimeRange()<br/>takeTimeRequest()" --> Shared
```

---

## 1. An Async Factory, Not a Constructor

The controller is only meaningful when paired with a running app. So there is **no** `#[wasm_bindgen(constructor)]` — the only way to get one is the async factory that also starts the app:

```rust
#[wasm_bindgen]
pub async fn start_chart(canvas: web_sys::HtmlCanvasElement) -> Result<ChartController, JsValue> {
    let (event_sender, event_receiver) = crossbeam_channel::unbounded::<MarketEvent>();
    // ... start eframe::WebRunner with `event_receiver` inside the app ...
    Ok(ChartController { event_sender, runner, /* shared read-back handles */ })
}
```

```ts
const controller = await wasmPkg.start_chart(canvasRef);   // an `async fn` becomes a Promise
```

> [!WARNING]
> An earlier version *did* have a constructor. `new ChartController()` compiled and ran, but its sender's receiver was dropped immediately. Every `push_binary_tick` call "succeeded" and nothing ever appeared. If a handle is only valid in combination with something else, make it impossible to construct alone.

---

## 2. Every Method Forwards Through One Channel

Controller methods never touch app state directly — they translate arguments into a `MarketEvent` and send it. The app applies events on its own thread, at the start of its next frame:

```rust
#[wasm_bindgen]
impl ChartController {
    #[wasm_bindgen(js_name = setHeatmapEnabled)]
    pub fn set_heatmap_enabled(&self, enabled: bool) -> bool {
        self.event_sender.send(MarketEvent::SetHeatmapEnabled(enabled)).is_ok()
    }

    #[wasm_bindgen(js_name = goToTime)]
    pub fn go_to_time(&self, time_ms: f64) -> bool {
        self.event_sender.send(MarketEvent::GoToTime { time_ms }).is_ok()
    }
}
```

Why this shape:

- The app owns its state exclusively — no locks around candles or config, no re-entrancy if JS calls in during a frame.
- Native and web share one ingestion path: the native Tokio pipeline sends the same events.
- Returning `bool` (`send(..).is_ok()`) gives JS a cheap "is the chart still alive?" signal.

### Naming

`#[wasm_bindgen(js_name = setHeatmapEnabled)]` gives idiomatic camelCase in JS while Rust keeps snake_case. Without it, the Rust name is used verbatim (`set_locale_json`). Pick one convention and apply it everywhere — the chart has both, which makes the TypeScript side guess.

### Enums across the boundary

Rust enums with data can't cross directly. Expose a number or a string and map it inside:

```rust
/// 0 = Candlestick, 1 = Footprint, 2 = CVD, 3 = Open Interest
#[wasm_bindgen(js_name = setChartType)]
pub fn set_chart_type_num(&self, chart_type: u8) -> bool {
    let ct = match chart_type { 1 => ChartType::Footprint, 2 => ChartType::Cvd, 3 => ChartType::OpenInterest, _ => ChartType::Candlestick };
    self.event_sender.send(MarketEvent::SetChartType(ct)).is_ok()
}

/// Forgiving string form: "Footprint", "order-flow", "open_interest", "OI" ...
pub fn set_chart_type(&self, name: &str) -> bool {
    let ct = match name.to_lowercase().replace(['-', '_', ' '], "").as_str() {
        "footprint" | "orderflow" => ChartType::Footprint,
        "cvd" | "cumulativedelta" => ChartType::Cvd,
        "openinterest" | "oi" => ChartType::OpenInterest,
        "candlestick" | "candles" | "candle" | "classic" => ChartType::Candlestick,
        _ => return false,                  // unknown: say so, don't silently default
    };
    self.event_sender.send(MarketEvent::SetChartType(ct)).is_ok()
}
```

---

## 3. A Binary Wire Format for Hot Data

Live candles arrive many times a second. Instead of JSON, a candle is a fixed **32-byte little-endian record**:

| Offset | Type | Field |
|---|---|---|
| 0 | `i64` | open time (ms) |
| 8 | `f32` | open |
| 12 | `f32` | high |
| 16 | `f32` | low |
| 20 | `f32` | close |
| 24 | `f32` | volume |
| 28 | `f32` | taker-buy volume |

JS packs it with a `DataView`:

```ts
function encodeCandleWire(t: number, o: number, h: number, l: number, c: number, v: number, takerBuy: number): Uint8Array {
  const buf = new ArrayBuffer(32);
  const view = new DataView(buf);
  view.setBigInt64(0, BigInt(Math.trunc(t)), true);   // true = little-endian
  view.setFloat32(8, o, true);
  view.setFloat32(12, h, true);
  view.setFloat32(16, l, true);
  view.setFloat32(20, c, true);
  view.setFloat32(24, v, true);
  view.setFloat32(28, takerBuy, true);
  return new Uint8Array(buf);
}
```

Rust receives a `&[u8]` (wasm-bindgen copies the `Uint8Array` into wasm memory) and decodes it:

```rust
pub fn push_binary_tick(&self, wire_bytes: &[u8]) -> bool {
    if wire_bytes.len() < 28 { return false; }
    let f = |r: std::ops::Range<usize>| f32::from_le_bytes(wire_bytes[r].try_into().unwrap_or_default()) as f64;
    let t = i64::from_le_bytes(wire_bytes[0..8].try_into().unwrap_or_default()) as u64;
    let v = f(24..28);
    // Old 28-byte senders have no taker-buy field: fall back instead of failing
    let taker_buy = if wire_bytes.len() >= 32 { f(28..32) } else { v * 0.5 };
    let candle = Candle { open_time_milliseconds: t, open_price: f(8..12), high_price: f(12..16),
                          low_price: f(16..20), close_price: f(20..24), base_volume: v, taker_buy_base_volume: taker_buy };
    self.event_sender.send(MarketEvent::LiveCandleTick(candle)).is_ok()
}
```

Design points:

- **The format matches the C++ backend's WebSocket frames byte-for-byte**, so a frame can be forwarded with no conversion at all.
- **Versioning by length.** The record grew from 28 to 32 bytes to add taker-buy volume. Accepting both kept older senders working during the migration.
- **`try_into().unwrap_or_default()`** turns a slice into a fixed array without a panic path.
- **Batches** are a run of records: `prependCandles(bytes)` takes `n × 32` bytes, checked with `bytes.len() % 32 == 0` and decoded with `chunks_exact(32)`.

```rust
pub fn decode_candle_run(bytes: &[u8]) -> Option<Vec<Candle>> {
    if bytes.len() % 32 != 0 { return None; }
    Some(bytes.chunks_exact(32).map(decode_one).collect())
}
```

> [!NOTE]
> `f32` prices have ~7 significant digits — fine for drawing BTC at $97,000.5, not fine for accounting. The wire format is a display format.

---

## 4. Typed Arrays for Bulk Numbers

`&[f64]` and `&[f32]` parameters accept `Float64Array` / `Float32Array` directly:

```rust
#[wasm_bindgen(js_name = heatmapAddSnapshot)]
pub fn heatmap_add_snapshot(&self, ts: f64, mid: f64, prices: &[f64], notionals: &[f64]) -> bool {
    let n = prices.len().min(notionals.len());           // never trust two lengths to match
    let bins = (0..n).map(|i| HeatmapBin { price: prices[i], notional: notionals[i] }).collect();
    self.event_sender.send(MarketEvent::HeatmapAddSnapshot(HeatmapSnapshot { ts: ts as u64, mid, bins })).is_ok()
}

/// A whole pre-rasterised grid: cols × rows, column-major, no JSON parse, no GC churn
#[wasm_bindgen(js_name = loadHeatmapMatrix)]
pub fn load_heatmap_matrix(&self, cols: usize, rows: usize, x_start: f64, x_step: f64,
                           y_start: f64, y_step: f64, matrix: &[f32]) -> bool { /* ... */ }
```

```ts
controller.heatmapAddSnapshot(ts, mid, new Float64Array(prices), new Float64Array(notionals));
```

- Borrowed slices are copied into wasm memory for the call; call `.to_vec()` if you need to keep them.
- JS numbers are `f64`. A Rust `u64` parameter would need a `BigInt` on the JS side; taking `f64` and casting (`ts as u64`) keeps the JS side simple for timestamps (exact up to 2⁵³ ms — about 285,000 years).

### Sentinels JS can't express

Native code passes `usize::MAX` to mean "the bar currently forming". JS can't represent that exactly, so the web side sends `999_999_999`, and the Rust handler treats **any** out-of-range index as "current bar":

```rust
let target_idx = if bar_idx == usize::MAX || bar_idx >= self.footprints.len() {
    self.footprints.len().saturating_sub(1)
} else {
    bar_idx
};
```

(An earlier version compared the raw sentinel against the length *before* resolving it — `usize::MAX < len` is never true — and every live trade was silently dropped.)

---

## 5. JSON for Structured, Infrequent Data

Analytics snapshots, scenario overlays and locale tables are nested and change rarely. A `&str` of JSON is the simplest contract:

```rust
#[wasm_bindgen(js_name = setAnalyticsSnapshot)]
pub fn set_analytics_snapshot(&self, json_str: &str) -> bool {
    match serde_json::from_str::<AnalyticsSnapshot>(json_str) {
        Ok(s) => self.event_sender.send(MarketEvent::SetAnalyticsSnapshot(Box::new(s))).is_ok(),
        Err(_) => false,          // tell JS it was rejected
    }
}
```

Parse **in the controller**, before sending, so bad input is reported to the caller synchronously rather than discovered (and swallowed) a frame later.

`serde-wasm-bindgen` can convert JS objects without a JSON string in between; for occasional payloads the string version is simpler and easy to log.

---

## 6. Reading State Back Out

Events flow one way. For the few values JS needs to *read*, the controller and the app share handles created in `start_chart`:

```rust
#[wasm_bindgen]
pub struct ChartController {
    event_sender: Sender<MarketEvent>,
    runner: eframe::WebRunner,
    range_vp_drawing_count: Arc<AtomicUsize>,
    last_clicked_region: Arc<RwLock<Option<String>>>,
    visible_time_range: Arc<RwLock<(i64, i64)>>,
    time_request: Arc<RwLock<Option<String>>>,
}

#[wasm_bindgen]
impl ChartController {
    /// Continuous value: poll freely, never cleared
    #[wasm_bindgen(js_name = getVisibleTimeRange)]
    pub fn get_visible_time_range(&self) -> String {
        match self.visible_time_range.read() {
            Ok(g) if *g != (0, 0) => format!("[{},{}]", g.0, g.1),
            _ => String::new(),                 // "" until the first frame has run
        }
    }

    /// One-shot event: read-and-clear
    #[wasm_bindgen(js_name = getLastClickedRegion)]
    pub fn get_last_clicked_region(&self) -> String {
        self.last_clicked_region.write().ok().and_then(|mut g| g.take()).unwrap_or_default()
    }
}
```

The JS side polls on a timer (every 300 ms is plenty for UI sync):

```ts
const poll = setInterval(() => {
  const change = controller.takeStreamChange?.();          // "ETHUSDT|5m" or undefined
  const timeframe = change ? String(change).split('|')[1] : undefined;
  if (timeframe) void changeTimeframe(timeframe);
}, 300);
```

Distinguish the two kinds explicitly in names and docs: **state** (`get…`, idempotent) vs. **events** (`take…`, consumed on read). Mixing them up causes either lost clicks or the same click handled forever.

> [!TIP]
> Polling is simple and robust across re-renders. The alternative is passing a JS callback in (`js_sys::Function`) and calling it from Rust — lower latency, but you then own the callback's lifetime and must handle it being called mid-frame.

---

## 7. A Two-Way Protocol: History Paging

When the user picks a date older than the loaded candles, the chart can't fetch them itself. It writes a request for the host, and the host answers through normal methods:

```mermaid
sequenceDiagram
    participant U as User
    participant R as Rust chart
    participant J as JS host
    U->>R: Go to 2024-03-01
    R->>R: older than held candles & history bounds known
    R-->>J: takeTimeRequest() returns the goto request as JSON
    J->>J: fetch /api/history?before=...
    J->>R: prependCandles(n × 32 bytes)
    J->>R: goToTime(time_ms)
```

```rust
// Tell the chart what the server can provide; enables handing requests to the host
#[wasm_bindgen(js_name = setHistoryBounds)]
pub fn set_history_bounds(&self, from_ms: f64, to_ms: f64) -> bool { /* ... */ }

#[wasm_bindgen(js_name = takeTimeRequest)]
pub fn take_time_request(&self) -> String {
    self.time_request.write().ok().and_then(|mut slot| slot.take()).unwrap_or_default()
}
```

Without `setHistoryBounds` (no host that pages history), the chart clamps the request to what it has and handles it alone — the same API works for a simple embed and a full dashboard.

---

## 8. Lifecycle

```ts
onCleanup(() => {
  clearInterval(poll);
  observer.disconnect();
  controller.destroy();   // stop the render loop, listeners and GL resources (Rust side)
  controller.free();      // free the wasm-bindgen object
});
```

- `free()` releases the Rust struct. It does **not** stop anything the struct started.
- Long-lived resources (an eframe `WebRunner`, timers, intervals) need an explicit `destroy()`; see [eframe on the Web](../egui/04-eframe-on-the-web#5-bug-2-charts-going-black-after-opening-many-panels) for the WebGL context leak this fixed.
- Make `destroy` idempotent (`&self`, safe to call twice); UI frameworks sometimes run cleanup more than once.

---

## Checklist

- [ ] Handles that need a partner are only created by a factory
- [ ] Methods validate and forward; they don't mutate shared state directly
- [ ] Hot paths use bytes or typed arrays; cold paths use JSON
- [ ] Wire formats are documented byte by byte and versioned
- [ ] Every method returns something JS can check
- [ ] State getters and event takers are named differently
- [ ] There is an explicit `destroy()` for anything with a loop or a listener
