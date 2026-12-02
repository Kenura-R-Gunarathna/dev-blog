---
title: "egui & eframe: Getting Started & Installation"
date: 2026-12-02
description: "How to add egui, eframe and egui_plot to a Rust project, run a first native window, build the same app for the browser, and where each egui guide on this blog picks up."
tags: [rust, egui, eframe, gui, wasm]
lang: rust
topic: gui
---

# egui & eframe: Getting Started & Installation

**egui** is an *immediate-mode* GUI library for Rust: you describe the whole UI from scratch every frame in plain Rust code, and egui works out layout, input and drawing. **eframe** is its official app framework — it opens a native window (via `winit` + `glow`/`wgpu`) or attaches to an HTML `<canvas>` in the browser, and calls your `update()` once per frame.

| Crate | Role |
|---|---|
| `egui` | Widgets, layout, input, painting primitives |
| `eframe` | Window/canvas + render loop for native and web |
| `egui_plot` | 2D plots: lines, polygons, images, axes, linked panes |
| `egui-phosphor` | Phosphor icon font, embedded so icons look the same everywhere |

> [!NOTE]
> egui moves quickly and makes breaking changes between minor versions. Every example in these guides targets **egui / eframe / egui_plot 0.30**, the version pinned by the [FlowLens chart](/projects/flowlens-chart/) they are drawn from. Keep all three crates on the same minor version.

---

## 1. Add the Crates

```bash
cargo new egui-hello && cd egui-hello
cargo add egui@0.30 eframe@0.30 egui_plot@0.30 egui-phosphor@0.8
```

Linux needs a few system libraries for the native window:

::: code-group

```bash [Ubuntu / Debian]
sudo apt install libxcb-render0-dev libxcb-shape0-dev libxcb-xfixes0-dev \
                 libxkbcommon-dev libssl-dev libgtk-3-dev
```

```bash [Fedora]
sudo dnf install libxcb-devel libxkbcommon-devel openssl-devel gtk3-devel
```

```bash [macOS / Windows]
# Nothing extra: eframe uses the platform's native windowing
```

:::

---

## 2. A First Native App

```rust
use eframe::egui;

struct Hello {
    clicks: u32,
}

impl eframe::App for Hello {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.heading("Hello egui");
            if ui.button("Click me").clicked() {
                self.clicks += 1;
            }
            ui.label(format!("Clicked {} times", self.clicks));
        });
    }
}

fn main() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default().with_inner_size([640.0, 400.0]),
        ..Default::default()
    };
    eframe::run_native(
        "egui hello",
        options,
        Box::new(|cc| {
            // one-time setup with access to the egui context (fonts, styles, ...)
            let mut fonts = egui::FontDefinitions::default();
            egui_phosphor::add_to_fonts(&mut fonts, egui_phosphor::Variant::Regular);
            cc.egui_ctx.set_fonts(fonts);
            Ok(Box::new(Hello { clicks: 0 }))
        }),
    )
}
```

```bash
cargo run
```

There is no "on click" callback: `button(..)` returns a `Response`, and `.clicked()` is simply true on the frame the click happened. That is the whole immediate-mode idea — the next guide explains it properly.

---

## 3. The Same App in the Browser (Preview)

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
```

The crate becomes a library with a `#[wasm_bindgen]` entry point that hands a `<canvas>` to `eframe::WebRunner`, and `wasm-pack build --target web` produces a `.wasm` plus JS glue you can import from any bundler. The full recipe — including two real bugs (HiDPI hit-testing and leaked WebGL contexts) — is in [eframe on the Web](./04-eframe-on-the-web).

---

## In This Series

0. [Core Concepts](./00-core-concepts) — Context, Ui and Response, the frame lifecycle, Ids, layouts, containers and layers, the Painter, repaint model, egui_plot basics
1. [Immediate Mode & the eframe App Loop](./01-immediate-mode-and-eframe-app) — `update()`, panels, windows, widgets, styling, the borrow checker in UI code, and feeding the UI from other threads
2. [egui_plot for Financial Charts](./02-egui-plot-financial-charts) — candlesticks, linked price/volume panes, custom axes and grids, and taking over navigation yourself
3. [Custom Painting: Layers, Meshes & GPU Textures](./03-custom-painting-meshes-and-textures) — gradient meshes, heatmaps as one textured quad, fingerprint caching, and z-order rules
4. [eframe on the Web](./04-eframe-on-the-web) — `WebRunner`, canvas sizing, teardown, and the build pipeline
