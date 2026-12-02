---
title: "FlowLens Chart: Real-Time Order-Flow Charting in Rust & egui"
date: 2026-12-02
description: "Complete engineering manual for the FlowLens chart — a ~27k-line Rust/egui trading chart that runs natively and as WebAssembly: candlesticks, footprint ladders, CVD, open interest, order-book and liquidation heatmaps, volume profiles, market-structure analytics and AI scenario overlays."
tags: [rust, egui, wasm, trading, charts, order-flow, architecture]
lang: rust
topic: gui
project: flowlens-chart
---

# FlowLens Chart: Real-Time Order-Flow Charting in Rust & egui

The chart is the visual front end of **FlowLens**, a crypto market-analysis platform. It is a single Rust crate (`apps/chart`) that builds two ways from the same code:

- a **native desktop app** that streams Binance Futures data itself (Tokio + WebSockets), and
- a **WebAssembly library** embedded in a SolidJS dashboard, fed by JavaScript from FlowLens's own C++ trading server.

It draws far more than candles: per-price **footprint** ladders built from live trades, **cumulative volume delta**, **open interest**, a GPU-textured **order-book heatmap**, a **liquidation heatmap**, **volume profiles**, backend-computed **fair value gaps** and **supply & demand** zones, a large **market-structure** lab ported from Python research, TA-Lib **candle patterns**, and **AI scenario overlays**.

> **Source:** `apps/chart` (private repository). Library techniques used here are taught separately in the [Rust section](/languages/rust/).

---

## System Architecture

```mermaid
flowchart TB
    subgraph Sources["Data sources"]
        BinREST["Binance REST<br/>klines, depth, OI"]
        BinWS["Binance WebSocket<br/>kline + aggTrade + depth@100ms"]
        HFT["CryptoHFTData<br/>Parquet order-book seed"]
        Srv["FlowLens C++ server<br/>REST + binary WS"]
    end

    subgraph Native["Native build (src/main.rs)"]
        Sup["Supervisor thread"] --> RT["Tokio runtime<br/>pipeline, gap backfill, OI poller, seed"]
        Rules["RulesHost (Extism)<br/>sf_core.wasm"]
    end

    subgraph Web["Web build (src_web/)"]
        Feed["feed.ts<br/>fetch + WebSocket"] --> Ctrl["ChartController<br/>(wasm-bindgen)"]
    end

    subgraph Lib["Shared library (src/lib.rs)"]
        Ch[("crossbeam channel<br/>MarketEvent")]
        App["TradingApplication<br/>eframe::App::update()"]
        Ana["Analytics<br/>structure_lab, candles, rules"]
        Rend["Renderers + overlays<br/>egui_plot, meshes, textures"]
    end

    BinREST --> RT
    BinWS --> RT
    HFT --> RT
    Srv --> Feed
    RT --> Ch
    Ctrl --> Ch
    Ch --> App
    App --> Ana --> Rend
    Rules --> App
```

One rule shapes everything: **the library accepts data — it never fetches it.** All network code lives in the two consumers (`main.rs` natively, `feed.ts` on the web), and both speak to the chart only through `MarketEvent` messages.

---

## Feature Map

| Area | What it draws | Where |
|---|---|---|
| **Chart types** | Candlestick, Footprint (Bid×Ask / Delta / Volume), CVD (line/bars, continuous/daily), Open Interest | `ChartRenderer` impls in `lib.rs` |
| **Order book** | Resting-liquidity heatmap (GPU texture), DOM ladder, top-wall highlights | `MarketDepthEngine` |
| **Liquidations** | CoinGlass-style estimated liquidation levels (viridis) | `liq_heatmap.rs` |
| **Volume** | Visible-range VP, fixed-range VP (2-click tool), POC / VAH / VAL | `rules/volume_profile_rules.rs` |
| **Order flow** | Footprint POC, value area, 3:1 diagonal imbalances, big-trade bubbles | `rules/footprint_rules.rs`, `big_trades` |
| **Zones** | Fair value gaps, supply & demand with stepped mitigation, psychological levels | Backend snapshot → `wire` |
| **Structure** | Adaptive swings, BOS/CHoCH, consolidation zones, oriented box, RDP path, persistent-homology loops, geometry state strips, range scanner | `structure_lab.rs` (4.1k lines) |
| **Patterns** | 61 TA-Lib candle patterns, chart patterns, flat pairs, sequences, motifs | `candles/` |
| **Scenarios** | v1 scenario routes, v2 LangGraph trade scenarios, ML forecast cones | `scenario_overlay.rs`, `trade_scenario_overlay.rs` |
| **Navigation** | Live-follow, cursor-anchored zoom, axis-strip drag, % mode, Go-to-date / time-range, history paging | `TradingApplication`, `time_tools.rs` |
| **Tooling** | State Inspector window, theme editor, layer reordering, i18n | `inspect`, `i18n` |

---

## Codebase at a Glance

| File | Lines | Role |
|---|---:|---|
| `src/lib.rs` | 14,185 | Config tree, data models, events, depth engine, app state + `update()`, renderers, overlays, `ChartController` |
| `src/structure_lab.rs` | 4,144 | Market-structure ports from the research lab |
| `src/main.rs` | 1,234 | Native entry, Binance pipeline, supervisor |
| `src/trade_scenario_overlay.rs` | 1,128 | v2 AI scenario + ML forecast overlay |
| `src/candles/` | 3,773 | TA-Lib port, chart patterns, pairs, sequences/motifs, view |
| `src/scenario_overlay.rs` | 679 | v1 scenario overlay |
| `src/time_tools.rs` | 662 | Go-to-date / time-range modal + calendar maths |
| `src/rules/` | 665 | Footprint and volume-profile rules (C++ parity) |
| `src/liq_heatmap.rs` | 329 | Liquidation heatmap texture layer |
| `src/rules_host.rs` | 101 | Extism host for the C++ rules module |
| `src_web/` | ~700 | SolidJS harness: component, feed, i18n |

---

## Quick Start

```bash
cd apps/chart

# Native: streams Binance Futures directly
cargo run --release
# optional: seed the heatmap with the last hour of order-book history
echo 'CRYPTOHFTDATA_API_KEY=...' >> ../../.env

# Web: build the wasm package, then run the SolidJS harness against a local trading_server
pnpm install
pnpm build:wasm          # wasm-pack build --target web --out-dir src_web/pkg
pnpm dev                 # http://localhost:3000

# Tests (unit + parity fixtures)
cargo test
```

`public/config.json` is read by both builds (symbol, timeframe, backfill sizes, base URLs, auth for the web feed).

---

## Project Documentation

1. [**01. Architecture, Crate Layout & the Event Bus**](./01-architecture-and-data-flow) — one crate two targets, `MarketEvent`, the config tree, read-back handles, native vs web consumers
2. [**02. The Live Data Pipeline**](./02-live-data-pipeline) — Binance REST + combined WebSocket, half-open sockets, gap backfill, live order book, open interest, Parquet seed, the restart supervisor, and the web feed
3. [**03. Rendering Engine & Navigation**](./03-rendering-engine-and-navigation) — two linked panes, the live-follow navigation model, chart-type renderers, overlay z-order, GPU heatmaps, hover cards, history paging
4. [**04. Order-Flow & Market Analytics**](./04-order-flow-analytics) — footprint maths, value areas, imbalances, CVD, open-interest alignment, volume profiles, big trades, heatmap normalisation, structure lab, candle patterns, backend vs local analytics
5. [**05. Web Embedding & the wasm Bridge**](./05-web-embedding-and-wasm-bridge) — `start_chart`, `ChartController`, the 32-byte wire format, the SolidJS component, canvas DPR fix, WebGL teardown, two-way sync with the dashboard
6. [**06. Testing, Parity & Lessons Learned**](./06-testing-and-lessons) — parity fixtures, behaviour tests, and a catalogue of real bugs with their root causes
