---
title: "05. Web Embedding & the wasm Bridge"
date: 2026-12-02
description: "How the FlowLens chart runs inside a SolidJS dashboard: start_chart and ChartController, the 32-byte candle wire format, typed-array and JSON setters, the SolidJS component, the devicePixelRatio hit-testing fix, WebGL context teardown, polling read-backs, history paging, and the build pipeline."
tags: [rust, wasm, wasm-bindgen, solidjs, eframe, webgl]
lang: rust
topic: gui
project: flowlens-chart
---

# 05. Web Embedding & the wasm Bridge

General techniques: [eframe on the Web](/languages/rust/egui/04-eframe-on-the-web) and [wasm-bindgen API design](/languages/rust/wasm-bindgen/01-designing-a-js-api). This page documents the chart's actual contract with its host page.

---

## 1. Build

```bash
pnpm build:wasm   # wasm-pack build --target web --out-dir src_web/pkg
pnpm dev          # Vite on :3000 with vite-plugin-solid + vite-plugin-wasm
pnpm build        # production bundle
```

`src_web/` is a minimal SolidJS harness whose job is to prove the compiled module connects the same way the production dashboard's `Chart.tsx` does: `index.tsx` → `App.tsx` (header with price and connection status) → `SolidTradingChart.tsx` (the canvas) + `feed.ts` (data) + `i18n.ts`.

---

## 2. Startup Sequence

```mermaid
sequenceDiagram
    participant C as SolidTradingChart.tsx
    participant W as wasm module
    participant A as TradingApplication
    participant F as feed.ts
    C->>W: import ./pkg/chart.js, then await default()
    C->>W: await start_chart(canvasRef)
    W->>A: WebRunner.start(canvas, app with channel receiver)
    W-->>C: ChartController
    C->>C: fetch ./locales/en.json → set_locale_json
    C->>W: setHeatmapEnabled(true)
    C->>F: startFeed(onTick, onTrade, onDepth, onOI, onReset)
    F-->>W: push_binary_tick / footprintAddTrade / heatmapAddSnapshot / pushOpenInterest
    C->>C: setInterval 300 ms: takeStreamChange()
    C->>C: ResizeObserver: canvas size × devicePixelRatio
```

`start_chart` takes the `HtmlCanvasElement` itself (an id lookup broke when a docking library moved panels into pop-out windows with their own `document`). It installs `console_error_panic_hook`, creates the channel and the four shared read-back handles, starts the `WebRunner`, and returns the controller. There is deliberately no JS constructor for `ChartController`.

Web-specific defaults are chosen at compile time: the State Inspector, the in-canvas dev HUD and the chart's own Time Tools button are **off** in the browser (the host page provides its own controls) and on natively.

---

## 3. The Controller Surface (Grouped)

About 80 methods, all of which validate input and forward one `MarketEvent`:

| Group | Methods (JS names) |
|---|---|
| **Candles** | `push_binary_tick(bytes)`, `prependCandles(bytes)`, `set_klines(t,o,h,l,c,v)`, `append_kline`, `update_last_kline`, `clearCandles` |
| **History & time** | `setHistoryBounds`, `takeTimeRequest`, `goToTime`, `fitTimeRange`, `setTimeToolsButton`, `setTimezoneOffset` |
| **Footprint** | `footprintAddTrade`, `footprintEnsureLen`, `setFootprintTickSize`, `footprintSetDisplayMode`, `set_footprint_options` |
| **Chart type & panes** | `setChartType(u8)`, `set_chart_type(name)`, `setCvdOptions`, `setVolumeVisible`, `setSymbolAndTimeframe` |
| **Order book** | `heatmapAddSnapshot(ts, mid, Float64Array, Float64Array)`, `loadHeatmapHistory(json)`, `loadHeatmapMatrix(..., Float32Array)`, `setHeatmapEnabled`, `setHeatmapIntensity`, `setHeatmapPalette` |
| **Liquidations** | `loadLiqHeatmap(json)`, `setLiqHeatmapEnabled`, `setLiqHeatmapThreshold` |
| **Open interest** | `pushOpenInterest`, `clearOpenInterest` |
| **Analytics** | `setAnalyticsSnapshot(json)`, `set_supply_demand_options`, `setSupplyDemandConfig`, `set_fvg_options`, `set_ema_ribbon_enabled`, `set_ema_ribbon_lines`, `setMarketStructureEnabled / Layers / Source / ServerPayload`, `setConsolidationMinBars`, `setCandlePatternLayers`, `candlePatternLayerNames / Hints`, `marketStructureLayerNames`, `marketStructureDefaultLayers` |
| **Volume profile** | `setVrvpEnabled`, `setVrvpConfig`, `setVolumeProfileDisplayMode`, `setRangeVpEnabled`, `setRangeVpToolActive`, `addRangeVolumeProfile`, `clearRangeVolumeProfiles`, `setDrawingPreview`, `clearDrawingPreview` |
| **Scenarios** | `setScenarioOverlay`, `setTradeScenarioOverlay`, `setForecastOverlay`, their `clear…` counterparts, `setScenarioLayers`, `setTradeScenarioLayers` |
| **Script API** | `addCustomAlgorithm(type, id, anchors_json, params_json)`, `setAlgorithmVisible`, `updateAlgorithmAnchors`, `removeCustomAlgorithm` |
| **UI** | `setShowInspector`, `setShowDevHud`, `setStatusMessage`, `set_locale_json`, `focusRegion` |
| **Read-back** | `getVisibleTimeRange`, `getLastClickedRegion`, `getRangeVpDrawingCount`, `takeStreamChange` |
| **Lifecycle** | `destroy` |

The naming mix (some camelCase via `js_name`, some raw snake_case) is historical; new methods use `js_name` camelCase.

---

## 4. Wire Formats

**Candle — 32 bytes, little-endian** (byte-identical to the C++ server's frames, minus its 1-byte timeframe tag):

| Offset | 0 | 8 | 12 | 16 | 20 | 24 | 28 |
|---|---|---|---|---|---|---|---|
| Type | `i64` | `f32` | `f32` | `f32` | `f32` | `f32` | `f32` |
| Field | open time ms | open | high | low | close | volume | taker-buy volume |

A 28-byte payload (the original format, before taker-buy volume was added for Delta-mode volume profiles) is still accepted with a 50/50 split. `prependCandles` takes any multiple of 32 bytes.

**Depth snapshot** — `(ts: f64, mid: f64, prices: Float64Array, notionals: Float64Array)`; lengths are reconciled with `min()`.

**Dense heatmap** — `(cols, rows, x_start, x_step, y_start, y_step, matrix: Float32Array)`, column-major, for a server that rasterises itself.

**Everything structured** — JSON strings parsed in the controller (bad JSON → `false` returned synchronously).

**Live trades** — `footprintAddTrade(999999999, price, qty, isBuyerMaker)`. Native uses `usize::MAX` as the "current bar" sentinel, which JS can't express exactly; the handler treats any out-of-range index as the current bar.

---

## 5. The Canvas Component

```tsx
const resizeCanvasToDisplaySize = () => {
  const dpr = window.devicePixelRatio || 1;
  const width = Math.round(containerRef.clientWidth * dpr);
  const height = Math.round(containerRef.clientHeight * dpr);
  if (canvasRef.width !== width) canvasRef.width = width;
  if (canvasRef.height !== height) canvasRef.height = height;
};
const observer = new ResizeObserver(resizeCanvasToDisplaySize);
observer.observe(containerRef);
resizeCanvasToDisplaySize();
```

```tsx
<canvas ref={canvasRef} tabIndex={0}
  style={{ width: '100%', height: '100%', display: 'block',
           'touch-action': 'none', 'user-select': 'none', '-webkit-user-select': 'none' }} />
```

Without the `× devicePixelRatio`, every widget's hit box on a Retina screen sat at half its drawn position: buttons, the splitter and axis drags appeared dead past an invisible line. Rendering looked perfect, which made it hard to diagnose; native never reproduces it. The CSS rules stop the browser from turning drags into text selection or touch scrolling.

The container uses plain inline styles — an earlier version used Tailwind classes in a project with no Tailwind set up, which silently collapsed the container (and canvas) to zero height. Similarly, in `App.tsx`, `flex: 1` plus `min-height: 0` (not `height: 100%`) lets the chart fill the space under the header without overflowing a `100vh` root.

---

## 6. History Paging Protocol

```mermaid
sequenceDiagram
    participant U as User
    participant R as Chart (Rust)
    participant H as Host page
    H->>R: setHistoryBounds(from_ms, to_ms)  (from /api/history/coverage)
    U->>R: Time Tools: go to a date older than the loaded candles
    R->>R: apply_time_request: needs older candles & host pages history
    R->>R: store a goto request (JSON with kind and time_ms)
    H->>R: takeTimeRequest()  (polled)
    H->>H: fetch older candles
    H->>R: prependCandles(n × 32 bytes)
    H->>R: goToTime(time_ms)
```

If the host never called `setHistoryBounds`, the request is clamped to the loaded candles and applied directly — a simple embed works with no paging code. A request inside the loaded range is always applied at once, even with a host.

---

## 7. Teardown

```ts
onCleanup(() => {
  clearInterval(streamChangePoll);
  observer.disconnect();
  controller.destroy();                       // stop eframe: RAF loop, DOM listeners, GL objects
  canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  controller.free();
});
```

The production dashboard does all three steps; the harness component only calls `free()`, which is fine for a single, never-closed chart but is exactly the leak the dashboard hit. Before `destroy()` existed, every closed panel kept its render loop and WebGL context alive; after roughly 16 the browser evicted a live chart's context, egui's renderer panicked, and eframe's cleanup re-entered itself with `RefCell already borrowed` — a misleading final symptom.

---

## 8. Two i18n Tables, One File

Rust (`t`, `t_params`, `t_plural`) and TypeScript (`t`, `tParams`) each embed English defaults and both override from the same `public/locales/en.json`. They are kept in sync by hand plus a Rust unit test that fails if the JSON file is missing any embedded key. Plural entries (`{"one": …, "other": …}`) are flattened to `key.one` / `key.other` on load. Malformed locale JSON is ignored and the embedded defaults keep working.
