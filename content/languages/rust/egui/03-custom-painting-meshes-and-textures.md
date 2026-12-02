---
title: "egui: Custom Painting with Layers, Meshes & GPU Textures"
date: 2026-12-02
description: "Going below widgets in egui: layer painters and clip rects, vertex-coloured meshes for banding-free gradients, rasterising an order-book heatmap into one GPU texture with fingerprint caching, and the z-order rules that decide what paints on top of egui_plot items."
tags: [rust, egui, egui_plot, gpu, rendering, heatmap]
lang: rust
topic: gui
---

# egui: Custom Painting with Layers, Meshes & GPU Textures

Widgets and `egui_plot` items cover most needs. For the rest — gradient-filled zones, a footprint ladder with hundreds of cells per bar, a full-screen liquidity heatmap — you paint directly. Examples come from the [FlowLens chart](/projects/flowlens-chart/).

| Technique | Use it for | Cost |
|---|---|---|
| `ui.painter()` shapes | A few circles, lines, rects | One shape each |
| `Mesh` with vertex colours | Gradients, many rectangles batched together | One draw for the whole batch |
| `ColorImage` → texture → `PlotImage` | Dense 2D grids (heatmaps) | One textured quad, re-uploaded only on change |

---

## 1. Painters, Layers and Clipping

Every `Ui` has a `painter()` that draws into the current layer. To paint *under* or *over* other content, ask the context for a painter on a specific layer:

```rust
let layer_id = egui::LayerId::new(egui::Order::Background, egui::Id::new("sd_fvg_gradient_layer"));
plot_ui.ctx().move_to_top(layer_id);          // register it so its order is deterministic
let painter = plot_ui.ctx()
    .layer_painter(layer_id)
    .with_clip_rect(*plot_ui.transform().frame());   // never paint outside the plot area
```

- `Order` decides the band: `Background < Middle < Foreground < Tooltip < Debug`.
- Within a band, layers paint in the order they were registered or moved to top.
- **Always clip** to the plot frame, or zones bleed over axes and neighbouring panes while panning.

Plot coordinates must be converted to screen pixels first:

```rust
let p = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x_idx, price));
painter.circle_filled(p, 3.0, color);
painter.rect_filled(egui::Rect::from_min_max(p0, p1), 1.0, theme.bullish);
painter.text(p, egui::Align2::LEFT_CENTER, "BOS", egui::FontId::proportional(10.0), color);
```

---

## 2. Vertex-Coloured Meshes: Gradients Without Banding

Supply/demand zones fade horizontally from strong to transparent. Drawing many thin rectangles of decreasing alpha would band visibly and cost hundreds of shapes. A **mesh** lets the GPU interpolate colour between vertices — one quad gives a perfectly smooth gradient:

```rust
let mut mesh = egui::Mesh::default();

for &(x_a, x_b, top, bot) in &slices {
    let tl = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x_a, top));
    let tr = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x_b, top));
    let bl = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x_a, bot));
    let br = plot_ui.screen_from_plot(egui_plot::PlotPoint::new(x_b, bot));

    // alpha falls off left -> right across the whole zone
    let t_a = ((x_a - x_start) / total_width).clamp(0.0, 1.0);
    let t_b = ((x_b - x_start) / total_width).clamp(0.0, 1.0);
    let a_a = (alpha_start as f64 * (1.0 - t_a) + alpha_end as f64 * t_a).round() as u8;
    let a_b = (alpha_start as f64 * (1.0 - t_b) + alpha_end as f64 * t_b).round() as u8;
    let left  = egui::Color32::from_rgba_unmultiplied(r, g, b, a_a);
    let right = egui::Color32::from_rgba_unmultiplied(r, g, b, a_b);

    let i0 = mesh.vertices.len() as u32;
    for (pos, color) in [(tl, left), (tr, right), (br, right), (bl, left)] {
        mesh.vertices.push(egui::epaint::Vertex { pos, uv: egui::epaint::WHITE_UV, color });
    }
    // two triangles per quad
    mesh.indices.extend_from_slice(&[i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3]);
}

painter.add(egui::Shape::mesh(mesh));     // one shape for every slice
```

Key points:

- `uv: WHITE_UV` samples egui's built-in white pixel, so the vertex colour shows through unchanged — "untextured" geometry.
- Indices are `u32` offsets into `vertices`; each quad is two triangles `(0,1,2)` and `(0,2,3)`.
- Batch everything into **one** mesh before `painter.add`; shapes are the unit of work.
- `from_rgba_unmultiplied` takes "normal" alpha; egui stores colours premultiplied internally.

### The "stepped" zone

A zone that price has partly eaten into shouldn't stay a full rectangle. The chart builds `slices` that *step*: each time price mitigates part of the zone at candle `s.idx`, the top (demand) or bottom (supply) moves, and a new slice starts:

```rust
let mut slices: Vec<(f64, f64, f64, f64)> = Vec::new();   // (x_left, x_right, top, bottom)
let mut x_curr = x_start;
let mut cur_top = original_top;
for s in steps {                                           // demand zone: the top gets carved down
    let step_x = s.idx as f64 - 0.4;
    if step_x > x_curr && step_x < x_end {
        slices.push((x_curr, step_x, cur_top, original_bottom));
        x_curr = step_x;
    }
    if step_x <= x_end { cur_top = s.top; }
}
if x_curr < x_end { slices.push((x_curr, x_end, cur_top, original_bottom)); }
```

The mesh code above then draws all slices as one gradient. Same technique paints the CVD chart's area fill (alpha `77 → 5` from the line down to the bottom of the pane).

---

## 3. Heatmaps: Rasterise Once, Draw One Textured Quad

An order-book heatmap is a grid: one column per candle, one row per $50 price bucket — easily 1,500 × 400 cells. Painting each cell as a rect would be 600,000 shapes per frame. Instead:

1. Rasterise the grid into an `egui::ColorImage` on the CPU.
2. Upload it as a texture with `ctx.load_texture(..)`.
3. Draw it as a single `PlotImage` stretched over the right plot rectangle.
4. Only redo 1–2 when the data actually changed.

```rust
pub struct HeatmapTextureCache {
    pub handle: Option<egui::TextureHandle>,
    pub fingerprint: u64,
    pub x_start: f64, pub x_end: f64,     // plot-space extent of the image
    pub y_min: f64,   pub y_max: f64,
    pub cols: usize,
    pub start_bar_idx: usize,
}

pub fn ensure_texture(&mut self, ctx: &egui::Context, candles: &[Candle], config: &HeatmapConfig) {
    use std::hash::{Hash, Hasher};

    // --- 1. Cheap fingerprint of everything that affects the pixels ---
    let mut h = std::collections::hash_map::DefaultHasher::new();
    self.history.len().hash(&mut h);
    if let Some(s) = self.history.last() { s.ts.hash(&mut h); s.bins.len().hash(&mut h); }
    self.p98_depth.to_bits().hash(&mut h);
    (config.palette as u8).hash(&mut h);
    config.intensity.to_bits().hash(&mut h);
    candles.len().hash(&mut h);
    let fingerprint = h.finish();
    if self.texture_cache.fingerprint == fingerprint && self.texture_cache.handle.is_some() {
        return;                                            // nothing changed: reuse the GPU texture
    }

    // --- 2. Rasterise ---
    let num_rows = (((y_max - y_min) / bin_usd).round() as usize).clamp(1, 2048);
    let mut image = egui::ColorImage::new([cols, num_rows], egui::Color32::TRANSPARENT);
    let ceiling = self.clip_ceiling(config.intensity);
    for c in 0..cols {
        let snap = /* the depth snapshot for candle c */;
        for bin in &snap.bins {
            let row = ((bin.price - y_min) / bin_usd).floor() as isize;
            if row < 0 || row as usize >= num_rows { continue; }
            let img_row = (num_rows - 1) - row as usize;     // images are top-down, prices bottom-up
            // power curve: hide baseline noise, keep big resting walls bright
            let t = (bin.notional.min(ceiling) / ceiling.max(1.0)).clamp(0.0, 1.0).powf(0.55);
            image.pixels[img_row * cols + c] = config.palette.color(t, config.opacity);
        }
    }

    // --- 3. Upload (LINEAR = smooth blending between cells) ---
    let handle = ctx.load_texture("orderbook_heatmap_stream", image, egui::TextureOptions::LINEAR);
    self.texture_cache = HeatmapTextureCache { handle: Some(handle), fingerprint, x_start, x_end, y_min, y_max, cols, start_bar_idx };
}
```

Then each frame, inside the plot:

```rust
if let Some(ref handle) = engine.texture_cache.handle {
    let tc = &engine.texture_cache;
    let center = egui_plot::PlotPoint::new((tc.x_start + tc.x_end) * 0.5, (tc.y_min + tc.y_max) * 0.5);
    let size = egui::vec2((tc.x_end - tc.x_start) as f32, (tc.y_max - tc.y_min) as f32);
    plot_ui.image(egui_plot::PlotImage::new(handle.id(), center, size).allow_hover(false));
}
```

`PlotImage` takes its size in **plot units**, so the texture pans and zooms with the candles for free — no per-frame re-rasterising when the user scrolls.

### Normalise against a percentile, not the max

One spoofed 500 BTC order would make the raw maximum huge and turn every normal level near-black. The engine normalises against the **98th percentile** of non-zero cells, then lets an "intensity" slider lower the ceiling:

```rust
pub fn compute_p98(&mut self) -> f64 {
    let mut values: Vec<f64> = self.history.iter()
        .flat_map(|s| s.bins.iter().map(|b| b.notional))
        .filter(|&v| v > 0.0).collect();
    if values.is_empty() { self.p98_depth = 1.0; return 1.0; }
    values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let idx = ((values.len() - 1) as f64 * 0.98).floor() as usize;
    self.p98_depth = values[idx].max(1.0);
    self.p98_depth
}

pub fn clip_ceiling(&self, intensity: f64) -> f64 {
    let f = ((100.0 - intensity.clamp(0.0, 100.0)) / 100.0).max(0.02);
    self.p98_depth * f * f            // squared: the slider feels linear to the eye
}
```

### Palettes as colour stops

```rust
pub fn lerp_stops(stops: &[[u8; 3]], t: f64) -> [u8; 3] {
    let n = stops.len().saturating_sub(1);
    if n == 0 {
        return stops.first().copied().unwrap_or([0, 0, 0]);   // 0 or 1 stops: nothing to blend
    }
    let scaled = t.clamp(0.0, 1.0) * n as f64;
    let i = (scaled.floor() as usize).min(n - 1);
    let f = (scaled - i as f64) as f32;
    let (a, b) = (stops[i], stops[i + 1]);
    [
        (a[0] as f32 + (b[0] as f32 - a[0] as f32) * f).round() as u8,
        (a[1] as f32 + (b[1] as f32 - a[1] as f32) * f).round() as u8,
        (a[2] as f32 + (b[2] as f32 - a[2] as f32) * f).round() as u8,
    ]
}
```

Viridis, inferno, "TapeDelta" etc. are just different `&'static [[u8; 3]]` tables.

---

## 4. Z-Order: Plot Items vs Manual Layers

This is the most important rule on the page, learned from a real bug.

> [!WARNING]
> `egui_plot` items (`plot_ui.line`, `.polygon`, `.image`, ...) are painted **in call order** from one internal list inside the plot's own layer. A manual `layer_painter(..)` lives in a **different layer**. No combination of `Order` and `move_to_top` reliably slots a manual layer *between* two plot items.

The order-book heatmap was first blitted through a manual `Background` layer, and its position relative to the candles could not be controlled. The fix was to make it a plot item (`PlotImage`) so it takes part in the same call-ordered list as everything else. The price pane's closure now reads top to bottom as a z-order:

```rust
// Inside price_plot.show(..), simplified:
structure_lab::queue_background(..);       // consolidation-zone fills: behind the candles
self.liq_heat.render(plot_ui);             // liquidation heatmap (PlotImage): behind the candles
renderer.render_price_pane(plot_ui, ..);   // candles / footprint (lines, polygons)
render_ordered_overlays(plot_ui, ..);      // order-book heatmap, EMA ribbon, zones, FVGs, volume
                                           //   profiles, drawings: in the user's chosen order
candles::view::render(plot_ui, ..);        // pattern labels on top
```

Rules of thumb:

- Must sit **between** plot items? Make it a plot item and order the calls.
- Must sit **above everything** in the plot (labels, badges, footprint text)? A manual layer at `Order::Middle`/`Foreground` is fine.
- Must sit **under everything**, including the grid? A `Background` layer works.
- And floating windows must be pinned to `Order::Foreground` if any of your chart layers use `Middle` (see [the previous guide](./01-immediate-mode-and-eframe-app#4-floating-windows-and-why-paint-order-matters)).

### User-configurable overlay order

Because plot items paint in call order, letting the user reorder overlays is just iterating a list:

```rust
#[derive(Clone, Debug, PartialEq)]
pub struct LayerOrderConfig(pub Vec<OverlayLayer>);

impl LayerOrderConfig {
    pub fn move_forward(&mut self, i: usize)  { if i + 1 < self.0.len() { self.0.swap(i, i + 1); } }
    pub fn move_backward(&mut self, i: usize) { if i > 0 { self.0.swap(i, i - 1); } }
}

for layer in &config.layer_order.0 {
    match layer {
        OverlayLayer::Heatmap      => render_heatmap_overlay(plot_ui, ...),
        OverlayLayer::SupplyDemand => render_supply_demand_overlay(plot_ui, ...),
        OverlayLayer::Fvg          => render_fvg_overlay(plot_ui, ...),
        OverlayLayer::Vrvp         => render_vrvp_overlay(plot_ui, ...),
        // ...
    }
}
```

---

## 5. A Checklist for Fast Custom Rendering

- **Cull** to the visible X range before any per-bar work.
- **Batch** into one `Mesh` instead of many shapes.
- **Rasterise** dense grids into a texture; draw one quad.
- **Fingerprint** the inputs; skip re-upload when unchanged (`f64::to_bits()` makes floats hashable).
- **Clip** every manual painter to `plot_ui.transform().frame()`.
- **Gate text** on available space (the footprint only draws cell numbers when `cell_w >= 28.0 && cell_h >= 7.0`).

---

## Next

- [eframe on the Web](./04-eframe-on-the-web)
