---
title: "serde: JSON Patterns for Real APIs"
date: 2026-12-02
description: "serde_json patterns from a live trading chart: renaming one-letter exchange fields, prices sent as strings, #[serde(default)] for evolving payloads, untagged enums with aliases for several accepted shapes, typed and dynamic Value parsing side by side, camelCase config files with safe fallbacks, and tolerant locale loading."
tags: [rust, serde, json, api, config]
lang: rust
topic: serialization
---

# serde: JSON Patterns for Real APIs

Real-world JSON is messy: one-letter keys, numbers as strings, fields that appear in one version and not the next, three different wrappers for the same list. These patterns come from the [FlowLens chart](/projects/flowlens-chart/), which reads Binance's WebSocket messages, its own backend's analytics snapshots, config files and locale files.

---

## 1. Rename Cryptic Fields

Binance kline messages use single letters. Map them to readable names once, at the edge:

```rust
use serde::Deserialize;

#[derive(Debug, Deserialize)]
pub struct BinanceKlineData {
    #[serde(rename = "t")] pub open_time_milliseconds: u64,
    #[serde(rename = "o")] pub open_price_string: String,
    #[serde(rename = "h")] pub high_price_string: String,
    #[serde(rename = "l")] pub low_price_string: String,
    #[serde(rename = "c")] pub close_price_string: String,
    #[serde(rename = "v")] pub volume_string: String,
    /// Taker-buy (aggressive buy) volume. Note: capital V, different from "v"!
    #[serde(rename = "V")] pub taker_buy_volume_string: String,
    #[serde(rename = "x")] pub is_candle_closed: bool,
}
```

Unknown fields (Binance sends ~15 more) are ignored by default. Add `#[serde(deny_unknown_fields)]` only where you want strictness.

`rename` is also how you use a Rust keyword as a JSON key:

```rust
#[derive(Deserialize)]
pub struct AnalyticsEventSnapshot {
    pub time: i64,
    pub price: f64,
    #[serde(default, rename = "type")]   // "type" is reserved in Rust
    pub event_type: String,
}
```

---

## 2. Numbers Sent as Strings

Exchanges send prices as strings (`"97080.20"`) to avoid float rounding in JavaScript clients. Two ways to handle it:

**a) Deserialize as `String`, parse afterwards** (what the chart does — parse failures are handled per field):

```rust
if let (Ok(o), Ok(h), Ok(l), Ok(c), Ok(v)) = (
    kd.open_price_string.parse::<f64>(), kd.high_price_string.parse::<f64>(),
    kd.low_price_string.parse::<f64>(),  kd.close_price_string.parse::<f64>(),
    kd.volume_string.parse::<f64>(),
) {
    let taker_buy = kd.taker_buy_volume_string.parse::<f64>().unwrap_or(v * 0.5);
    // build the Candle
}
```

**b) A helper for fields that may be *either* a string or a number:**

```rust
/// Parses a Binance JSON string-or-number field.
fn json_f64(value: &serde_json::Value) -> Option<f64> {
    value.as_str().and_then(|s| s.parse().ok()).or_else(|| value.as_f64())
}

let contracts = json_f64(&oi["openInterest"]);
```

Fixed-size arrays deserialize directly, which suits order-book levels (`[["97000.10","1.532"], ...]`):

```rust
#[derive(Deserialize)]
struct BinanceDepthUpdate {
    #[serde(rename = "E", default)] event_time: u64,
    #[serde(default)] b: Vec<[String; 2]>,      // bids
    #[serde(default)] a: Vec<[String; 2]>,      // asks
}

let levels: Vec<[f64; 2]> = update.b.into_iter()
    .filter_map(|[p, q]| Some([p.parse().ok()?, q.parse().ok()?]))   // array pattern in the closure
    .collect();
```

---

## 3. `#[serde(default)]` for Payloads That Evolve

The backend's analytics snapshot grows over time; older servers omit newer fields. Mark optional fields `default` so a missing key becomes `Default::default()` instead of an error:

```rust
#[derive(Debug, Clone, Default, Deserialize)]
pub struct AnalyticsSnapshot {
    #[serde(default)] pub fvg: AnalyticsFvgSnapshot,
    #[serde(default)] pub supply_demand: AnalyticsSupplyDemandSnapshot,
    #[serde(default)] pub market_structure: AnalyticsMarketStructureSnapshot,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct AnalyticsSwingSnapshot {
    pub time: i64,                          // required
    pub price: f64,                         // required
    #[serde(default)] pub is_high: bool,    // optional -> false
    #[serde(default)] pub is_major: bool,
    #[serde(default)] pub label: String,    // optional -> ""
}
```

When *every* field is optional, put `default` on the struct instead — missing fields take values from the struct's `Default` impl:

```rust
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct OverlayStep {
    pub index: usize,
    pub event: String,
    /// done | current | pending | late
    pub state: String,
    pub progress: f64,
    pub price: Option<f64>,     // Option fields default to None
}
```

> [!TIP]
> Use `Option<T>` when "absent" and "zero/empty" mean different things (a price of `0.0` vs. no price). Use `#[serde(default)]` when they mean the same thing.

---

## 4. Accept Several Shapes: `untagged` + `alias`

The heatmap seed has arrived as a bare list, `{"snapshots": [...]}`, `{"depth_snapshots": [...]}` and `{"obSnapshots": [...]}` depending on the producer. One local enum accepts all four:

```rust
pub fn load_heatmap_history(&self, json_str: &str) -> bool {
    #[derive(serde::Deserialize)]
    #[serde(untagged)]                       // try each variant in order, no type tag in the JSON
    enum HeatmapSeedFormat {
        DirectList(Vec<HeatmapSnapshot>),
        WrappedObj {
            #[serde(alias = "depth_snapshots", alias = "snapshots", alias = "obSnapshots")]
            snapshots: Vec<HeatmapSnapshot>,
        },
    }

    let snapshots = match serde_json::from_str::<HeatmapSeedFormat>(json_str) {
        Ok(HeatmapSeedFormat::DirectList(list)) => list,
        Ok(HeatmapSeedFormat::WrappedObj { snapshots }) => snapshots,
        Err(_) => return false,
    };
    self.event_sender.send(MarketEvent::LoadHeatmapHistory(snapshots)).is_ok()
}
```

- `#[serde(untagged)]` tries variants top to bottom and keeps the first that fits.
- `alias` accepts extra names on input; output (if you serialize) still uses the field name.
- Defining the enum **inside the function** keeps a parsing-only type out of the public API.

> [!WARNING]
> Untagged enums give poor error messages ("data did not match any variant") and are slower, since each variant is attempted in turn. Use them at loose boundaries, not for your own well-defined protocols — there, prefer `#[serde(tag = "kind")]`.

---

## 5. Typed and Dynamic Parsing Together

A combined WebSocket stream wraps every message as `{"stream": "...", "data": {...}}`, and the type of `data` depends on `stream`. Parse the envelope as a `Value`, then convert just the payload:

```rust
let value: serde_json::Value = serde_json::from_str(&raw_json_text)?;

if let (Some(stream), Some(data)) = (value.get("stream").and_then(|s| s.as_str()), value.get("data")) {
    if stream.ends_with("@aggTrade") {
        if let Ok(trade) = serde_json::from_value::<BinanceAggTradeData>(data.clone()) {
            // typed from here on
        }
    }
}
```

`from_value` takes ownership, hence `data.clone()`. To avoid the clone, take the field out: `if let Some(data) = value.get_mut("data").map(serde_json::Value::take)`.

For REST arrays of mixed types (`[1733097600000, "97000.5", "97100.0", ...]`), `Vec<Vec<Value>>` plus indexed access is the simplest correct approach:

```rust
let rows = resp.json::<Vec<Vec<serde_json::Value>>>().await?;
let t = rows[0][0].as_u64();
let o = rows[0][1].as_str().and_then(|s| s.parse::<f64>().ok());
```

---

## 6. Config Files: camelCase on Disk, Defaults Always

The native chart and its web build share one `public/config.json`. JSON in a web project is camelCase; Rust fields are snake_case. `rename_all` bridges them, and a container-level `default` fills anything missing:

```rust
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct AppFileConfig {
    symbol: String,                 // "symbol"
    timeframe: String,              // "timeframe"
    initial_backfill_limit: u32,    // "initialBackfillLimit"
    live_gap_threshold_ms: u64,     // "liveGapThresholdMs"
    ws_base_url: String,            // "wsBaseUrl"
    // ...
}

impl Default for AppFileConfig {
    fn default() -> Self {
        Self {
            symbol: "BTCUSDT".to_string(),
            timeframe: "1m".to_string(),
            initial_backfill_limit: 1500,
            live_gap_threshold_ms: 120_000,
            ws_base_url: "wss://fstream.binance.com/market/stream".to_string(),
        }
    }
}

fn load_app_config() -> AppFileConfig {
    match std::fs::read_to_string("public/config.json") {
        Ok(content) => serde_json::from_str(&content).unwrap_or_else(|e| {
            eprintln!("config.json parse error, using defaults: {e}");
            AppFileConfig::default()
        }),
        Err(_) => AppFileConfig::default(),        // no file: run with defaults
    }
}
```

The result: a config file with only `{"symbol": "ETHUSDT"}` works; a missing or broken file still starts the app. A unit test parses the shipped file so a typo is caught in CI rather than silently falling back (see [Testing & Parity Fixtures](../basics/02-testing-and-parity-fixtures#7-keep-two-sources-of-truth-in-sync-with-a-test)).

---

## 7. Flattening Nested JSON by Hand

Locale files mix plain strings and plural objects:

```json
{
  "status.connected": "Connected (Live Feed)",
  "zones.count": { "one": "{count} zone", "other": "{count} zones" }
}
```

Deserialize to `HashMap<String, Value>` and flatten with a `match` on the variant:

```rust
pub fn set_locale(json: &str) {
    let Ok(raw) = serde_json::from_str::<HashMap<String, serde_json::Value>>(json) else {
        return;                                   // malformed: keep the current table
    };
    let mut flat = HashMap::new();
    for (key, value) in raw {
        match value {
            serde_json::Value::String(s) => { flat.insert(key, s); }
            serde_json::Value::Object(variants) => {
                for (variant, text) in variants {
                    if let Some(s) = text.as_str() {
                        flat.insert(format!("{key}.{variant}"), s.to_string());   // zones.count.one
                    }
                }
            }
            _ => {}                                // ignore numbers, arrays, null
        }
    }
    if let Ok(mut guard) = locale_override().write() { *guard = flat; }
}

pub fn t_plural(key: &str, count: i64) -> String {
    let variant = if count == 1 { "one" } else { "other" };
    t_params(&format!("{key}.{variant}"), &[("count", &count.to_string())])
}
```

---

## 8. When *Not* to Use JSON

Hot paths in the chart skip serde entirely:

- **Live candles** cross from JavaScript to wasm as a fixed 32-byte binary record (`i64` time + six `f32`s), decoded with `from_le_bytes`.
- **Depth snapshots** cross as two `Float64Array`s (prices, notionals).
- **Dense heatmaps** cross as one `Float32Array` matrix.

JSON is kept for low-frequency, structured data (analytics snapshots, scenario overlays, config). See [wasm-bindgen: Designing a JavaScript API](../wasm-bindgen/01-designing-a-js-api).

---

## Cheat Sheet

| Attribute | Effect |
|---|---|
| `#[serde(rename = "t")]` | Field has a different JSON name |
| `#[serde(rename_all = "camelCase")]` | Rename every field by a rule |
| `#[serde(default)]` on a field | Missing → `Default::default()` |
| `#[serde(default)]` on the struct | Missing fields come from the struct's `Default` impl |
| `#[serde(alias = "x")]` | Also accept `x` when reading |
| `#[serde(untagged)]` on an enum | Try each variant's shape in order |
| `#[serde(tag = "kind")]` on an enum | Internally tagged: `{"kind": "goto", ...}` |
| `#[serde(skip)]` | Never (de)serialize this field |
| `#[serde(deny_unknown_fields)]` | Error on unexpected keys |
