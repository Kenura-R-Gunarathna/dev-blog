---
title: "04. Order-Flow & Market Analytics"
date: 2026-12-02
description: "The maths behind the FlowLens chart's analytics: footprint levels from trades and from OHLCV, POC and 70% value area expansion, 3:1 diagonal imbalances, cumulative volume delta with unknown-data handling, open-interest alignment, volume profiles, big-trade detection, heatmap normalisation, the structure lab ports, candle patterns, and backend vs local analytics."
tags: [rust, trading, order-flow, footprint, volume-profile, cvd, analytics]
lang: rust
topic: gui
project: flowlens-chart
---

# 04. Order-Flow & Market Analytics

Everything on this page is plain Rust over slices — no egui — which is what makes it testable and portable (the footprint and volume-profile rules are kept in 1:1 parity with C++ counterparts in the backend).

---

## 1. Footprint Candles

A footprint bar splits a candle's volume **by price level and by aggressor side**:

```rust
pub struct FootprintLevel {
    pub price: f64,
    pub buy_volume: f64,           // aggressive buyers lifted the ask
    pub sell_volume: f64,          // aggressive sellers hit the bid
    pub is_buy_imbalance: bool,
    pub is_sell_imbalance: bool,
}

pub struct FootprintCandle {
    pub open_time_milliseconds: u64,
    pub open_price: f64, pub high_price: f64, pub low_price: f64, pub close_price: f64,
    pub total_volume: f64,
    pub delta: f64,                // buy - sell
    pub poc_price: f64,            // level with the most volume
    pub vah: f64, pub val: f64,    // value area high / low
    pub buy_imbalance_count: usize,
    pub sell_imbalance_count: usize,
    pub is_trade_accumulated: bool,   // built from real trades, not synthesised
    pub levels: Vec<FootprintLevel>,  // ascending by price
}
```

### From real trades

Each `aggTrade` lands in the forming bar, bucketed to the tick size (default $5 for BTC):

```rust
pub fn add_trade(&mut self, price: f64, qty: f64, is_buyer_maker: bool, tick_size: f64) {
    let ts = if tick_size > 0.0 { tick_size } else { 5.0 };
    let bucket = (price / ts).round() * ts;
    if !self.is_trade_accumulated {          // first real trade: drop the synthetic levels
        self.levels.clear();
        self.total_volume = 0.0;
        self.delta = 0.0;
        self.is_trade_accumulated = true;
    }
    // ... update OHLC from the trade price ...
    match self.levels.iter_mut().find(|l| (l.price - bucket).abs() < 1e-4) {
        Some(lvl) if is_buyer_maker => lvl.sell_volume += qty,   // buyer was maker => seller aggressed
        Some(lvl)                   => lvl.buy_volume += qty,
        None => self.levels.push(FootprintLevel {
            price: bucket,
            buy_volume: if is_buyer_maker { 0.0 } else { qty },
            sell_volume: if is_buyer_maker { qty } else { 0.0 },
            is_buy_imbalance: false, is_sell_imbalance: false,
        }),
    }
}
```

After each trade the UI calls `derive_features` and syncs the candle's close/high/low and volume from the footprint.

### From OHLCV only (historical bars)

Klines carry no per-price data, so history is **synthesised**: the bar's range is split into tick-size levels, volume is weighted by a Gaussian-like curve peaked at the body's midpoint (`exp(−8·d²)`, floor 0.10), and split roughly 65/35 in the bar's direction, with the extreme levels assigned to one side. Only bar-level totals are real here; **the ladder inside a historical bar is illustrative**. The `is_trade_accumulated` flag records which kind a bar is: a later kline update rebuilds a synthetic bar from OHLCV, but only adjusts the OHLC of a bar that holds real trades, so live data is never overwritten by the synthetic version.

### POC, value area and imbalances

```rust
pub fn derive_features(&mut self, imbalance_ratio: f64, value_area_pct: f64) {
    // POC = argmax(buy + sell); delta = Σbuy − Σsell
    // Value area: start at the POC, repeatedly add the bigger neighbour (above or below)
    let target = total_vol * value_area_pct;               // default 70 %
    let (mut lo, mut hi, mut cum) = (poc_idx, poc_idx, poc_vol);
    while cum < target && (lo > 0 || hi + 1 < n) {
        let below = if lo > 0 { vol(lo - 1) } else { -1.0 };
        let above = if hi + 1 < n { vol(hi + 1) } else { -1.0 };
        if above >= below { hi += 1; cum += above } else { lo -= 1; cum += below }
    }
    // Diagonal imbalances (default ratio 3.0):
    //   buy  imbalance at i  ⟺  buy[i]  / sell[i−1] ≥ ratio
    //   sell imbalance at i  ⟺  sell[i] / buy[i+1]  ≥ ratio
}
```

The comparison is **diagonal** (buy at a level vs. sell one level *below*) because a buyer lifting the ask at price P is matched against sellers who were willing to hit the bid one tick lower — that is how order-flow tools define aggressive imbalance.

> [!NOTE]
> Two real bugs lived here. The derivation once hard-coded `(3.0, 0.70)` and ignored the Inspector sliders; and the live-trade handler compared the `usize::MAX` "current bar" sentinel against the vector length *before* resolving it, silently dropping every live trade. See [06](./06-testing-and-lessons).

---

## 2. Big Trades

Volume anomalies drawn as bubbles at the bar's POC (or, without one, between close and the low/high):

- **Detection modes:** taker-volume surge (buy and sell volume separately) or net-delta imbalance (|buy − sell|).
- **Thresholds:** fixed tiers in BTC (the default — no false alarms in quiet chop, still catches whales in a liquidation cascade) or a rolling z-score over a lookback window with three sigma tiers.
- **Tiers** Small / Medium / Large map to radius, badge letter or number, and draw order (big ones on top).

```rust
#[inline(always)]
pub fn classify_sigma(&self, value: f64, mean: f64, std_dev: f64) -> Option<BigTradeTier> {
    let t3 = mean + std_dev * (self.sensitivity + self.tier3_sigma_offset);
    let t2 = mean + std_dev * (self.sensitivity + self.tier2_sigma_offset);
    let t1 = mean + std_dev * self.sensitivity;
    if value > t3 { Some(BigTradeTier::Large) }
    else if value > t2 { Some(BigTradeTier::Medium) }
    else if value > t1 { Some(BigTradeTier::Small) }
    else { None }
}
```

The rolling window uses the **sample** standard deviation (divide by `n − 1`).

---

## 3. Cumulative Volume Delta (CVD)

```rust
/// buy − sell = 2·taker_buy − total; NaN when taker-buy is unknown
pub fn cvd_bar_delta(c: &Candle, unit: CvdUnit) -> f64 {
    let d = 2.0 * c.taker_buy_base_volume - c.base_volume;
    match unit {
        CvdUnit::Base => d,
        CvdUnit::Usd  => d * (c.high_price + c.low_price + c.close_price) / 3.0,   // typical price
    }
}

pub fn compute_cvd(candles: &[Candle], unit: CvdUnit, mode: CvdMode) -> Vec<f64> {
    let mut out = Vec::with_capacity(candles.len());
    let mut sum = f64::NAN;
    let mut day: Option<u64> = None;
    for c in candles {
        let c_day = c.open_time_milliseconds / 86_400_000;
        if mode == CvdMode::Daily && day != Some(c_day) { sum = f64::NAN; }   // restart at UTC midnight
        day = Some(c_day);
        let d = cvd_bar_delta(c, unit);
        if d.is_finite() { sum = if sum.is_nan() { d } else { sum + d }; }
        out.push(sum);
    }
    out
}
```

The `NaN` handling is the interesting part. Bars stored before the server kept the taker split arrive as `null` → `NaN`. Earlier code read them as `0` taker-buy, i.e. **100 % selling**, which bent the whole CVD line downward. Now an unknown bar adds nothing, and the series only starts at the first known bar (values before it are `NaN`, which the renderer skips).

CVD renders as a line with a gradient area fill (a vertex-coloured mesh, alpha 77 → 5) or as bars; the volume pane colours each bar by its delta.

---

## 4. Open Interest on a Candle Axis

OI points come at their own cadence (5m history, 5 s live polls). They're placed only where a candle opens at exactly that time:

```rust
pub fn align_open_interest(candles: &[Candle], points: &[OiPoint]) -> Vec<OiSample> {
    let step = candle_step_ms(candles);
    let mut out = Vec::with_capacity(points.len());
    for (i, p) in points.iter().enumerate() {
        let Ok(idx) = candles.binary_search_by_key(&p.time_ms, |c| c.open_time_milliseconds) else {
            continue;                                   // a 5m point on a 1m chart lands only on 5m-aligned bars
        };
        let prev = i.checked_sub(1).map(|j| points[j]);
        out.push(OiSample {
            idx, point: *p,
            change_usd: prev.map(|q| p.usd - q.usd),
            // a "bar change" only when the previous point is exactly one candle earlier
            bar_change_usd: prev.filter(|q| step > 0 && q.time_ms + step == p.time_ms).map(|q| p.usd - q.usd),
            change_contracts: prev.map(|q| p.contracts - q.contracts),
            bar_change_contracts: prev.filter(|q| step > 0 && q.time_ms + step == p.time_ms).map(|q| p.contracts - q.contracts),
        });
    }
    out
}
```

`upsert_oi_point` keeps the list sorted with a binary search — replace on `Ok(i)`, insert on `Err(i)` — so live polls update the current bar in place, and it drops the oldest points beyond 5,000. The chart reports opened/closed positions from the **contracts** change, not the USD change — USD moves with price even when no position changes.

---

## 5. Volume Profiles

`compute_volume_profile_with_va` (C++ parity) builds a horizontal histogram over a time slice:

1. Collect bars in `[t_start, t_end]`; find the price span.
2. Choose a step ≈ span / target bins (10–500), rounded to the tick size.
3. Spread each bar's volume **uniformly over its [low, high]** bins, split buy/sell by the bar's real taker-buy volume (or 50/50 if unknown).
4. POC = fullest bin; value area expands from the POC toward the larger neighbour until it covers the target % (clamped 10–99 %).

Used three ways:

| Tool | Range | Placement |
|---|---|---|
| **VRVP** (visible range) | Whatever is on screen, recomputed as you pan | Pinned to an edge, offset so it never collides with the DOM ladder |
| **Range VP** | Two clicks on the chart (a small state machine with a live preview) | Inside the range, optional POC extension to the right |
| **Anchored VP** (Script API) | Anchors set from JS | Via the `CustomDrawingAlgorithm` → `Primitive` pipeline |

Display modes (total, buy/sell split, delta) are shared by VRVP and Range VP.

---

## 6. Heatmap Normalisation

Covered visually in [03 §5](./03-rendering-engine-and-navigation#5-the-order-book-heatmap). The numbers: notional per $50 bucket within ±3 % of mid; scale ceiling = p98 of non-zero cells × `((100 − intensity)/100)²`; colour = palette(`(v/ceiling)^0.55`). The 0.55 power curve compresses the noise floor while keeping large resting walls bright and sharp.

---

## 7. Backend Zones: FVG and Supply & Demand

Fair value gaps and supply/demand zones are computed **by the C++ backend** and arrive as one JSON `AnalyticsSnapshot` (timestamps, not indices). The chart converts times to candle indices at draw time and:

- leaves out a zone that ended before the first loaded candle (instead of clamping it onto candle 0),
- draws a *live* zone to the newest candle regardless of its stored end time,
- keeps a psychological round-number line only for live zones,
- carves zones in **steps** as price mitigates them (see the [mesh technique](/languages/rust/egui/03-custom-painting-meshes-and-textures#2-vertex-coloured-meshes-gradients-without-banding)).

When no backend snapshot arrives:

- **Native:** the same C++ engine runs locally as `sf_core.wasm` through [Extism](/languages/rust/extism/01-hosting-wasm-plugins), at most every 500 ms when candles change.
- **Web:** the dashboard runs the module itself and calls `setAnalyticsSnapshot`.

A snapshot from the backend always wins (`analytics_from_backend`), so the two never fight.

---

## 8. The Structure Lab

`structure_lab.rs` (4,100 lines) ports readings from FlowLens's Python research lab. Its own header is candid about their purpose:

> These are for **identifying** zones and shapes, not for forecasting: the research found no direction edge in any of them after costs. What they do carry is size information.

| Layer | Port of |
|---|---|
| Adaptive ATR zig-zag swings with HH/HL/LH/LL/EQH/EQL labels | `adaptive_waves.py` |
| BOS / CHoCH events (internal and swing), tagged by break volume and delta (robust z vs a 30-bar baseline) | market-structure module + C++ edges |
| Fractal pivots (3 and 7 bars) | `swing_pivots.py` |
| Consolidation zones (range score, monotone spline, value-area ratio, overlap merging, IoU) | `consolidation_zones.py`, `range_score.py` |
| Oriented bounding box (angle, aspect, fill) via convex hull | `oriented_box.py` |
| Ramer–Douglas–Peucker path | `path_simplifier.py` |
| Persistent homology: H1 loops of the close path (Vietoris–Rips, written out by hand — no `ripser`) | `persistent_loops.py` |
| Market state from geometry (range / up / down / mixed), 48- and 192-bar windows | `state_study.py` |
| Multi-scale range scanner with log-likelihood-ratio trimming (mean-reversion vs drift models) | research experiments |

Engineering points:

- **Causal by construction:** a pivot exists only from its confirming bar; a zone is computed from the window ending at the last bar. What you see on a past bar is what you'd have seen then.
- **Cost control:** recompute on a new set of candles at once, on live-bar ticks at most every 5 s; heavy loop computation only when a bar is added; geometry strips and the scanner fill in a few windows per frame.
- **Server comparison mode:** the chart can draw the server's (validated) structure, its own, or compute both and produce a diff report.

---

## 9. Candle Patterns

`src/candles/` ports the lab's pattern detectors, all checked against Python/TA-Lib fixtures:

| Layer | Content |
|---|---|
| Single candles / multi-candle | TA-Lib's **61** `CDL*` functions, ported from TA-Lib 0.8.1's C source with its default candle settings — trailing sums rolled the same way so floats match bit for bit |
| Chart patterns | triangle, head & shoulders (+ reverse), double top/bottom, bullish/bearish VCP, bull/bear flag — from swing pivots, scanned causally over history |
| Reversal candles | engulfing / pin candles confirming a Wyckoff spring or upthrust |
| Flat pairs | two opposite candles sharing a flat extreme, classified by wick and by the next candle |
| Range-edge sequences | mined candle sequences that held on later data |
| Candle templates | cosine similarity of the last 5 bars to 6 fixed shapes |
| Motifs | 307 named repeated shapes |

Each layer's tooltip states what the research measured — e.g. multi-candle TA-Lib patterns, written for gapping stock markets, mostly match on 24/7 crypto "by a few cents". Defaults turn on only the layers that are sparse and where the research found *something* (chart patterns, flat pairs, range-edge sequences, templates).

---

## 10. Scenario Overlays

Two overlay formats arrive as JSON from the AI services and are drawn over the price pane with the chart's time axis extended past the last candle (`time_to_x` extrapolates at the bar spacing, since a scenario's route and horizon lie in the future):

- **v1 scenarios:** a route of steps (done / current / pending / late), the structures it touches, and AS_OF / now / horizon markers.
- **v2 trade scenarios** (LangGraph engine): the reaction area, arrow to the target, target and "wrong-if" lines, optional plan entry/stop/target, and the cited nodes. Every price in it is computed by code from IDs, none by the model.
- **ML forecast:** cones, trails and rule flags on their own slot.

Each has per-part layer toggles, and re-sending the same scenario doesn't re-frame the view (tested).
