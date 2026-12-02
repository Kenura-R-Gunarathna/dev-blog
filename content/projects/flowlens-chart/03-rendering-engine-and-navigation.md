---
title: "03. Rendering Engine & Navigation"
date: 2026-12-02
description: "How the FlowLens chart draws: two linked egui_plot panes, a live-follow navigation model with cursor-anchored zoom and axis-strip dragging, chart-type renderers, user-ordered overlays, GPU-textured heatmaps aligned to candles, footprint ladders, merged hover cards, and history paging that shifts every index-based coordinate."
tags: [rust, egui, egui_plot, rendering, navigation, heatmap, footprint]
lang: rust
topic: gui
project: flowlens-chart
---

# 03. Rendering Engine & Navigation

The library-level techniques are in the egui guides ([egui_plot](/languages/rust/egui/02-egui-plot-financial-charts), [custom painting](/languages/rust/egui/03-custom-painting-meshes-and-textures)). This page is about how they fit together in this chart and why.

---

## 1. Layout: Two Plots, One X Axis

```mermaid
flowchart TB
    H["TopBottomPanel: symbol • tf • OHLC • status • Time Tools • INSPECT"]
    subgraph Central["CentralPanel"]
        P["price_plot (Plot 'binance_price_chart')<br/>Y axis right, X labels hidden"]
        S["6 px splitter (1 px visible line)"]
        V["volume_plot (Plot 'binance_volume_chart')<br/>shows time axis, own Y"]
    end
    H --> Central
    P --- S --- V
    P -. "link_axis / link_cursor 'charts_shared_x'" .- V
```

- Height split: `volume_pane_height_pct` clamped to 10–50 %, price pane gets the rest (minimum 150 px). With volume hidden, the price pane takes everything.
- Both plots use `y_axis_min_width(90.0)` so their plotting rectangles stay pixel-aligned (egui_plot otherwise grows each pane's axis independently to its widest label ever drawn).
- X is the **candle index**, not time; labels map indices to times, and time ticks land on round clock times (21-step ladder from 1 minute to 1 month) with day changes emphasised.

---

## 2. Navigation: "Live" Is Derived, Not a Mode

Everything runs once per frame inside the price plot's closure; the volume pane only reads the result.

| Step | What happens |
|---|---|
| 0 | Compute the Y-axis and X-axis strip rects by hand (`plot_ui.response()` covers only the inner plot). Latch an axis drag on press. |
| 1 | Read the window: a forced override (go-to-date, jump-to-live, prepend shift) → first-frame bootstrap at the live edge → otherwise last frame's bounds + built-in drag. |
| 2 | Horizontal scroll pans (pixels → index units). |
| 3 | Zoom around an anchor: the cursor in the plot, or the time under the pointer on the X strip; pinch, scroll and X-strip drag all feed one zoom factor. Width clamped to `[min_visible_candles, max_visible_candles]` (2 for footprint). |
| 4 | **Live follow:** if nothing moved the view this frame and it was live last frame, shift both edges by the number of new candles. |
| 4b | `clamp_view`: a dragged view keeps at most half a screen of empty space before the first candle and after the last. |
| 5 | `sticky_to_latest = x_max >= latest_index`; if live, remember `live_margin = x_max − latest_index`. |
| 6 | Y auto-fits the visible candles (16 % pad below, 4 % above), then the user's `y_zoom_factor` / `y_center_offset` is applied on top. |
| 7 | `set_plot_bounds` directly — no easing. Store in `display_plot_bounds`. |

Consequences users feel:

- The empty space to the right of the last candle is **whatever the user left it at**, and it is preserved as candles arrive.
- Scrolling into history freezes the view there; scrolling back past the last candle re-engages live automatically.
- Double-click on the Y strip resets price zoom; double-click on the X strip resets zoom *and* jumps to live.
- Switching to the footprint chart zooms in to ~16 candles if the view is wider than 25 (ladders are unreadable when zoomed out).
- Every input has a dead-zone (`scroll > 0.05`, `|zoom − 1| > 1e-3`, `drag > 0.01`); trackpad momentum noise otherwise blocked live-follow forever.

A **% mode** button docked bottom-right shows the Y axis and price badges as % change from the leftmost visible close, using one shared `format_price_or_percent` so axis and badges never disagree.

---

## 3. Chart Types as Renderers

```rust
let renderer: Box<dyn ChartRenderer> = match self.config.chart_type {
    ChartType::Candlestick  => Box::new(CandlestickVolumeRenderer),
    ChartType::Footprint    => match self.config.footprint.mode {
        FootprintMode::BidAsk => Box::new(FootprintBidAskRenderer),
        FootprintMode::Delta  => Box::new(FootprintDeltaRenderer),
        FootprintMode::Volume => Box::new(FootprintVolumeRenderer),
    },
    ChartType::Cvd          => Box::new(CvdRenderer),
    ChartType::OpenInterest => Box::new(OpenInterestRenderer { samples: &oi_samples }),
};
```

The same dispatch runs at both panes. Navigation, splitter and overlays are untouched by adding a chart type. For **value** charts (CVD, OI) the main pane's Y axis is a value, not a price: autoscale uses the value series, the axis formatter switches to compact `$1.23M` labels, and price-anchored overlays are skipped.

### The footprint ladder

Per visible bar (culled to the view first):

- a sell cell left and a buy cell right per price level, alpha `0.16 + 0.65 × (level / bar max)` clamped to `[0.16, 0.85]`;
- imbalance levels get a solid amber fill and a corner dot; the POC level a translucent fill and a full-width outline;
- optional mini candle, dashed VAH↔VAL bracket, and a `V: … / D: …` summary box;
- cell numbers only when the cell is at least 28 × 7 px.

It paints through a manual `layer_painter` at `Order::Middle` (text and cells above all plot items), which is why the Inspector window must be pinned to `Order::Foreground`.

---

## 4. Z-Order of Everything in the Price Pane

```mermaid
flowchart TB
    C["ML forecast / scenario rule shading (back)"] --> D["Liquidation heatmap (PlotImage)"]
    D --> E["Chart-type renderer:<br/>own grid lines → queued structure-lab zone fills → MA lines →<br/>candles or footprint → last-price line → crosshair"]
    E --> F["render_ordered_overlays — user-configurable order:<br/>order-book heatmap · EMA ribbon · supply/demand · FVG · big trades ·<br/>market structure · visible-range VP · range VP drawings · custom drawings"]
    F --> G["Candle-pattern labels + hover outline"]
    G --> H["Structure / geometry state strips"]
    H --> I["Scenario overlays (v1, v2, forecast) + their labels"]
    I --> J["Focus highlight (table → chart sync), drawn last"]
```

egui_plot items paint in call order, so this list *is* the z-order. The nine overlays in the middle follow `LayerOrderConfig(Vec<OverlayLayer>)`, which the Inspector's "Layer Order" section edits with move-forward/back buttons. The design rule that made this possible: anything that must sit **between** plot items is a plot item (`PlotImage`, `Polygon`, `Line`), never a manual layer — see [egui custom painting §4](/languages/rust/egui/03-custom-painting-meshes-and-textures#4-z-order-plot-items-vs-manual-layers).

---

## 5. The Order-Book Heatmap

`MarketDepthEngine` keeps a capped history of `HeatmapSnapshot { ts, mid, bins }` from three sources (cold-start seed, live snapshots, or a pre-rasterised matrix from JS). Drawing it:

1. **Fingerprint** history length, first/last timestamps, bin counts, p98, palette, intensity, opacity, bin size and the candle count/last time. Unchanged → reuse the GPU texture.
2. **One column per candle.** The texture's X extent is `[first_bar − 0.5, last_bar + 0.5]` in index space, so it lines up with the candles exactly and pans/zooms with them. Each column takes the latest snapshot at or before its candle's open time (binary search) — a forward fill across gaps.
3. **Candle-anchored gap shift.** If that snapshot is more than 2 minutes older than the candle, or its mid is more than one bin away from the candle's mid, the whole column is shifted by the price difference, so stale liquidity follows price instead of floating in empty space.
4. **Colour:** `t = (min(notional, ceiling) / ceiling)^0.55` through the palette, where `ceiling` comes from the **98th percentile** of all non-zero cells (one spoof order can't wash out the scale) reduced by the intensity slider.
5. Upload with `TextureOptions::LINEAR`, draw as one `PlotImage`.

On top: a DOM ladder of the latest book at the left or right edge (bars up to 80 px), the top walls by notional highlighted, and a hover "matrix inspection" grid (t−1/t/t+1 × 5 price rows) reading actual cell values.

The **liquidation heatmap** (`liq_heatmap.rs`) uses the same texture approach with a viridis scale whose floor is the 25th percentile and whose ceiling is a user-set quantile (0.5–0.995) of the non-empty cells *within 3 % of the visible candles' range* — the near levels set the scale, not far bands.

---

## 6. Hover Cards

One card per hovered candle merges everything under the cursor: OHLCV and change, buy/sell split, footprint stats (POC, value area, imbalance counts), plus sections for any supply/demand zones, FVGs, consolidation zones or geometry-state windows under the pointer. Overlays don't draw their own tooltips; `render_ordered_overlays` *returns* what it found under the cursor and the card code renders it after the plot.

Placement is a pure, tested function: 16 px right of the pointer and 60 px above, flipped to the left at the screen edge (never over the pointer, which would cover the candle being inspected), never above the header. A candle counts as "hovered" only inside its body width and price range (plus a small pad) or over its volume bar — not in the empty space between candles.

---

## 7. History Paging and Index Shifting

Because X is the candle index, adding older candles at the **front** moves everything. `prepend_candles` handles it in one place:

```rust
pub fn prepend_candles(&mut self, mut older: Vec<Candle>) -> usize {
    older.sort_by_key(|c| c.open_time_milliseconds);
    older.dedup_by_key(|c| c.open_time_milliseconds);
    if let Some(first) = self.candles.first().map(|c| c.open_time_milliseconds) {
        older.retain(|c| c.open_time_milliseconds < first);      // only strictly older
    }
    let room = Self::MAX_HELD_CANDLES.saturating_sub(self.candles.len());   // cap: 20,000
    if older.len() > room { older.drain(..older.len() - room); }            // keep the part nearest
    let n = older.len();
    if n == 0 { return 0; }

    // keep candles and footprints index-parallel
    let fps: Vec<_> = older.iter().map(|c| FootprintCandle::from_candle_with_tick(c, imb, va, ts)).collect();
    self.candles.splice(0..0, older);
    self.footprints.splice(0..0, fps);

    // index-based analytics are now wrong: drop them, recompute next frame
    self.structure_lab = structure_lab::Output::default();

    // shift everything stored as a candle index by n
    let by = n as f64;
    /* display_plot_bounds, pending_bounds_override, last_seen_latest_index,
       range_vp_drawings, preview_vp, custom algorithm anchors (shift_x),
       focus_highlight, hovered_candle_index */
    n
}
```

Things placed by **time** (zones from the backend, scenarios, open interest, the heatmap) need no shift — they're converted to indices at draw time. The view doesn't jump: the user keeps looking at the same candles.

The full round trip with the host page — Time Tools request → `takeTimeRequest()` → host fetches → `prependCandles` → `goToTime` — is on [page 05](./05-web-embedding-and-wasm-bridge#6-history-paging-protocol).

---

## 8. Time Tools

A modal (calendar button in the header, or the host's own button on the web) with **Go to Date** (centre on a time at the current zoom) and **Time Range** (fit `[from, to]` with 3 % padding). The calendar maths is plain integer code — Howard Hinnant's `days_from_civil` / `civil_from_days` — with no date library and no egui, so it is fully unit-tested. Times are UTC ms internally and shown in the chart's display time zone (`SetTimezoneOffset`, auto-detected in the browser). Days outside the server's known history (`SetHistoryBounds`) are greyed out.

---

## 9. Table ↔ Chart Sync

In the dashboard, chart panels can be linked to table panels:

- **Table → chart:** clicking a row sends `FocusRegion { start, end, price_min, price_max }`; the chart pans to bracket it and draws a pulsing highlight for 3 s (timed with egui's own clock, since `Instant` doesn't work in wasm).
- **Chart → table:** clicking a zone/FVG box writes its JSON into `last_clicked_region` (read-and-clear by JS); the visible time range is published every frame for viewport highlighting.
