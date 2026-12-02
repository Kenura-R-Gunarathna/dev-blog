---
title: "eframe on the Web: WebRunner, Canvas Sizing & Teardown"
date: 2026-12-02
description: "Running an egui/eframe app in the browser from the same crate as the native build: Cargo layout, target-gated dependencies, the WebRunner entry point, wasm-pack + Vite, the devicePixelRatio hit-testing bug, leaked WebGL contexts, and browser-only gotchas."
tags: [rust, egui, eframe, wasm, webgl, vite]
lang: rust
topic: gui
---

# eframe on the Web: WebRunner, Canvas Sizing & Teardown

eframe can render into an HTML `<canvas>` with WebGL2. The [FlowLens chart](/projects/flowlens-chart/) ships the *same* `src/lib.rs` as a desktop binary and as a wasm module embedded in a SolidJS dashboard. This guide covers the plumbing and the two bugs that cost the most time.

```mermaid
flowchart LR
    Lib["src/lib.rs<br/>TradingApplication (eframe::App)"] --> Native["src/main.rs<br/>eframe::run_native"]
    Lib --> Wasm["wasm_bindgen start_chart(canvas)<br/>eframe::WebRunner"]
    Wasm --> Pkg["wasm-pack build --target web<br/>src_web/pkg/chart.js + chart_bg.wasm"]
    Pkg --> Vite["Vite + vite-plugin-wasm<br/>SolidJS component"]
```

---

## 1. Cargo Layout

```toml
[lib]
crate-type = ["cdylib", "rlib"]          # cdylib for wasm-pack, rlib for main.rs + tests

[[bin]]
name = "chart"
path = "src/main.rs"

[dependencies]                            # shared by both targets
egui = "0.30"
eframe = "0.30"
egui_plot = "0.30"
crossbeam-channel = "0.5"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"

[target.'cfg(not(target_arch = "wasm32"))'.dependencies]
tokio = { version = "1", features = ["rt-multi-thread", "macros", "time"] }
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "json"] }
zstd = "0.14.0"                           # its C code does not build for wasm32-unknown-unknown

[target.'cfg(target_arch = "wasm32")'.dependencies]
wasm-bindgen = "0.2"
wasm-bindgen-futures = "0.4"
web-sys = { version = "0.3", features = ["HtmlCanvasElement", "Window", "Document"] }
console_error_panic_hook = "0.1"
getrandom = { version = "0.2", features = ["js"] }   # see gotchas
```

Anything that needs threads, sockets, a filesystem or C code goes in the native table. The browser build gets its data from JavaScript instead (see [wasm-bindgen](../wasm-bindgen/01-designing-a-js-api)).

The wasm32 default stack is small (1 MiB). The chart runs heavy analytics on the UI thread, so it raises the stack in `.cargo/config.toml`:

```toml
[target.wasm32-unknown-unknown]
rustflags = ["-C", "link-arg=-zstack-size=16777216"]   # 16 MiB
```

---

## 2. The Web Entry Point

```rust
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub async fn start_chart(canvas: web_sys::HtmlCanvasElement) -> Result<ChartController, JsValue> {
    console_error_panic_hook::set_once();             // Rust panics -> readable console errors

    let (event_sender, event_receiver) = crossbeam_channel::unbounded::<MarketEvent>();

    let runner = eframe::WebRunner::new();
    let app_sender = event_sender.clone();
    runner
        .start(
            canvas,                                     // the element itself, not an id
            eframe::WebOptions::default(),
            Box::new(move |cc| {
                install_phosphor_fonts(&cc.egui_ctx);
                let app = TradingApplication::with_config(AppConfig::default(), event_receiver, app_sender, /* shared handles */);
                Ok(Box::new(app) as Box<dyn eframe::App>)
            }),
        )
        .await
        .map_err(|e| JsValue::from_str(&format!("{:?}", e)))?;

    Ok(ChartController { event_sender, runner /* , shared handles */ })
}
```

Two design decisions are baked in here:

- **Take the `HtmlCanvasElement`, not an id string.** The first version looked the canvas up with `document.get_element_by_id`. That broke when a docking library moved a chart panel into a pop-out window: the canvas now lived in the *new* window's `document`, but the wasm glue still ran in the original window, so the lookup failed. Passing the element sidesteps "which document is it in?".
- **Return a controller.** JavaScript needs a handle to push data in and to shut the chart down. The controller keeps the channel sender and a clone of the `WebRunner` (cloning is cheap — it's `Rc`s inside).

The native side is unchanged:

```rust
fn main() -> eframe::Result<()> {
    eframe::run_native("Live Chart", eframe::NativeOptions::default(),
        Box::new(|cc| Ok(Box::new(TradingApplication::new(rx, tx)))))
}
```

---

## 3. Build and Load It

```bash
# from the crate root; writes chart.js, chart_bg.wasm and .d.ts into src_web/pkg
wasm-pack build --target web --out-dir src_web/pkg
```

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:wasm": "wasm-pack build --target web --out-dir src_web/pkg"
  },
  "devDependencies": {
    "vite": "^6.0.0",
    "vite-plugin-solid": "^2.11.0",
    "vite-plugin-wasm": "^3.4.1",
    "vite-plugin-top-level-await": "^1.4.4"
  }
}
```

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import solidPlugin from 'vite-plugin-solid';
import wasm from 'vite-plugin-wasm';

export default defineConfig({
  plugins: [solidPlugin(), wasm()],
  build: { target: 'esnext' },
});
```

In the component, load the module lazily and start the chart once the canvas exists:

```ts
onMount(async () => {
  const wasmPkg = await import('./pkg/chart.js');
  await wasmPkg.default();                         // fetch + instantiate the .wasm
  const controller = await wasmPkg.start_chart(canvasRef!);
  // controller.push_binary_tick(bytes), controller.setHeatmapEnabled(true), ...
});
```

---

## 4. Bug #1: Clicks Land in the Wrong Place on HiDPI Screens

**Symptom (web only):** everything *renders* correctly, but buttons don't respond, the pane splitter can't be dragged, and input seems to stop working past some invisible line on the canvas.

**Cause:** eframe lays out the UI in a space of `canvas.width / devicePixelRatio` points, but reads mouse positions in CSS pixels from `getBoundingClientRect()`. It assumes the canvas's backing buffer is `CSS size × devicePixelRatio`. Setting the buffer to the plain CSS size breaks that on any 2× display — the UI is laid out in a space half the size of where clicks land:

```ts
// WRONG: ignores devicePixelRatio
canvas.width = container.clientWidth;
canvas.height = container.clientHeight;
```

**Fix:** scale the backing buffer, keep the CSS size at 100%:

```ts
const resizeCanvasToDisplaySize = () => {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(container.clientWidth * dpr);
  const height = Math.round(container.clientHeight * dpr);
  if (canvas.width !== width) canvas.width = width;     // only touch it when it changed
  if (canvas.height !== height) canvas.height = height;
};
const observer = new ResizeObserver(resizeCanvasToDisplaySize);
observer.observe(container);
resizeCanvasToDisplaySize();   // also size it now, before the first observer callback
```

And stop the browser from stealing drags for text selection or touch scrolling:

```tsx
<canvas
  ref={canvasRef}
  tabIndex={0}                     // lets the canvas take keyboard focus
  style={{
    width: '100%', height: '100%', display: 'block',
    'touch-action': 'none',
    'user-select': 'none', '-webkit-user-select': 'none',
  }}
/>
```

> [!TIP]
> If a "clicks/drags don't work, only on web" report ever comes back, check the canvas sizing code first. Native never reproduces it — `winit` handles DPI scaling consistently for both drawing and input.

---

## 5. Bug #2: Charts Going Black After Opening Many Panels

**Symptom:** in a dashboard where users open and close chart panels, after enough of them earlier charts turned black and the page fell into a panic loop (`RefCell already borrowed`).

**Cause:** nothing ever stopped a `WebRunner`. Removing the canvas from the DOM doesn't end its `requestAnimationFrame` loop, event listeners or WebGL context — the runner keeps itself alive through closures it installed. Browsers cap live WebGL contexts per page (often around 16). Once the cap was hit, the browser evicted an existing chart's context, egui's renderer panicked on its next draw, and eframe's own cleanup then re-entered itself (`RefCell already borrowed` was a *symptom*).

**Fix:** keep the runner in the controller and expose an explicit teardown:

```rust
#[wasm_bindgen]
pub struct ChartController {
    event_sender: Sender<MarketEvent>,
    runner: eframe::WebRunner,
    // ...
}

#[wasm_bindgen]
impl ChartController {
    /// Stops the render loop, removes DOM listeners, deletes GL resources. Idempotent.
    #[wasm_bindgen(js_name = destroy)]
    pub fn destroy(&self) {
        self.runner.destroy();
    }
}
```

```ts
onCleanup(() => {
  observer.disconnect();
  controller.destroy();                                        // stop eframe
  canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();  // give the context back
  controller.free();                                           // free the wasm-side struct
});
```

`destroy()` deletes GL *objects*, but the context itself is only returned to the browser's pool by `WEBGL_lose_context`. The production dashboard does both, in that order.

---

## 6. Browser-Only Gotchas

| Problem | Fix |
|---|---|
| `std::time::Instant::now()` panics on `wasm32-unknown-unknown` | Use `ctx.input(\|i\| i.time)` for UI timing, or `js_sys::Date::now()` |
| `getrandom` fails to compile for wasm32 (pulled in by `HashMap` seeds in deps) | `getrandom = { version = "0.2", features = ["js"] }` in the wasm32 deps |
| Emoji / symbols render as boxes | egui only has its bundled fonts on the web; embed an icon font (`egui-phosphor`) or paint shapes |
| No threads | Do heavy work in small per-frame steps, or in a Web Worker outside egui |
| No filesystem | Embed data with `include_str!`/`include_bytes!`, or have JS `fetch` and pass it in |
| Stack overflow from large stack frames or deep recursion | Raise the stack with `-zstack-size` in `.cargo/config.toml` (section 1) |
| Native defaults are wrong for embedding | Branch at compile time: `show_inspector: !cfg!(target_arch = "wasm32")` |

---

## Next

- [wasm-bindgen: Designing a JavaScript API](../wasm-bindgen/01-designing-a-js-api) — the controller's full surface: binary candles, typed arrays, reading state back
- [Project: FlowLens Chart](/projects/flowlens-chart/)
