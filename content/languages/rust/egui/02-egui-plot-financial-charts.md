---
title: "egui_plot for Financial Charts"
date: 2026-12-02
description: "Building a TradingView-style chart with egui_plot 0.30: candlesticks from lines and polygons, an index-based time axis, linked price and volume panes, custom grid spacers and formatters, and replacing built-in zoom/pan with your own live-follow navigation."
tags: [rust, egui, egui_plot, charts, trading]
lang: rust
topic: gui
---

# egui_plot for Financial Charts

`egui_plot` gives you a `Plot` widget: a coordinate system, axes, a grid, and items (lines, polygons, points, text, images). It has no candlestick type — and you don't need one. This guide rebuilds the core of the [FlowLens chart](/projects/flowlens-chart/) price pane step by step.

```toml
[dependencies]
egui = "0.30"
eframe = "0.30"
egui_plot = "0.30"
```

---

## 1. Use Candle Index as X, Not Time

Crypto markets trade 24/7, but exchanges still have outages, and stock markets have nights and weekends. If X were a timestamp, every gap would be an empty hole. The chart uses **x = candle index** (`0, 1, 2, ...`), so bars are always evenly spaced, and converts to time only for labels:

```rust
pub fn idx_to_time_ms(candles: &[Candle], idx: f64) -> i64 { /* interpolate, extrapolate past the ends */ }
pub fn time_ms_to_idx(candles: &[Candle], time_ms: f64) -> f64 { /* inverse */ }
```

Everything stored in plot space (drawings, the view window, highlights) is in index units — which is why prepending older candles must shift all of them (see [the project notes](/projects/flowlens-chart/03-rendering-engine-and-navigation)).

---

## 2. Candlesticks from `Line` + `Polygon`

```rust
use egui_plot::{HLine, Line, LineStyle, PlotPoints, PlotUi, Polygon};

fn render_candles(plot_ui: &mut PlotUi, candles: &[Candle], theme: &Theme, bar_half_width: f64) {
    for (i, candle) in candles.iter().enumerate() {
        let x = i as f64;
        let color = if candle.is_bullish() { theme.bullish } else { theme.bearish };

        // Wick: a vertical line from low to high
        plot_ui.line(Line::new(PlotPoints::new(vec![[x, candle.low_price], [x, candle.high_price]]))
            .color(color).width(1.2));

        // Body: a filled rectangle from open to close
        let top = candle.open_price.max(candle.close_price);
        let mut bottom = candle.open_price.min(candle.close_price);
        if (top - bottom).abs() < 1e-4 { bottom -= 0.5; }      // doji: keep it visible

        plot_ui.polygon(
            Polygon::new(PlotPoints::new(vec![
                [x - bar_half_width, bottom], [x + bar_half_width, bottom],
                [x + bar_half_width, top],    [x - bar_half_width, top],
            ]))
            .fill_color(color)
            .stroke(egui::Stroke::new(1.0, color)),
        );
    }

    // Dashed line at the latest price
    if let Some(last) = candles.last() {
        let c = if last.is_bullish() { theme.bullish } else { theme.bearish };
        plot_ui.hline(HLine::new(last.close_price).color(c).style(LineStyle::dashed_dense()).width(1.0));
    }
}
```

> [!TIP]
> **Cull what's off-screen.** With 20,000 candles held, drawing every one is wasted work. Read `plot_ui.plot_bounds()` and `continue` for bars outside `[min_x - 1, max_x + 1]`. The footprint renderer does exactly this and its frame time stays flat no matter how much history is loaded.

### Moving averages are just lines

The chart's own `compute_sma` re-sums each window (`O(n × period)`), which is fine for MA(7/25/99). A sliding sum does the same in `O(n)`:

```rust
pub fn compute_sma(candles: &[Candle], period: usize) -> Vec<[f64; 2]> {
    if candles.len() < period { return vec![]; }
    let mut out = Vec::with_capacity(candles.len() - period + 1);
    let mut sum: f64 = candles[..period].iter().map(|c| c.close_price).sum();
    out.push([(period - 1) as f64, sum / period as f64]);
    for i in period..candles.len() {
        sum += candles[i].close_price - candles[i - period].close_price;   // O(1) sliding window
        out.push([i as f64, sum / period as f64]);
    }
    out
}

plot_ui.line(Line::new(PlotPoints::new(compute_sma(candles, 25))).color(theme.ema_slow).width(1.1));
```

`PlotPoints::new` takes `Vec<[f64; 2]>`, so returning that shape from indicator functions avoids a conversion step.

---

## 3. Two Panes, One X Axis

Price and volume are **two separate `Plot` widgets** stacked vertically, linked by a shared group id:

```rust
use egui_plot::{CoordinatesFormatter, Corner, HPlacement, Plot};

let price_plot = Plot::new("binance_price_chart")
    .height(price_chart_h)
    .link_axis("charts_shared_x", [true, false])            // share X bounds, not Y
    .link_cursor("charts_shared_x", [true, false].into())   // share the hover line
    .show_axes([false, true])          // hide X labels here; the volume pane shows them
    .show_grid(false)                  // we draw our own grid
    .y_axis_position(HPlacement::Right)
    .y_axis_min_width(90.0)            // see the alignment gotcha below
    .y_axis_formatter(y_axis_price_formatter)
    .x_grid_spacer(make_x_spacer())
    .y_grid_spacer(y_price_grid_spacer)
    .coordinates_formatter(Corner::LeftBottom, CoordinatesFormatter::new(|_, _| String::new()))
    .show_x(false).show_y(false)                 // no built-in hover readout
    .label_formatter(|_, _| String::new())
    .allow_drag([true, false])                   // X drag built-in, Y off
    .allow_zoom(false)                           // zoom is ours (section 5)
    .allow_scroll(false)
    .sharp_grid_lines(true);

let response = price_plot.show(ui, |plot_ui| {
    // draw candles, overlays, crosshair...
});

let volume_plot = Plot::new("binance_volume_chart")
    .height(volume_chart_h)
    .link_axis("charts_shared_x", [true, false])
    .link_cursor("charts_shared_x", [true, false].into())
    .show_axes([true, true])
    .y_axis_min_width(90.0)
    // ...
```

> [!WARNING]
> In egui_plot 0.30, `link_axis` / `link_cursor` take `[bool; 2]` / `Vec2b` (`[link_x, link_y]`). Older examples online pass two plain `bool`s. And both plots must use the **exact same** group string or they silently stop syncing.

### The pixel-alignment gotcha

`y_axis_min_width` is a *floor*. egui_plot remembers the widest Y label each plot has ever drawn and never shrinks back. If the price pane once renders `"105,234.50"` and the volume pane only ever draws `"1.2K"`, their plotting areas end up different widths — and the gridlines and crosshair visibly drift apart between panes. Setting the floor generously on **both** (90 px) means neither ever grows past it.

---

## 4. Custom Axes: Formatters and Grid Spacers

### Labels

A formatter receives a `GridMark` and returns text. With x = index, the time label is a lookup:

```rust
let candles_axis = std::sync::Arc::new(self.candles.clone());
let axis_for_labels = candles_axis.clone();
let tz_offset_ms = self.timezone_offset_minutes as i64 * 60_000;

let x_axis_time_formatter = move |mark: egui_plot::GridMark, _range: &std::ops::RangeInclusive<f64>| {
    let i = mark.value.round();
    if i < 0.0 { String::new() } else { time_axis_label(&axis_for_labels, i as usize, tz_offset_ms) }
};
```

> [!WARNING]
> Type every closure parameter explicitly, even unused ones (`_range: &std::ops::RangeInclusive<f64>`). With `_` and no type, inference picks one specific lifetime and you get *"implementation of `Fn` is not general enough"* — the formatter trait needs a closure that works for **any** lifetime.

`Arc` is used because formatters must be `'static`: the closure can't borrow `self.candles`, so it owns a cheap shared clone.

### "Nice" price steps (1 / 2 / 5 × 10ⁿ)

A grid spacer returns the marks to draw. This is the classic nice-numbers algorithm:

```rust
let y_price_grid_spacer = |input: egui_plot::GridInput| -> Vec<egui_plot::GridMark> {
    let range = input.bounds.1 - input.bounds.0;
    if range <= 0.0 { return vec![]; }
    let raw_step = range / 7.0;                               // aim for ~7 lines
    let magnitude = 10.0_f64.powf(raw_step.log10().floor());
    let normalized = raw_step / magnitude;                    // now in [1, 10)
    let step = if normalized < 1.5 { 1.0 } else if normalized < 3.0 { 2.0 }
               else if normalized < 7.0 { 5.0 } else { 10.0 } * magnitude;
    let mut marks = Vec::new();
    let mut v = (input.bounds.0 / step).ceil() * step;
    while v <= input.bounds.1 {
        marks.push(egui_plot::GridMark { value: v, step_size: step });
        v += step;
    }
    marks
};
```

### Time ticks on round times

For X, ticks should land on round clock times (every 15 min, every hour, at midnight), not every N candles. The chart picks a step from a ladder of 21 candidates (`1m, 5m, 15m, 30m, 1h, ... 1M`) and emits the candle indices where the bucket changes. One more subtlety:

```rust
let make_x_spacer = || {
    let candles = candles_axis.clone();
    move |input: egui_plot::GridInput| -> Vec<egui_plot::GridMark> {
        let marks = time_axis_marks(&candles, input.bounds.0, input.bounds.1, tz_offset_ms, 7);
        // egui_plot only LABELS a mark if its step_size is wide enough on screen.
        // Give every mark the real spacing between ticks, not "1 candle".
        let step = axis_step_size(&marks, input.bounds.0, input.bounds.1);
        marks.into_iter().map(|i| egui_plot::GridMark { value: i as f64, step_size: step }).collect()
    }
};
```

`make_x_spacer` is a *factory* because each `Plot` needs its own closure instance. The same goes for `CoordinatesFormatter`, which isn't `Clone` — build one per plot.

---

## 5. Taking Over Navigation

Built-in zoom/pan is fine for exploring data, but a trading chart needs: a live edge that follows new candles, zoom anchored at the cursor, independent price zoom, axis-strip drag-to-zoom, and limits. The pattern is:

1. Disable built-in zoom/scroll (`allow_zoom(false)`, `allow_scroll(false)`).
2. Each frame, read the current window, apply your own input handling, and **write the result back** with `plot_ui.set_plot_bounds(..)`.
3. Remember what you set (`self.display_plot_bounds`) because other panes and next frame need it.

```rust
price_plot.show(ui, |plot_ui| {
    let latest_index = (self.candles.len() - 1) as f64;

    // Step 1: current window. A forced override (e.g. "jump to live") wins.
    let (mut x_min, mut x_max) = if let Some((lo, hi)) = self.pending_bounds_override.take() {
        (lo, hi)
    } else if self.display_plot_bounds.is_none() {
        let x_max = latest_index + self.live_margin;            // first frame: show the live edge
        (x_max - self.visible_candle_span, x_max)
    } else {
        let b = plot_ui.plot_bounds();                          // last frame + this frame's built-in drag
        (b.min()[0], b.max()[0])
    };
    let mut user_moved = plot_ui.response().dragged();

    // Step 2: horizontal scroll pans (pixels -> index units)
    let scroll_x = plot_ui.ctx().input(|i| i.smooth_scroll_delta.x);
    if pointer_over_plot && scroll_x.abs() > 0.05 {              // dead-zone for trackpad noise
        let per_px = (x_max - x_min) / plot_ui.response().rect.width().max(1.0) as f64;
        let d = -scroll_x as f64 * per_px;
        x_min += d; x_max += d;
        user_moved = true;
    }

    // Step 3: zoom around the cursor
    if let Some(anchor) = price_cursor.map(|p| p.x) {
        let zoom_delta = plot_ui.ctx().input(|i| i.zoom_delta());   // pinch / ctrl+scroll
        if (zoom_delta - 1.0).abs() > 1e-3 {
            let f = 1.0 / zoom_delta as f64;
            let (mut lo, mut hi) = (anchor + (x_min - anchor) * f, anchor + (x_max - anchor) * f);
            let width = (hi - lo).clamp(viewport.min_visible_candles, viewport.max_visible_candles);
            let r = width / (hi - lo);                                   // re-scale if clamped
            lo = anchor + (lo - anchor) * r; hi = anchor + (hi - anchor) * r;
            x_min = lo; x_max = hi;
            user_moved = true;
        }
    }

    // Step 4: live follow — the ONLY thing that moves the view on its own
    if !user_moved && self.sticky_to_latest {
        if let Some(prev) = self.last_seen_latest_index {
            let advance = latest_index - prev;      // how many new candles since last frame
            x_min += advance; x_max += advance;
        }
    }

    // Step 5: "live" is derived, not a mode
    self.sticky_to_latest = x_max >= latest_index;
    if self.sticky_to_latest { self.live_margin = x_max - latest_index; }
    self.last_seen_latest_index = Some(latest_index);

    // Step 6: Y auto-fits the visible candles, with the user's manual zoom on top
    let (lo, hi) = autoscale_y_for_window(&self.candles, x_min, x_max);
    let center = (lo + hi) / 2.0 + self.y_center_offset;
    let half = ((hi - lo) / 2.0).max(0.5) * self.y_zoom_factor;

    // Step 7: apply directly
    let bounds = egui_plot::PlotBounds::from_min_max([x_min, center - half], [x_max, center + half]);
    plot_ui.set_plot_bounds(bounds);
    self.display_plot_bounds = Some(bounds);
});
```

Lessons the chart learned the hard way:

- **Dead-zones on every input.** Trackpad momentum emits tiny non-zero deltas for a while after you stop. Without `> 0.05` / `> 1e-3` thresholds, those set `user_moved = true` every frame and silently block live-follow.
- **No easing.** Lerping toward the target each frame looked smooth but *lost* input: the smoothed (lagging) value was read back next frame as the "current" bounds, so a fraction of every gesture disappeared.
- **Never derive bounds from what's drawn.** Auto-fit computed from the plot's own auto bounds feeds back on itself and blows up over a few frames. Fit to the data (`autoscale_y_for_window` reads candle highs/lows), then set bounds.
- **The follower pane is read-only.** The volume pane reads `self.display_plot_bounds` for X and auto-fits its own Y — it never runs navigation logic, so the two can't fight.

### Axis strips aren't part of the plot `Response`

`plot_ui.response()` covers only the inner plotting rectangle. To make the price labels on the right draggable (TradingView-style vertical zoom), compute the strip's rect yourself:

```rust
let outer_rect = ui.available_rect_before_wrap();       // capture BEFORE .show()
// ... inside the closure:
let inner = *plot_ui.transform().frame();
let y_axis_rect = egui::Rect::from_min_max(egui::pos2(inner.right(), inner.top()),
                                           egui::pos2(outer_rect.right(), inner.bottom()));
let hover = plot_ui.ctx().input(|i| i.pointer.hover_pos());
let over_y_axis = hover.is_some_and(|p| y_axis_rect.contains(p));

// Latch the drag on press so it keeps working if the pointer slips off the strip
if plot_ui.ctx().input(|i| i.pointer.primary_pressed()) {
    self.axis_drag = if over_y_axis { Some(AxisDragKind::Y) } else if over_x_axis { Some(AxisDragKind::X) } else { None };
} else if !plot_ui.ctx().input(|i| i.pointer.primary_down()) {
    self.axis_drag = None;
}
```

---

## 6. Crosshair, Text and Coordinate Conversion

```rust
// A crosshair that reaches into the empty live margin (clamp to bounds, not to the last candle)
if let Some(p) = cursor {
    let b = plot_ui.plot_bounds();
    let x = p.x.clamp(b.min()[0], b.max()[0]);
    let y = p.y.clamp(b.min()[1], b.max()[1]);
    let c = egui::Color32::from_rgba_premultiplied(100, 116, 139, 120);
    plot_ui.hline(HLine::new(y).color(c).style(LineStyle::dashed_dense()).width(0.8));
    plot_ui.vline(VLine::new(x).color(c).style(LineStyle::dashed_dense()).width(0.8));
}

// Text pinned in plot coordinates
plot_ui.text(egui_plot::Text::new(egui_plot::PlotPoint::new(t, price), "POC 76,800")
    .color(color).anchor(egui::Align2::RIGHT_CENTER));

// Plot <-> screen
let screen_pos = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x, y));
let plot_pos = plot_ui.plot_from_screen(pointer_pos);
let pointer = plot_ui.pointer_coordinate();      // Option<PlotPoint> under the mouse
```

`screen_from_plot` is the bridge to custom painting — the subject of the next guide.

---

## 7. Keep Drawing Code Renderer-Agnostic

User-defined drawings in the chart don't call `egui_plot` at all. They return primitives in `(time, price)` space, and one function renders them:

```rust
pub enum Primitive {
    Box { t1: f64, price1: f64, t2: f64, price2: f64, fill_color: [u8; 4], border_color: Option<[u8; 4]>, border_width: f32 },
    Line { t1: f64, price1: f64, t2: f64, price2: f64, color: [u8; 4], width: f32, extend_right: bool, dash_pattern: Option<[f32; 2]> },
    Badge { t: f64, price: f64, text: String, text_color: [u8; 4], bg_color: [u8; 4], anchor_right: bool },
    Polygon { points: Vec<(f64, f64)>, fill_color: [u8; 4] },
}

pub fn render_primitives(plot_ui: &mut PlotUi, primitives: &[Primitive], plot_x_max: f64) {
    for prim in primitives {
        match prim {
            Primitive::Line { t1, price1, t2, price2, color, width, extend_right, dash_pattern } => {
                let x_end = if *extend_right { plot_x_max.max(*t2) } else { *t2 };
                let col = egui::Color32::from_rgba_unmultiplied(color[0], color[1], color[2], color[3]);
                let mut line = Line::new(PlotPoints::new(vec![[*t1, *price1], [x_end, *price2]])).color(col).width(*width);
                if dash_pattern.is_some() { line = line.style(LineStyle::dashed_dense()); }
                plot_ui.line(line);
            }
            // Box -> Polygon, Badge -> Text, Polygon -> Polygon ...
            _ => {}
        }
    }
}
```

Colours are plain `[u8; 4]` so the algorithm module has no egui dependency and is trivially unit-testable.

---

## Next

- [Custom Painting: Layers, Meshes & GPU Textures](./03-custom-painting-meshes-and-textures)
