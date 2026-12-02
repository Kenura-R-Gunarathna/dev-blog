---
title: "Rust Patterns from a Real Codebase"
date: 2026-12-02
description: "Ten Rust idioms pulled from a 27k-line egui trading chart: data-carrying enums as a message bus, zero-cost newtype enums, OnceLock + RwLock globals, macro_rules! code generation, trait objects as strategies, builder methods, cfg gates, shared Arc state, let-else, and integer keys for floating-point maps."
tags: [rust, patterns, enums, traits, macros, concurrency]
lang: rust
topic: basics
---

# Rust Patterns from a Real Codebase

Textbook examples are tiny on purpose. This page goes the other way: every pattern below is lifted from the [FlowLens chart](/projects/flowlens-chart/), a real-time trading chart written in Rust with `egui`, and each one is there because it solved a concrete problem.

| # | Pattern | Problem it solves |
|---|---|---|
| 1 | Data-carrying enum as a message bus | Many producers, one consumer, ~70 kinds of message |
| 2 | Fieldless enum + `From` instead of `bool` | `is_buyer_maker: bool` is easy to read backwards |
| 3 | `OnceLock` + `RwLock` global | A locale table every function can read, replaceable at runtime |
| 4 | `macro_rules!` to generate a struct and its `Default` | 25 theme colours, each declared once |
| 5 | Trait objects as interchangeable strategies | Several chart types sharing one navigation system |
| 6 | Consuming builder methods (`with_*`) | Optional hooks without a 10-argument constructor |
| 7 | `#[cfg(...)]` on fields, deps and values | One struct that compiles for native and wasm32 |
| 8 | `Arc<RwLock<T>>` / `Arc<AtomicUsize>` side channels | Reading state *out* of a running app |
| 9 | `let ... else` and slice patterns | Flat early-return code |
| 10 | Integer keys for float prices | `f64` is not `Ord`, so it cannot key a `BTreeMap` |

---

## 1. A Data-Carrying Enum as a Message Bus

The chart never lets a network task touch its state. Every producer — the native Tokio pipeline, the JavaScript bridge, the chart's own UI — sends a `MarketEvent` down a channel, and the UI thread drains it once per frame.

```rust
pub enum MarketEvent {
    ClearCandles,
    HistoricalCandleBatch(Vec<Candle>),
    LiveCandleTick(Candle),
    PrependCandles(Vec<Candle>),
    FootprintAddTrade { bar_idx: usize, price: f64, qty: f64, is_buyer_maker: bool },
    HeatmapAddSnapshot(HeatmapSnapshot),
    SetHistoryBounds { from_ms: i64, to_ms: i64 },
    SetAnalyticsSnapshot(Box<AnalyticsSnapshot>),   // boxed: big payload, keeps the enum small
    ConnectionStatusMessage(String),
    SetTimezoneOffset(i32),
    // ... ~70 variants in total
}
```

Three things make this work well:

- **Tuple, struct and unit variants mix freely.** Use a struct variant (`FootprintAddTrade { .. }`) when fields would otherwise be anonymous numbers.
- **`Box` the rare, huge variant.** An enum is as large as its largest variant. `SetAnalyticsSnapshot(Box<..>)` keeps every `MarketEvent` small even though the snapshot itself is big.
- **The consumer is one exhaustive `match`.** Add a variant and the compiler lists every place that does not handle it yet.

```rust
// Shape of the drain loop (the real arms are longer)
while let Ok(event) = self.event_receiver.try_recv() {
    match event {
        MarketEvent::ClearCandles => { self.candles.clear(); self.footprints.clear(); }
        MarketEvent::LiveCandleTick(c) => self.merge_live_candle(c),
        MarketEvent::SetTimezoneOffset(min) => self.timezone_offset_minutes = min,
        // ...
    }
}
```

Constructor helpers keep call sites readable:

```rust
impl MarketEvent {
    #[inline]
    pub fn footprint_trade(bar_idx: usize, price: f64, qty: f64, side: AggressiveSide) -> Self {
        Self::FootprintAddTrade { bar_idx, price, qty, is_buyer_maker: side.is_buyer_maker() }
    }
}
```

---

## 2. Replace Confusing `bool`s with Fieldless Enums

Binance marks every trade with `is_buyer_maker`. `true` means the **seller** was aggressive — the opposite of what most people guess. The chart wraps it once and never touches the raw flag again:

```rust
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AggressiveSide { Buy, Sell }

impl AggressiveSide {
    /// `true` = buyer was maker = an aggressive SELLER hit the bid.
    pub const fn from_buyer_maker(is_buyer_maker: bool) -> Self {
        if is_buyer_maker { Self::Sell } else { Self::Buy }
    }
    pub const fn is_buyer_maker(self) -> bool { matches!(self, Self::Sell) }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BookSide { Bid = 0, Ask = 1 }

impl From<bool> for BookSide {
    fn from(is_bid: bool) -> Self { if is_bid { Self::Bid } else { Self::Ask } }
}
```

This costs nothing at runtime, and a test proves it:

```rust
#[test]
fn test_domain_types_zero_cost_memory_layout() {
    use std::mem::size_of;
    assert_eq!(size_of::<BookSide>(), 1);         // same as bool
    assert_eq!(size_of::<AggressiveSide>(), 1);
    // Niche optimisation: the unused bit patterns hold `None`, so Option is free too
    assert_eq!(size_of::<Option<BookSide>>(), 1);
}
```

> [!TIP]
> `const fn` on these helpers means they also work in `const` contexts, and `#[inline]` lets them disappear entirely after optimisation.

---

## 3. A Runtime-Replaceable Global: `OnceLock` + `RwLock`

Translations (`t("status.connected")`) are needed everywhere — in free functions, in the network task, in the UI. Threading a `&Locale` through every call would be noise. A lazily created global works instead:

```rust
use std::collections::HashMap;
use std::sync::{OnceLock, RwLock};

static LOCALE_OVERRIDE: OnceLock<RwLock<HashMap<String, String>>> = OnceLock::new();

fn locale_override() -> &'static RwLock<HashMap<String, String>> {
    LOCALE_OVERRIDE.get_or_init(|| RwLock::new(HashMap::new()))
}

// Simplified: the real version also flattens {"key": {"one": .., "other": ..}} plural entries
pub fn set_locale(json: &str) {
    let Ok(map) = serde_json::from_str::<HashMap<String, String>>(json) else { return };
    if let Ok(mut guard) = locale_override().write() {
        *guard = map;          // replace atomically from the reader's point of view
    }
}

pub fn t(key: &str) -> String {
    if let Ok(guard) = locale_override().read() {
        if let Some(text) = guard.get(key) {
            return text.clone();
        }
    }
    // fall back to the embedded English table, then to the key itself
    EMBEDDED_EN.iter().find(|(k, _)| *k == key).map(|(_, v)| v.to_string())
        .unwrap_or_else(|| key.to_string())
}
```

- `OnceLock` (std, since 1.70) replaces most uses of `lazy_static!` / `once_cell`.
- `RwLock` allows many concurrent readers; writes are rare (loading a locale file).
- **Fail soft:** bad JSON leaves the old table in place, and a missing key prints the key. The UI never panics over a translation.

The same trick holds the "user picked a new symbol" slot that JavaScript polls: `static PENDING_STREAM_CHANGE: OnceLock<RwLock<Option<(String, String)>>>`.

---

## 4. `macro_rules!` to Declare Things Once

The theme has 25 colours. Written by hand, each name would appear twice — once in the struct, once in `Default`. A declarative macro writes both from one list:

```rust
macro_rules! define_theme {
    ($( $field:ident : ($r:expr, $g:expr, $b:expr) ),* $(,)?) => {
        #[derive(Clone, Copy, Debug)]
        pub struct Theme {
            $(pub $field: Color32,)*
        }

        impl Default for Theme {
            fn default() -> Self {
                Self { $($field: Color32::from_rgb($r, $g, $b),)* }
            }
        }
    };
}

define_theme! {
    bg:          (17, 17, 17),
    bullish:     (10, 153, 129),
    bearish:     (242, 54, 69),
    text_muted:  (100, 116, 139),
    zone_bullish:(16, 185, 129),
    // ...
}
```

Reading the matcher: `$( ... ),*` repeats a comma-separated pattern, `$field:ident` captures an identifier, `$r:expr` an expression, and `$(,)?` allows an optional trailing comma. Each `$( ... )*` in the output repeats once per captured item.

---

## 5. Trait Objects as Interchangeable Strategies

The chart has several chart types — candlestick, three footprint modes, CVD, open interest. Rather than an `if` chain inside the drawing code, each one implements a small trait:

```rust
pub trait ChartRenderer {
    fn render_price_pane(&self, plot_ui: &mut egui_plot::PlotUi, candles: &[Candle],
                         footprints: &[FootprintCandle], cursor: Option<PlotPoint>, config: &AppConfig);
    fn render_volume_pane(&self, plot_ui: &mut egui_plot::PlotUi, candles: &[Candle],
                          footprints: &[FootprintCandle], cursor_x: Option<f64>, config: &AppConfig);
}

pub struct CandlestickVolumeRenderer;   // zero-sized: no data, just behaviour
pub struct FootprintDeltaRenderer;

let renderer: Box<dyn ChartRenderer> = match config.chart_type {
    ChartType::Candlestick => Box::new(CandlestickVolumeRenderer),
    ChartType::Footprint => match config.footprint.mode {
        FootprintMode::BidAsk => Box::new(FootprintBidAskRenderer),
        FootprintMode::Delta  => Box::new(FootprintDeltaRenderer),
        FootprintMode::Volume => Box::new(FootprintVolumeRenderer),
    },
    ChartType::Cvd => Box::new(CvdRenderer),
    ChartType::OpenInterest => Box::new(OpenInterestRenderer { /* borrowed data */ }),
};
renderer.render_price_pane(plot_ui, &candles, &footprints, cursor, &config);
```

Navigation, zoom and the pane splitter know nothing about chart types; adding one is a new `impl` and one `match` arm.

A second trait shows the **`Send + Sync` supertrait** form, needed because user-drawn algorithms live in a registry that could move between threads:

```rust
pub trait CustomDrawingAlgorithm: Send + Sync {
    fn id(&self) -> &str;
    fn set_anchors(&mut self, anchors: Vec<(f64, f64)>);
    fn shift_x(&mut self, _by: f64) {}                 // default method: opt-in behaviour
    fn evaluate(&self, ctx: &AlgorithmContext, theme: &Theme) -> Vec<Primitive>;
}
```

Notice `evaluate` returns plain data (`Vec<Primitive>`) instead of drawing. Only one function ever turns primitives into pixels, so algorithms can be unit-tested without a GUI.

---

## 6. Consuming Builder Methods

`TradingApplication::new` covers the common case; optional pieces are added with methods that take `self` by value and return it:

```rust
pub type StreamChangeHandler = Box<dyn Fn(&str, &str)>;

impl TradingApplication {
    pub fn with_stream_change_handler(mut self, handler: impl Fn(&str, &str) + 'static) -> Self {
        self.stream_change_handler = Some(Box::new(handler));
        self
    }
}

let app = TradingApplication::with_config(config, rx, tx, /* shared handles */)
    .with_stream_change_handler(move |symbol, tf| {
        let _ = stream_change_tx.send((symbol.to_string(), tf.to_string()));
    });
```

`impl Fn(..) + 'static` in argument position accepts any closure; storing it as `Box<dyn Fn>` erases its concrete type so the struct stays non-generic.

---

## 7. `#[cfg]` on Fields, Values and Dependencies

The same struct compiles for desktop and browser. Native-only pieces are gated individually:

```rust
pub struct TradingApplication {
    pub candles: Vec<Candle>,
    /// Native only: a C++ rules engine loaded through Extism
    #[cfg(not(target_arch = "wasm32"))]
    pub rules_host: Option<rules_host::RulesHost>,
    // ...
}

// cfg on a statement picks one of two `let`s at compile time
#[cfg(target_arch = "wasm32")]
let default_inspector = false;
#[cfg(not(target_arch = "wasm32"))]
let default_inspector = true;

// cfg! is an expression that evaluates to a bool constant
show_time_tools_button: !cfg!(target_arch = "wasm32"),
```

And whole modules: `#[cfg(not(target_arch = "wasm32"))] pub mod rules_host;`. Pair these with target-specific `[dependencies]` tables in `Cargo.toml` (see the [setup page](../)).

---

## 8. Reading State Back Out with `Arc` Side Channels

Messages flow *into* the app through a channel. For the few values JavaScript must *read*, the app and its controller share handles created before the app starts:

```rust
let range_vp_drawing_count = Arc::new(AtomicUsize::new(0));
let last_clicked_region: Arc<RwLock<Option<String>>> = Arc::new(RwLock::new(None));

// The app gets a clone...
let app = TradingApplication::with_config(cfg, rx, tx.clone(),
    range_vp_drawing_count.clone(), last_clicked_region.clone(), /* ... */);

// ...the controller keeps the other.
impl ChartController {
    pub fn get_range_vp_drawing_count(&self) -> usize {
        self.range_vp_drawing_count.load(Ordering::Relaxed)
    }
    /// Read-and-clear: a one-shot event
    pub fn get_last_clicked_region(&self) -> String {
        self.last_clicked_region.write().ok().and_then(|mut s| s.take()).unwrap_or_default()
    }
}
```

- A single counter → `AtomicUsize`; `Relaxed` is enough because nothing else is synchronised through it.
- Anything bigger → `RwLock<Option<T>>`. `Option::take()` gives "read once, then it is gone" semantics for events.

---

## 9. `let ... else`, `?` on `Option`, and Slice Patterns

These keep data-parsing code flat:

```rust
// let-else: bind or bail
let Ok(idx) = candles.binary_search_by_key(&p.time_ms, |c| c.open_time_milliseconds) else {
    continue;   // no candle at this exact time: skip the point
};

// ? works on Option inside a function returning Option
fn timeframe_ms(tf: &str) -> Option<u64> {
    let (digits, unit) = tf.split_at(tf.len().checked_sub(1)?);
    let n: u64 = digits.parse().ok()?;
    let unit_ms = match unit { "m" => 60_000, "h" => 3_600_000, "d" => 86_400_000, _ => return None };
    Some(n * unit_ms)
}

// slice patterns: "the last two elements, if there are at least two"
pub fn candle_step_ms(candles: &[Candle]) -> u64 {
    match candles {
        [.., a, b] => b.open_time_milliseconds.saturating_sub(a.open_time_milliseconds),
        _ => 0,
    }
}
```

`saturating_sub` is worth a habit on `u64` timestamps: a reordered message gives `0` instead of a panic (debug) or a huge wrapped number (release).

---

## 10. `f64` Can't Key a `BTreeMap` — Use Scaled Integers

`f64` implements `PartialOrd` but not `Ord` (because of `NaN`), so it cannot be a `BTreeMap` key. The live order book scales prices to integers:

```rust
pub struct LiveOrderBook {
    pub bids: BTreeMap<i64, f64>,   // price * 1e8 -> quantity
    pub asks: BTreeMap<i64, f64>,
}

impl LiveOrderBook {
    #[inline] pub fn price_key(p: f64) -> i64 { (p * 1e8).round() as i64 }
    #[inline] pub fn key_price(k: i64) -> f64 { k as f64 / 1e8 }

    pub fn update_level(&mut self, side: BookSide, price: f64, qty: f64) {
        let book = match side { BookSide::Bid => &mut self.bids, BookSide::Ask => &mut self.asks };
        if qty <= 0.0 { book.remove(&Self::price_key(price)); }   // qty 0 = level removed
        else          { book.insert(Self::price_key(price), qty); }
    }

    // BTreeMap is sorted, so best prices are the ends
    pub fn best_bid(&self) -> Option<f64> { self.bids.keys().next_back().map(|&k| Self::key_price(k)) }
    pub fn best_ask(&self) -> Option<f64> { self.asks.keys().next().map(|&k| Self::key_price(k)) }
}
```

When you only need to **sort** floats, `v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal))` or `f64::total_cmp` is enough — the integer trick is for *keys*.

---

## Next

- [Testing & Cross-Language Parity Fixtures](./02-testing-and-parity-fixtures)
- [egui & eframe](../egui/) — where most of these patterns live
