---
title: "egui: Immediate Mode & the eframe App Loop"
date: 2026-12-02
description: "How egui's immediate-mode model works in a real app: the eframe::App update loop, panels, floating windows and paint order, widgets bound directly to state, theming with Visuals, hover cards, icon fonts, borrow-checker workarounds, and draining a channel from background threads every frame."
tags: [rust, egui, eframe, gui, immediate-mode]
lang: rust
topic: gui
---

# egui: Immediate Mode & the eframe App Loop

This guide teaches egui through the [FlowLens chart](/projects/flowlens-chart/), a trading chart whose entire UI — header bar, a 20-section settings window, two linked plots, hover cards, a date picker — lives in one `eframe::App::update` method.

---

## 1. Immediate Mode in One Paragraph

In a *retained-mode* toolkit (Qt, GTK, the DOM) you build a tree of widget objects once, then mutate them and register callbacks. In egui there is no widget tree to keep in sync. Every frame you call functions like `ui.checkbox(&mut self.flag, "label")`; egui lays the widget out, draws it, reads this frame's input, **writes the new value straight into your variable**, and returns a `Response`. Your struct *is* the UI state.

```rust
// The checkbox reads AND writes `self.config.fvg.enabled` — no callback, no sync code.
ui.checkbox(&mut self.config.fvg.enabled, "Enable FVG Overlay");
if self.config.fvg.enabled {
    // Shown or hidden simply by whether this code runs this frame.
    ui.checkbox(&mut self.config.fvg.show_bullish, "Show Bullish Gaps");
}
```

The cost is that your code runs every frame (60+ times a second while animating), so expensive work must be cached — see section 8.

---

## 2. The `eframe::App` Skeleton

```rust
impl eframe::App for TradingApplication {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // 1. Styling for this frame
        // 2. Floating windows (settings inspector)
        // 3. Drain incoming data from other threads
        // 4. Cached recomputation (only when inputs changed)
        // 5. ctx.request_repaint() — keep animating while live data flows
        // 6. Panels: TopBottomPanel (header) then CentralPanel (the charts)
        // 7. Hover cards / tooltips on top
    }
}
```

That is literally the order the chart's `update` runs in. Two rules drive it:

- **Side panels before the central panel.** `TopBottomPanel` / `SidePanel` claim their space first; `CentralPanel` takes whatever is left.
- **Data before drawing.** Drain the channel near the top so this frame draws the newest candles.

---

## 3. Panels and Layout

```rust
let theme = self.config.theme;

egui::TopBottomPanel::top("header_panel")          // the string is a stable Id
    .frame(egui::Frame::none().fill(theme.panel).inner_margin(egui::Margin::symmetric(14.0, 7.0)))
    .show(ctx, |ui| {
        ui.horizontal(|ui| {
            ui.label(egui::RichText::new(&self.config.network.symbol).strong().color(theme.text_white).size(13.5));
            ui.colored_label(theme.text_muted, "•");
            ui.label(egui::RichText::new(&self.config.network.timeframe).color(theme.text_muted).size(12.5));

            // Everything after this point is laid out from the RIGHT edge inward
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                ui.colored_label(theme.text_muted, &self.status_message);
            });
        });
    });

egui::CentralPanel::default()
    .frame(egui::Frame::none().fill(theme.bg).inner_margin(egui::Margin { left: 6.0, right: 28.0, top: 6.0, bottom: 24.0 }))
    .show(ctx, |ui| {
        let available_h = ui.available_height();
        // split the height between a price plot and a volume plot ...
    });
```

- `ui.horizontal` / `ui.vertical` stack children; `with_layout(right_to_left(..))` is how you right-align a group.
- `Frame::none()` drops egui's default padding and background so you control every pixel (`inner_margin`, `fill`).
- `ui.add_space(8.0)` inserts fixed gaps; `ui.available_height()` / `available_rect_before_wrap()` tell you what is left.

### A draggable splitter between two panes

There's no splitter widget; allocate a thin strip that senses dragging and adjust a ratio:

```rust
let (splitter_rect, splitter_response) = ui.allocate_exact_size(
    egui::vec2(ui.available_width(), 6.0),   // 6px invisible hit area
    egui::Sense::click_and_drag(),
);
if splitter_response.hovered() || splitter_response.dragged() {
    ui.ctx().set_cursor_icon(egui::CursorIcon::ResizeVertical);
}
if splitter_response.dragged() {
    let delta_pct = -splitter_response.drag_delta().y / available_h;
    self.config.layout.volume_pane_height_pct =
        (self.config.layout.volume_pane_height_pct + delta_pct).clamp(0.10, 0.50);
}
// Draw only a 1px line in the middle of the 6px hit area
let line_color = if splitter_response.dragged() { theme.bullish }
                 else if splitter_response.hovered() { theme.text_white }
                 else { self.config.layout.grid_line_color };
ui.painter().hline(splitter_rect.x_range(), splitter_rect.center().y, egui::Stroke::new(1.0, line_color));
```

A big invisible hit area with a thin visible line is the trick for any "grab handle": easy to hit, still visually quiet.

---

## 4. Floating Windows (and Why Paint Order Matters)

The settings "State Inspector" is an `egui::Window`. Three details from the real code:

```rust
if self.show_inspector {
    // (a) copy the flag out — see "borrow checker" below
    let mut show_inspector = self.show_inspector;

    egui::Window::new("State Inspector")
        // (b) always above chart layers that paint at Order::Middle
        .order(egui::Order::Foreground)
        .open(&mut show_inspector)                    // adds a close (X) button
        .default_pos(egui::pos2(20.0, 45.0))
        .default_width(340.0)
        .resizable(true)
        .frame(
            egui::Frame::window(&ctx.style())
                .fill(egui::Color32::from_rgb(18, 20, 26))
                .stroke(egui::Stroke::new(1.0, egui::Color32::from_rgb(45, 50, 65)))
                .rounding(egui::Rounding::same(8.0))
                .shadow(egui::epaint::Shadow { offset: egui::vec2(0.0, 4.0), blur: 16.0, spread: 0.0,
                                               color: egui::Color32::from_black_alpha(160) }),
        )
        .show(ctx, |ui| {
            ui.collapsing("Fair Value Gaps (FVG) Options", |ui| {
                ui.checkbox(&mut self.config.fvg.enabled, "Enable FVG Overlay");
                // ...
            });
        });

    // (c) write the flag back after the closure has released its borrow of `self`
    self.show_inspector = show_inspector;
}
```

**(b) Paint order.** egui paints in layers: `Order::Background` → `Middle` → `Foreground` → `Tooltip` → `Debug`. Within one order, *whatever registered later in the frame wins*. The chart's footprint ladders paint into `Order::Middle` layers that are created *after* the window (deeper in the central panel), so a default window ended up underneath them. Pinning the window to `Order::Foreground` fixes it regardless of call order.

**(a)/(c) The borrow checker.** `.open(&mut self.show_inspector)` would hold a mutable borrow of one field for the whole builder chain, while the `.show(..)` closure also needs `&mut self` to edit other fields. Copying the flag into a local, passing `&mut local`, and writing it back afterwards sidesteps the overlapping borrows. This "copy out, edit, write back" trick comes up constantly in egui code.

---

## 5. The Widget Toolbox

All of these bind directly to fields:

```rust
// Toggle
ui.checkbox(&mut self.config.footprint.show_poc, "Highlight POC (Point of Control)");

// Numeric slider with a range
ui.add(egui::Slider::new(&mut self.config.footprint.imbalance_ratio, 1.5..=5.0).text("Imbalance Ratio"));
ui.add(egui::Slider::new(&mut self.config.supply_demand.min_base, 2..=6).text("Min Base Candles"));

// Dropdown over an enum
egui::ComboBox::from_id_salt("inspector_fp_submode_combo")       // unique id: two combos must not collide
    .selected_text(match self.config.footprint.mode {
        FootprintMode::BidAsk => "Bid × Ask",
        FootprintMode::Delta  => "Delta",
        FootprintMode::Volume => "Volume",
    })
    .show_ui(ui, |ui| {
        ui.selectable_value(&mut self.config.footprint.mode, FootprintMode::BidAsk, "Bid × Ask");
        ui.selectable_value(&mut self.config.footprint.mode, FootprintMode::Delta,  "Delta");
        ui.selectable_value(&mut self.config.footprint.mode, FootprintMode::Volume, "Volume");
    });

// Free-form number editing by dragging
ui.add(egui::DragValue::new(&mut value).speed(0.1));

// Colour picker
ui.color_edit_button_srgba(&mut self.config.theme.bullish);

// Collapsible section
ui.collapsing("Supply & Demand Zone Options", |ui| { /* ... */ });

// Button with an icon + tooltip
let btn = ui.add(
    egui::Button::new(egui::RichText::new(egui_phosphor::regular::CALENDAR_DOTS).size(15.0))
        .fill(if self.time_tools.open { theme.panel_alt } else { egui::Color32::TRANSPARENT })
        .stroke(egui::Stroke::NONE),
).on_hover_text("Time Tools");
if btn.clicked() { self.time_tools.open = !self.time_tools.open; }
```

> [!TIP]
> egui identifies widgets that keep internal state (combo boxes, collapsing headers, windows, scroll areas) by an `Id` derived from their label or salt. Two `ComboBox`es with the same label in the same parent will fight over state — give each a unique `from_id_salt`.

### A tiny reflection trait for debug panels

The chart defines its own trait so any value can render itself in the inspector, read-only or editable:

```rust
pub trait EguiInspect {
    fn inspect(&self, label: &str, ui: &mut egui::Ui);
    fn inspect_mut(&mut self, label: &str, ui: &mut egui::Ui) { self.inspect(label, ui); }
}

impl EguiInspect for f64 {
    fn inspect(&self, label: &str, ui: &mut egui::Ui) {
        ui.horizontal(|ui| { ui.label(label); ui.monospace(format!("{:.4}", self)); });
    }
    fn inspect_mut(&mut self, label: &str, ui: &mut egui::Ui) {
        ui.horizontal(|ui| { ui.label(label); ui.add(egui::DragValue::new(self).speed(0.1)); });
    }
}

impl EguiInspect for egui::Color32 {
    fn inspect_mut(&mut self, label: &str, ui: &mut egui::Ui) {
        ui.horizontal(|ui| {
            ui.label(label);
            ui.color_edit_button_srgba(self);
            ui.monospace(format!("#{:02X}{:02X}{:02X}", self.r(), self.g(), self.b()));
        });
    }
    fn inspect(&self, label: &str, ui: &mut egui::Ui) { /* disabled colour button + RGB text */ }
}
```

Composite types (`Theme`, `Candle`) implement it by calling `.inspect_mut(..)` on each field inside `ui.collapsing(..)` — a live theme editor in a few dozen lines.

---

## 6. Theming with `Visuals`

```rust
let mut visuals = egui::Visuals::dark();
visuals.panel_fill = theme.panel;
visuals.window_fill = theme.bg;
visuals.extreme_bg_color = theme.bg;                         // text edits, plot backgrounds
visuals.override_text_color = Some(theme.text_white);
visuals.widgets.noninteractive.bg_stroke = egui::Stroke::NONE;  // no frame around the plots
visuals.widgets.noninteractive.fg_stroke = egui::Stroke::new(1.0, theme.text_muted);
visuals.window_stroke = egui::Stroke::NONE;
ctx.set_visuals(visuals);
```

Calling `set_visuals` every frame is fine and means a theme edited in the inspector applies instantly.

### Icons: embed a font, don't rely on emoji

```rust
pub fn install_phosphor_fonts(ctx: &egui::Context) {
    let mut fonts = egui::FontDefinitions::default();
    egui_phosphor::add_to_fonts(&mut fonts, egui_phosphor::Variant::Regular);
    ctx.set_fonts(fonts);
}
// later
ui.label(format!("{} Chart Type", egui_phosphor::regular::CHART_BAR));
```

A real bug motivated this: a Unicode `●` status dot looked fine natively (the OS supplied a fallback font) but rendered as a tofu box in the browser, where egui only has its bundled fonts. The fix for simple shapes is to **paint** them instead of typing them:

```rust
let (rect, _) = ui.allocate_exact_size(egui::vec2(10.0, 14.0), egui::Sense::hover());
ui.painter().circle_filled(rect.center(), 3.5, dot_color);
```

---

## 7. Hover Cards with `egui::Area`

Tooltips that follow the pointer are a floating `Area` on the `Tooltip` order:

```rust
pub fn show_card(ctx: &egui::Context, id: &'static str, pointer: egui::Pos2,
                 add_contents: impl FnOnce(&mut egui::Ui)) {
    egui::Area::new(egui::Id::new(id))
        .fixed_pos(card_pos(pointer, ctx.screen_rect()))   // pure fn: flips left at the screen edge
        .order(egui::Order::Tooltip)
        .interactable(false)                               // click-through
        .fade_in(false)
        .show(ctx, |ui| {
            egui::Frame::popup(&ctx.style())
                .fill(egui::Color32::from_rgb(15, 20, 29))
                .rounding(egui::Rounding::same(6.0))
                .inner_margin(egui::Margin::same(12.0))
                .show(ui, |ui| {
                    ui.set_width(240.0);
                    add_contents(ui);
                });
        });
}
```

`fade_in(false)` fixes a subtle immediate-mode artefact: egui fades in an `Area` that wasn't drawn last frame. A card wanted on one frame and not the next (jittering at the last candle) never finished fading and looked half-transparent.

---

## 8. Feeding the UI from Other Threads

`update()` runs on the UI thread. Network code runs elsewhere (Tokio tasks natively, JS callbacks in the browser). They talk through a `crossbeam_channel`; the UI drains it without blocking:

```rust
// Startup
let (event_sender, event_receiver) = crossbeam_channel::unbounded::<MarketEvent>();
// give `event_sender` clones to producers, `event_receiver` to the app

// Every frame, inside update()
while let Ok(event) = self.event_receiver.try_recv() {
    match event {
        MarketEvent::LiveCandleTick(c) => { /* merge into self.candles */ }
        MarketEvent::ConnectionStatusMessage(msg) => self.status_message = msg,
        // ...
    }
}

ctx.request_repaint();   // keep frames coming while data streams in
```

- `try_recv` never blocks, so a quiet socket can't freeze the UI.
- egui only repaints on input by default. A live chart calls `ctx.request_repaint()` every frame; a calmer app can have the *producer* call `ctx.request_repaint()` (the `Context` is `Clone + Send`) after sending, or use `request_repaint_after(Duration)`.

The producer side is covered in [Bridging Async Tasks and the UI Thread](../tokio/02-bridging-async-and-ui-threads).

### Time inside the UI

Use egui's own clock for UI timing — `std::time::Instant` panics on `wasm32-unknown-unknown`:

```rust
let now = ctx.input(|i| i.time);            // seconds since app start, works on web
if now - self.structure_lab_at > 5.0 { /* recompute at most every 5s while live */ }
```

### Cache expensive work behind a key

Recomputing analytics every frame would burn the CPU. The chart keys each cache on a cheap fingerprint of its inputs and only recomputes when it changes (trimmed from `ensure_structure_lab`):

```rust
pub fn ensure_structure_lab(&mut self, now: f64) {
    const LIVE_TICK_RECOMPUTE_S: f64 = 5.0;
    let (Some(first), Some(last)) = (self.candles.first(), self.candles.last()) else { return };
    let key = (self.candles.len(), first.open_time_milliseconds, last.open_time_milliseconds,
               last.close_price.to_bits(), last.high_price.to_bits(), last.low_price.to_bits());
    if key == self.structure_lab_key { return; }

    // Only the live (still-forming) bar moved: throttle to once every 5 s
    let same_candles = (key.0, key.1, key.2) == (self.structure_lab_key.0, self.structure_lab_key.1, self.structure_lab_key.2);
    if same_candles && now - self.structure_lab_at < LIVE_TICK_RECOMPUTE_S { return; }

    // A whole new set of candles is a long computation on the browser's only thread:
    // this frame just raises a "computing" chip, the NEXT frame does the work.
    let one_bar_added = key.0 == self.structure_lab_key.0.wrapping_add(1) && key.1 == self.structure_lab_key.1;
    if !same_candles && !one_bar_added && !self.structure_lab_pending {
        self.structure_lab_pending = true;
        return;
    }
    self.structure_lab_pending = false;
    self.structure_lab = structure_lab::compute_with(&self.candles, /* ... */);
    self.structure_lab_key = key;
    self.structure_lab_at = now;
}
```

Three ideas worth stealing:

- **`f64::to_bits()`** turns a float into a comparable `u64`, so floats can go into tuple keys.
- **Two-frame "busy" indicator.** In immediate mode a frame that does 300 ms of work shows nothing new until it finishes. Flag first, draw the chip, compute on the next frame — the user sees feedback before the stall.
- **Amortise.** Truly incremental work (a multi-scale range scanner) runs *a few windows per frame* (`self.range_scan.step(&self.candles, tf, 4, ..)`) so it fills in over a second or two without ever stalling a frame.

---

## Next

- [egui_plot for Financial Charts](./02-egui-plot-financial-charts)
