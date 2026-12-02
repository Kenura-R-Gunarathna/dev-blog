---
title: "egui: Core Concepts"
date: 2026-12-02
description: "The building blocks of egui explained for beginners: Context, Ui and Response, the immediate-mode frame lifecycle, Ids, Sense, layouts, containers and layers, the Painter, per-widget memory, styling, fonts and textures, the repaint model, how egui relates to eframe and its backends, and egui_plot basics."
tags: [rust, egui, eframe, egui_plot, gui, basics]
lang: rust
topic: gui
---

# egui: Core Concepts

Before the bigger guides, here are the ideas everything in egui is built from. Examples target **egui / eframe / egui_plot 0.30**.

---

## 1. The Three Types You Touch Constantly

| Type | What it is | You get it from |
|---|---|---|
| `egui::Context` | The whole GUI: input state, memory, fonts, textures, layers. Cheap to clone, `Send + Sync`. | `update(&mut self, ctx, ..)` |
| `egui::Ui` | A *region* you are laying widgets into, with a cursor that advances as you add things. | `CentralPanel::show(ctx, \|ui\| ..)`, `ui.horizontal(\|ui\| ..)`, ... |
| `egui::Response` | What happened to one widget *this frame*: clicked, hovered, dragged, its rect. | Returned by every widget call |

```rust
egui::CentralPanel::default().show(ctx, |ui| {     // ctx -> a Ui for the central area
    let response = ui.button("Save");               // Ui -> a widget -> Response
    if response.clicked() {
        println!("saved");
    }
});
```

---

## 2. The Frame Lifecycle

egui is **immediate mode**: there is no retained widget tree. Each frame your code describes the whole UI again.

```mermaid
flowchart LR
    I["Raw input<br/>mouse, keys, time"] --> B["ctx.begin_pass"]
    B --> U["Your update code<br/>panels, widgets"]
    U --> S["Shapes per layer"]
    S --> T["Tessellate into triangles"]
    T --> P["Backend paints<br/>glow or wgpu"]
    P --> O["Platform output<br/>cursor, clipboard, repaint request"]
```

Consequences:

- Widgets read **and** write your data directly: `ui.checkbox(&mut self.enabled, "On")`.
- Showing or hiding something is just running or not running that code this frame.
- Anything expensive must be cached in your own struct — your code runs every frame.
- Layout happens in one pass, so a widget can't know the size of something added *after* it. egui sometimes uses last frame's sizes for this (one-frame lag you may notice when sizes change).

---

## 3. Ids: How Stateless Code Keeps State

A collapsing header has to remember if it's open; a scroll area remembers its offset; a window its position. Since there is no widget object, egui stores that state in its **memory**, keyed by an `Id`.

- An `Id` is a hash — usually of a label or salt, combined with the parent's id.
- Two stateful widgets with the same id in the same parent **share** state, and egui shows a red warning in debug builds.

```rust
// Two combo boxes with identical labels would clash; give each a salt
egui::ComboBox::from_id_salt("left_tf").selected_text(&self.left).show_ui(ui, |ui| { /* ... */ });
egui::ComboBox::from_id_salt("right_tf").selected_text(&self.right).show_ui(ui, |ui| { /* ... */ });

// Inside a loop, scope ids by the loop index
for (i, item) in self.items.iter_mut().enumerate() {
    ui.push_id(i, |ui| {
        ui.collapsing(&item.name, |ui| { ui.label(&item.details); });
    });
}
```

Plain buttons and labels don't need ids — they have no state between frames.

---

## 4. Sense and Response

When you allocate space, a `Sense` says which interactions you care about: `Sense::hover()`, `Sense::click()`, `Sense::drag()`, `Sense::click_and_drag()`.

```rust
let (rect, response) = ui.allocate_exact_size(egui::vec2(120.0, 40.0), egui::Sense::click_and_drag());

if response.hovered()        { ui.ctx().set_cursor_icon(egui::CursorIcon::Grab); }
if response.clicked()        { println!("clicked"); }
if response.double_clicked() { println!("double"); }
if response.dragged()        { let d: egui::Vec2 = response.drag_delta(); println!("moved by {d:?}"); }

let response = response.on_hover_text("Drag me");   // tooltip; returns the Response again
ui.painter().rect_filled(rect, 4.0, egui::Color32::DARK_BLUE);
```

| Method | True when |
|---|---|
| `clicked()` | Primary button released on it this frame |
| `hovered()` | Pointer is over it (and nothing on top) |
| `dragged()` | A drag that started on it is in progress |
| `drag_delta()` | How far the pointer moved this frame while dragging |
| `changed()` | A value widget (slider, text edit, checkbox) changed the value |
| `rect` | Where it ended up, in screen points |

---

## 5. Layouts

```rust
ui.horizontal(|ui| { ui.label("Name:"); ui.text_edit_singleline(&mut self.name); });

ui.vertical(|ui| { ui.label("one"); ui.label("two"); });

ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
    ui.button("Right-aligned");
});

ui.columns(2, |cols| {
    cols[0].label("left column");
    cols[1].label("right column");
});

egui::Grid::new("settings_grid").num_columns(2).striped(true).show(ui, |ui| {
    ui.label("Width");  ui.add(egui::Slider::new(&mut self.width, 1.0..=10.0)); ui.end_row();
    ui.label("Colour"); ui.color_edit_button_srgba(&mut self.color);          ui.end_row();
});

egui::ScrollArea::vertical().max_height(200.0).show(ui, |ui| {
    for line in &self.log { ui.monospace(line); }
});
```

Useful spacing helpers: `ui.add_space(8.0)`, `ui.separator()`, `ui.available_width()`, `ui.available_rect_before_wrap()`.

---

## 6. Containers and Layers

| Container | Role |
|---|---|
| `TopBottomPanel`, `SidePanel` | Dock to an edge; must be shown **before** `CentralPanel` |
| `CentralPanel` | Takes the remaining space |
| `Window` | Floating, movable, optionally resizable and closable |
| `Area` | A floating region with no frame — tooltips, popups, overlays |
| `CollapsingHeader` / `ui.collapsing` | Expandable section inside a `Ui` |

Every container paints into a **layer**. Layers are ordered by `egui::Order`:

```text
Background < Middle < Foreground < Tooltip < Debug
```

Within one order, the most recently registered or focused layer is on top. Windows default to `Middle`; use `.order(egui::Order::Foreground)` to force one above other content.

---

## 7. The Painter: Drawing Shapes Yourself

Every `Ui` has a `painter()` clipped to its area. Coordinates are screen **points** (logical pixels).

```rust
let (rect, _) = ui.allocate_exact_size(egui::vec2(200.0, 100.0), egui::Sense::hover());
let p = ui.painter();
p.rect_filled(rect, 6.0, egui::Color32::from_rgb(30, 30, 40));
p.line_segment([rect.left_center(), rect.right_center()], egui::Stroke::new(1.0, egui::Color32::GRAY));
p.circle_filled(rect.center(), 10.0, egui::Color32::LIGHT_GREEN);
p.text(rect.left_top() + egui::vec2(6.0, 6.0), egui::Align2::LEFT_TOP, "hello",
       egui::FontId::proportional(14.0), egui::Color32::WHITE);
```

Always **allocate** the space first, then paint inside the returned rect, so the layout knows the area is used. For many shapes, build one `egui::Mesh` — see [Custom Painting](./03-custom-painting-meshes-and-textures).

---

## 8. Per-Id Memory for Your Own State

Sometimes a reusable widget function needs state but you don't want to thread a field through. egui's memory can hold arbitrary data keyed by `Id`:

```rust
fn counter_widget(ui: &mut egui::Ui, id: egui::Id) {
    let mut count: i32 = ui.ctx().data_mut(|d| *d.get_temp_mut_or_default(id));
    if ui.button(format!("Clicked {count}")).clicked() {
        count += 1;
    }
    ui.ctx().data_mut(|d| d.insert_temp(id, count));
}
```

`insert_temp` is in-memory only; `insert_persisted` survives restarts when eframe persistence is enabled (requires serde on the type). For app-level state, plain struct fields are clearer.

---

## 9. Style, Visuals and Fonts

- `ctx.set_visuals(egui::Visuals::dark())` (or `light()`), then tweak fields such as `panel_fill`, `window_fill`, `override_text_color`, `widgets.inactive.bg_fill`.
- `ctx.style_mut(|s| s.spacing.item_spacing = egui::vec2(6.0, 4.0))` adjusts spacing and sizes.
- Fonts: build `egui::FontDefinitions::default()`, add font data/families, then `ctx.set_fonts(fonts)` — once at startup, it is not free.
- Per-text styling: `egui::RichText::new("BTC").strong().size(14.0).color(c)`.

### Textures

Images are uploaded once and drawn by handle:

```rust
// once (e.g. in a field initialised lazily)
let img = egui::ColorImage::new([64, 64], egui::Color32::RED);
let tex: egui::TextureHandle = ctx.load_texture("red_square", img, egui::TextureOptions::LINEAR);

// every frame
ui.image((tex.id(), egui::vec2(64.0, 64.0)));
```

Keep the `TextureHandle` alive — dropping it frees the GPU texture. Calling `load_texture` every frame re-uploads every frame.

---

## 10. The Repaint Model

eframe only runs `update` when something happens: input, a window event, or a **repaint request**.

| Call | Use when |
|---|---|
| `ctx.request_repaint()` | Animating or streaming continuously — repaint ASAP |
| `ctx.request_repaint_after(Duration::from_millis(250))` | Polling or a clock — repaint no later than this |
| `ctx.clone()` + `request_repaint()` from another thread | A background task delivered new data |

Without a request, a UI fed by a background thread looks "stuck" until you move the mouse.

---

## 11. egui, eframe and the Integrations

| Crate | Role |
|---|---|
| `egui` | Pure library: input in, triangles out. No windowing, no GPU. |
| `egui-winit` | Converts `winit` window events into egui input |
| `egui_glow` / `egui-wgpu` | Renderers that draw egui's triangles with OpenGL / wgpu |
| `eframe` | Batteries-included framework combining the above, for native and web |
| `egui_plot`, `egui_extras` | Extra widgets (plots, tables, images) |

Use eframe unless you're embedding egui inside your own engine (Bevy, a game, a custom wgpu renderer) — then use the integration crates directly.

---

## 12. egui_plot Basics

```rust
use egui_plot::{Line, Plot, PlotPoints};

Plot::new("sine")                                // id for the plot's memory (bounds, zoom)
    .height(200.0)
    .show(ui, |plot_ui| {                         // plot_ui: egui_plot::PlotUi
        let pts: PlotPoints = (0..200).map(|i| { let x = i as f64 * 0.05; [x, x.sin()] }).collect();
        plot_ui.line(Line::new(pts).name("sin"));

        let bounds = plot_ui.plot_bounds();       // current visible data range
        if let Some(p) = plot_ui.pointer_coordinate() {
            let screen = plot_ui.screen_from_plot(p);   // data -> screen points
            let _ = (bounds, screen);
        }
    });
```

- **Items:** `Line`, `Points`, `Polygon`, `BarChart`, `HLine`/`VLine`, `Text`, `PlotImage` — added with `plot_ui.line(..)`, `.polygon(..)`, etc., painted in call order.
- **Bounds:** auto-fit by default; `set_plot_bounds` takes control.
- **Transform:** `screen_from_plot` / `plot_from_screen` convert between data and screen space — the bridge to custom painting.

---

## Common Mistakes

- Two stateful widgets with the same label in one parent → shared or flickering state. Use `from_id_salt` / `push_id`.
- Doing heavy work in `update` every frame instead of caching.
- `CentralPanel` before side panels → panels overlap the central area.
- Forgetting `request_repaint` when data arrives from another thread.
- Calling `set_fonts` or `load_texture` every frame.
- Using `std::time::Instant` in code that also targets wasm — use `ctx.input(|i| i.time)`.

---

## Where This Shows Up in FlowLens

- The whole chart UI is one `eframe::App` — [Immediate Mode & the eframe App Loop](./01-immediate-mode-and-eframe-app).
- Two linked `Plot`s with fully custom navigation — [egui_plot for Financial Charts](./02-egui-plot-financial-charts) and [Rendering Engine & Navigation](/projects/flowlens-chart/03-rendering-engine-and-navigation).
- Meshes and textures for heatmaps — [Custom Painting](./03-custom-painting-meshes-and-textures).
- Running in a browser canvas — [eframe on the Web](./04-eframe-on-the-web).

## Next

- [Immediate Mode & the eframe App Loop](./01-immediate-mode-and-eframe-app)
