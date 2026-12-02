---
title: "Extism: Hosting a C++ Rules Engine as a wasm Plugin"
date: 2026-12-02
description: "Running the same C++ market-analysis engine in the browser and in a native Rust app via Extism: searching for the module, a compact text protocol for candles, a stateful session API, deserialising JSON results with serde, degrading gracefully when the module is missing, and testing it."
tags: [rust, extism, wasm, cpp, plugins, architecture]
lang: rust
topic: wasm
---

# Extism: Hosting a C++ Rules Engine as a wasm Plugin

FlowLens's backend detects fair value gaps, supply & demand zones and market structure in **C++**. Three places need those results:

1. the backend itself (native C++),
2. the web dashboard when no backend snapshot is available (the browser loads `sf_core.wasm`),
3. the native Rust desktop chart.

Rewriting the rules in Rust for (3) would mean two implementations drifting apart. Instead, the same `sf_core.wasm` that the browser runs is loaded into the Rust app with [Extism](./). The whole host is ~60 lines: `src/rules_host.rs`.

```mermaid
flowchart LR
    Cpp["backend/core C++ rules"] -->|"build_module.sh"| Wasm["sf_core.wasm"]
    Wasm --> Browser["Browser: rulesModule.ts"]
    Wasm --> Native["Native chart: RulesHost (Extism)"]
    Cpp --> Server["C++ trading server"]
    Server -->|"JSON snapshot"| Browser
    Native -->|"same JSON shape"| Chart["AnalyticsSnapshot → overlays"]
    Server -->|"JSON snapshot"| Chart
```

---

## 1. Find the Module

A desktop app runs from many places (`cargo run`, a release folder, an installer). Try a list of candidates in priority order and take the first that exists:

```rust
use std::path::PathBuf;

fn module_path() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    // 1. explicit override
    if let Ok(p) = std::env::var("SF_CORE_WASM") {
        candidates.push(PathBuf::from(p));
    }
    // 2. next to the executable (a shipped build)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("sf_core.wasm"));
        }
    }
    // 3. the web app's copy in the repository (development)
    candidates.push(PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../web/public/sf_core.wasm")));

    candidates.into_iter().find(|p| p.is_file())
}
```

`env!("CARGO_MANIFEST_DIR")` is baked in at compile time, so the dev path works regardless of the current directory.

---

## 2. A Session API over a Stateful Plugin

The module exposes three functions. Because an Extism plugin keeps its memory between calls, they form a session:

| Export | Input | Output |
|---|---|---|
| `session_reset` | `""` | — |
| `session_feed` | candle events as text | — |
| `session_analytics_json` | `""` | the analytics snapshot as JSON |

```rust
use extism::{Manifest, Plugin, Wasm};

pub struct RulesHost {
    plugin: Plugin,
}

impl RulesHost {
    /// None when the module can't be found or doesn't load — the chart then simply shows no local overlays.
    pub fn load() -> Option<Self> {
        let path = module_path()?;
        let manifest = Manifest::new([Wasm::file(path)]);
        let plugin = Plugin::new(&manifest, [], true).ok()?;
        Some(Self { plugin })
    }

    /// The snapshot of `candles` (one timeframe, oldest first).
    pub fn analytics(&mut self, candles: &[Candle]) -> Option<AnalyticsSnapshot> {
        self.plugin.call::<&str, &str>("session_reset", "").ok()?;
        self.plugin.call::<&str, &str>("session_feed", &candle_events(candles)).ok()?;
        let json: &str = self.plugin.call("session_analytics_json", "").ok()?;
        serde_json::from_str(json).ok()
    }
}
```

Note `&mut self`: `Plugin::call` mutates the plugin's memory, so a `RulesHost` can't be shared between threads without a `Mutex`. In the chart it lives on the UI struct and is only used from `update()`.

---

## 3. A Compact Text Protocol

The input is one line per candle — trivial to produce in Rust, parse in C++, and read when debugging:

```text
C <open_time_ms> <open> <high> <low> <close> <closed 0|1>
```

```rust
/// Every candle but the newest is closed (the newest is still forming).
fn candle_events(candles: &[Candle]) -> String {
    let mut text = String::with_capacity(candles.len() * 64);    // one allocation for the whole batch
    for (i, c) in candles.iter().enumerate() {
        let closed = i + 1 < candles.len();
        text.push_str(&format!(
            "C {} {} {} {} {} {}\n",
            c.open_time_milliseconds, c.open_price, c.high_price, c.low_price, c.close_price, closed as u8
        ));
    }
    text
}
```

The leading `C` tag leaves room for other event types (trades, depth) on the same channel later. Rust's `{}` for `f64` prints the shortest string that round-trips exactly, so no precision is lost in text form.

---

## 4. Same JSON Shape Everywhere

The module returns the **same JSON** the C++ server sends to the browser, so it deserializes into the same `AnalyticsSnapshot` type (see [serde patterns](../serde/01-json-patterns-for-real-apis#3-serdedefault-for-payloads-that-evolve)). Downstream, the chart can't tell — and doesn't care — whether a snapshot came from the server or from the local module:

```rust
// in the native update loop
#[cfg(not(target_arch = "wasm32"))]
self.refresh_local_analytics();   // only when no backend snapshot has arrived

pub fn refresh_local_analytics(&mut self) {
    if self.analytics_from_backend || self.candles.is_empty() {
        return;                                                // the server's answer wins
    }
    let Some(last) = self.candles.last() else { return };
    // recompute only when the candles changed (count, newest time, newest close) ...
    let key = (self.candles.len(), last.open_time_milliseconds, last.close_price.to_bits());
    if key == self.local_analytics_key { return; }
    // ... and at most every 500 ms (Instant is fine here: this code is native-only)
    if let Some(at) = self.local_analytics_at {
        if at.elapsed() < std::time::Duration::from_millis(500) { return; }
    }
    self.local_analytics_key = key;
    self.local_analytics_at = Some(std::time::Instant::now());
    if let Some(host) = self.rules_host.as_mut() {
        if let Some(snapshot) = host.analytics(&self.candles) {
            self.analytics_snapshot = Some(snapshot);
        }
    }
}
```

---

## 5. Degrade, Don't Crash

Every step returns `Option` and uses `.ok()?`:

- module not built → `load()` returns `None` → no local overlays, everything else works;
- a call traps inside the plugin → `analytics()` returns `None` → last good snapshot stays;
- JSON doesn't match → `None`.

For an optional enhancement, that's the right behaviour. If the plugin were essential, return `Result` and surface the error in the UI's status line instead.

---

## 6. Testing

Pure helpers get exact tests:

```rust
#[test]
fn candle_events_close_every_candle_but_the_newest() {
    let text = candle_events(&[candle(60_000, 1.0, 2.0, 0.5, 1.5), candle(120_000, 1.5, 2.5, 1.0, 2.0)]);
    assert_eq!(text, "C 60000 1 2 0.5 1.5 1\nC 120000 1.5 2.5 1 2 0\n");
}
```

The end-to-end test needs the built module, so it skips cleanly without it:

```rust
#[test]
fn a_bullish_gap_comes_back_as_a_fair_value_gap() {
    let Some(mut host) = RulesHost::load() else {
        eprintln!("sf_core.wasm not built: skipped");
        return;
    };
    // an impulse leaves a hole between candle 1's high (101) and candle 3's low (105)
    let mut candles = vec![
        candle(0, 100.0, 101.0, 99.0, 100.5),
        candle(60_000, 100.5, 108.0, 100.0, 107.5),
        candle(120_000, 107.5, 110.0, 105.0, 109.0),
    ];
    for i in 3..30u64 {
        let base = 109.0 + (i % 3) as f64;
        candles.push(candle(i * 60_000, base, base + 1.0, base - 0.5, base + 0.5));
    }
    let snapshot = host.analytics(&candles).expect("the module answers");
    assert!(snapshot.fvg.gaps.iter().any(|g| g.is_bullish
        && (g.bottom - 101.0).abs() < 1e-9 && (g.top - 105.0).abs() < 1e-9));
}
```

This one test checks the whole chain: path discovery, Extism loading, the text protocol, the C++ rule, the JSON contract and serde.

---

## When to Reach for This Pattern

- ✅ One algorithm, several host languages/platforms, and you want exactly one implementation.
- ✅ Untrusted or user-supplied logic (Extism sandboxes it).
- ⚠️ Very hot loops: each call copies input/output across the sandbox boundary, so batch (one `session_feed` with all candles) rather than calling per item.
- ❌ Logic that needs threads or direct host memory access — keep that native.
