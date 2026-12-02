---
title: "Tokio: A Resilient Reconnecting WebSocket Pipeline"
date: 2026-12-02
description: "A production-shaped market-data client in Tokio: REST backfill then a combined WebSocket stream, idle timeouts that catch half-open TCP connections, a reconnect loop, detached gap-backfill tasks with their own timeouts, polling REST-only data, and decoding zstd-wrapped Parquet downloads."
tags: [rust, tokio, websocket, reqwest, resilience, parquet, zstd]
lang: rust
topic: async
---

# Tokio: A Resilient Reconnecting WebSocket Pipeline

The native build of the [FlowLens chart](/projects/flowlens-chart/) streams Binance Futures data directly: candles, every aggregate trade, and the full order book at 100 ms. This guide walks through `run_binance_futures_network_pipeline` and the helpers around it — each section is one resilience problem and its fix.

```mermaid
sequenceDiagram
    participant P as Pipeline task
    participant REST as Binance REST
    participant WS as Binance WebSocket
    participant UI as UI thread (channel)
    P->>REST: GET /fapi/v1/depth (seed order book)
    P->>REST: GET /fapi/v1/klines (1,500 bars)
    P->>UI: HistoricalCandleBatch
    loop reconnect forever
        P->>WS: connect_async(combined stream URL)
        loop each message (30 s idle timeout)
            WS-->>P: kline / aggTrade / depthUpdate
            P->>UI: LiveCandleTick / FootprintAddTrade / HeatmapAddSnapshot
            P-->>REST: spawn backfill_gap() if a gap is seen
        end
        P->>P: sleep 2 s
    end
```

---

## 1. Backfill Over REST First

A live stream only gives you *new* data. Draw history first, then switch to live:

```rust
async fn fetch_klines(
    http_client: &reqwest::Client,
    base_url: &str, symbol: &str, interval: &str,
    start_time_ms: Option<u64>, end_time_ms: Option<u64>, limit: u32,
) -> Result<Vec<Candle>, String> {
    let mut url = format!("{base_url}?symbol={symbol}&interval={interval}&limit={limit}");
    if let Some(s) = start_time_ms { url.push_str(&format!("&startTime={s}")); }
    if let Some(e) = end_time_ms { url.push_str(&format!("&endTime={e}")); }

    let resp = http_client.get(&url).send().await.map_err(|e| format!("REST error: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("REST HTTP {}", resp.status()));
    }
    // Binance returns arrays of mixed strings and numbers: [[t, "o", "h", "l", "c", "v", ...], ...]
    let rows = resp.json::<Vec<Vec<serde_json::Value>>>().await.map_err(|e| format!("REST parse error: {e}"))?;

    let mut candles = Vec::with_capacity(rows.len());
    for k in rows {
        let num = |i: usize| k.get(i).and_then(|v| v.as_str()).and_then(|s| s.parse::<f64>().ok());
        if let (Some(t), Some(o), Some(h), Some(l), Some(c), Some(v)) =
            (k[0].as_u64(), num(1), num(2), num(3), num(4), num(5))
        {
            // index 9 = taker-buy volume (real aggressive buying); fall back to 50/50 only if missing
            let taker_buy = num(9).unwrap_or(v * 0.5);
            candles.push(Candle { open_time_milliseconds: t, open_price: o, high_price: h,
                                  low_price: l, close_price: c, base_volume: v, taker_buy_base_volume: taker_buy });
        }
    }
    Ok(candles)
}
```

Notes:

- Create **one** `reqwest::Client` and clone it. It holds a connection pool; clones share it.
- Matching on a tuple of `Option`s skips malformed rows instead of failing the whole batch.
- The same function serves the cold-start backfill *and* the gap backfill below, via the optional `startTime`/`endTime`.

---

## 2. One Socket, Many Streams

Binance's combined-stream endpoint multiplexes several feeds over one connection; every message is wrapped as `{"stream": "...", "data": {...}}`:

```rust
let ws_url = format!(
    "{}?streams={s}@kline_{tf}/{s}@aggTrade/{s}@depth@100ms",
    cfg.ws_base_url, s = symbol.to_lowercase(), tf = timeframe,
);
```

Dispatch on the stream name:

```rust
if let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw_json_text) {
    if let (Some(stream), Some(data)) = (value.get("stream").and_then(|s| s.as_str()), value.get("data")) {
        if stream.ends_with("@aggTrade") {
            if let Ok(trade) = serde_json::from_value::<BinanceAggTradeData>(data.clone()) { /* ... */ }
        } else if stream.contains("@depth") {
            if let Ok(update) = serde_json::from_value::<BinanceDepthUpdate>(data.clone()) { /* ... */ }
        } else if stream.contains("@kline_") {
            /* ... */
        }
    }
}
```

> [!WARNING]
> Match on the stream *kind*, not the full name. The chart's current code tests `stream_name.ends_with("@kline_1m")`, which silently ignores live candles once the user switches to `5m` (the stream becomes `btcusdt@kline_5m`). `contains("@kline_")` — or comparing against the exact name you subscribed to — avoids that.

> [!NOTE]
> Endpoints move. Binance migrated its futures streams under a `/market` path prefix, and the old URL went quiet. The chart keeps every base URL (`ws_base_url`, `klines_rest_url`, ...) in a JSON config file so a move is a config edit, not a rebuild.

---

## 3. The Half-Open Socket: Always Put a Timeout on `next()`

`tokio-tungstenite` has **no idle timeout**. If the TCP connection goes half-open — laptop sleep/wake, VPN switch, a NAT box silently dropping the mapping — `ws.next().await` waits forever. Neither `Close` nor `Err` ever arrives, the reconnect logic never runs, and the UI freezes on the last candle with no error.

Wrap every read in `tokio::time::timeout`:

```rust
loop {
    let incoming = match tokio::time::timeout(Duration::from_secs(30), ws.next()).await {
        Ok(Some(result)) => result,          // a message (or a protocol error)
        Ok(None) => break,                   // stream closed cleanly
        Err(_elapsed) => {
            let _ = tx.send(MarketEvent::ConnectionStatusMessage("Stale stream, reconnecting…".into()));
            break;                           // nothing — not even a ping — for 30 s: reconnect
        }
    };
    match incoming {
        Ok(Message::Text(text)) => handle_text(&text),
        Ok(Message::Ping(payload)) => { let _ = ws.send(Message::Pong(payload)).await; }
        Ok(Message::Close(_)) | Err(_) => break,
        _ => {}
    }
}
```

Pick the timeout well above the server's own ping interval so it never fires on a healthy connection, but short enough that users notice recovery rather than a frozen chart.

---

## 4. The Reconnect Loop

The whole connection lives inside an outer `loop`. Any exit from the inner loop falls through to a short sleep and a fresh `connect_async`:

```rust
loop {
    status("Connecting…");
    match connect_async(&ws_url).await {
        Ok((mut ws, _)) => {
            status("Connected (Live Feed)");
            loop { /* section 3 */ }
        }
        Err(e) => status(&format!("WebSocket error: {e}")),
    }
    tokio::time::sleep(Duration::from_secs(2)).await;   // don't hammer the server
}
```

A fixed 2 s delay is fine for one client. For many clients against your own server, use exponential backoff with jitter so reconnects don't arrive in a synchronised wave.

---

## 5. Gap Backfill with Detached Tasks

Between the REST backfill and the first live message, or across a reconnect, candles can be missed. The pipeline watches open times and, if the jump is larger than a threshold, fetches the missing range — **without blocking the read loop**:

```rust
if let Some(last) = last_open_time_ms {
    if live.open_time_milliseconds.saturating_sub(last) > cfg.live_gap_threshold_ms {
        tokio::spawn(backfill_gap(
            http_client.clone(), tx.clone(), cfg.klines_rest_url.clone(),
            symbol.clone(), timeframe.clone(), cfg.rest_backfill_limit,
            last, live.open_time_milliseconds,
        ));
    }
}
last_open_time_ms = Some(live.open_time_milliseconds);
```

```rust
async fn backfill_gap(http: reqwest::Client, tx: Sender<MarketEvent>, url: String,
                      symbol: String, tf: String, limit: u32, start_ms: u64, end_ms: u64) {
    // reqwest has NO default timeout — a stuck request would leak this task forever
    let result = tokio::time::timeout(
        Duration::from_secs(30),
        fetch_klines(&http, &url, &symbol, &tf, Some(start_ms + 1), Some(end_ms), limit),
    ).await;

    match result {
        Ok(Ok(candles)) => {
            let n = candles.len();
            for c in candles { let _ = tx.send(MarketEvent::LiveCandleTick(c)); }
            let _ = tx.send(MarketEvent::ConnectionStatusMessage(format!("Backfilled {n} gap bars")));
        }
        Ok(Err(e)) => { let _ = tx.send(MarketEvent::ConnectionStatusMessage(format!("Gap backfill failed: {e}"))); }
        Err(_elapsed) => { let _ = tx.send(MarketEvent::ConnectionStatusMessage("Gap backfill timed out".into())); }
    }
}
```

- `tokio::spawn` needs `'static` futures, so the task gets **owned** clones (`String`, `Client`, `Sender`), never borrows.
- `timeout(..)` around any network call yields `Result<Result<T, E>, Elapsed>` — three outcomes to handle.
- The backfilled candles are sent as ordinary `LiveCandleTick`s.

> [!WARNING]
> **Check what the receiver does with late data.** In the chart, the `LiveCandleTick` handler only *replaces the last candle* (same open time) or *appends a newer one*. By the time the backfill returns, the live candle that revealed the gap has already been appended, so every backfilled candle is older than the newest one — and is dropped. Spawning the fetch was the right call; the receiving side also needs an insert-by-time path (binary search on `open_time_milliseconds`, then insert or replace), or the backfill should be sent before the live candle is forwarded. The general lesson: an async fix on the producer side is only half the change.

---

## 6. Maintaining a Live Order Book

The depth stream sends *diffs*: "price P now has quantity Q" (Q = 0 means the level is gone). Seed from a REST snapshot, then apply every diff to a sorted map:

```rust
let mut book = LiveOrderBook::new();                    // BTreeMap<i64, f64> per side
if let Ok((bids, asks)) = fetch_rest_depth_snapshot(&http, &cfg.depth_rest_url, &symbol, 1000).await {
    for [p, q] in bids { book.update_level(BookSide::Bid, p, q); }
    for [p, q] in asks { book.update_level(BookSide::Ask, p, q); }
}

// in the read loop, for each depthUpdate:
for [p, q] in update.b.iter().filter_map(parse_level) { book.update_level(BookSide::Bid, p, q); }
for [p, q] in update.a.iter().filter_map(parse_level) { book.update_level(BookSide::Ask, p, q); }

// throttle: the UI doesn't need 10 snapshots a second
if update.event_time.saturating_sub(last_snapshot_ms) >= 1_000 {
    last_snapshot_ms = update.event_time;
    if let Some(snap) = book.build_snapshot(update.event_time, cfg.heatmap_bin_usd, cfg.heatmap_window_pct) {
        let _ = tx.send(MarketEvent::HeatmapAddSnapshot(snap));
    }
}
```

`build_snapshot` keeps only levels within ±3 % of mid price and sums notional (`price × qty`) into $50 buckets — the UI receives a few hundred numbers per second instead of the whole book. Why prices are `i64` keys is covered in [Rust Patterns](../basics/01-patterns-from-a-real-codebase#10-f64-cant-key-a-btreemap--use-scaled-integers).

> [!NOTE]
> This simplified book ignores Binance's update-id sequencing (`U`/`u`/`pu`), which is what a trading system needs to detect dropped diffs. For a visual heatmap that is re-seeded on reconnect, approximate is acceptable; for order placement it is not.

---

## 7. Data with No Stream: Poll on an Interval

Open interest only exists over REST. A spawned task backfills history once, then polls:

```rust
async fn run_open_interest_feed(http: reqwest::Client, tx: Sender<MarketEvent>,
                                rest_base: String, symbol: String, timeframe: String) {
    match fetch_open_interest_history(&http, &rest_base, &symbol, &timeframe).await {
        Ok(points) => { let _ = tx.send(MarketEvent::OpenInterestBatch(points)); }
        Err(e) => eprintln!("open interest history fetch failed: {e}"),
    }
    let Some(step_ms) = timeframe_ms(&timeframe) else { return };

    loop {
        // two requests, one error type: an async block with `?` inside
        let poll = async {
            let oi: serde_json::Value = http.get(format!("{rest_base}/fapi/v1/openInterest?symbol={symbol}"))
                .send().await?.error_for_status()?.json().await?;
            let mark: serde_json::Value = http.get(format!("{rest_base}/fapi/v1/premiumIndex?symbol={symbol}"))
                .send().await?.error_for_status()?.json().await?;
            Ok::<_, reqwest::Error>((oi, mark))
        };
        match poll.await {
            Ok((oi, mark)) => {
                if let (Some(contracts), Some(mark_price), Some(t)) =
                    (json_f64(&oi["openInterest"]), json_f64(&mark["markPrice"]), oi["time"].as_u64())
                {
                    let _ = tx.send(MarketEvent::OpenInterestTick(OiPoint {
                        time_ms: t / step_ms * step_ms,        // snap to the candle's open time
                        contracts,
                        usd: contracts * mark_price,
                    }));
                }
            }
            Err(e) => eprintln!("open interest poll failed: {e}"),
        }
        tokio::time::sleep(Duration::from_secs(5)).await;
    }
}
```

Two reusable tricks:

- **`async { ...? ... Ok::<_, E>(..) }`** — an async block lets you use `?` for a group of calls without writing a separate function. The turbofish on `Ok` tells the compiler the block's error type.
- **`.error_for_status()?`** turns 4xx/5xx responses into errors so `?` catches them.

---

## 8. Downloading and Decoding Parquet (+ zstd)

On cold start the heatmap is seeded with the last hour of order-book ticks from a market-data vendor, served as a Parquet file — sometimes raw, sometimes zstd-wrapped. Sniff the magic bytes:

```rust
let raw: bytes::Bytes = http.get(&url).send().await?.bytes().await?;

let parquet_bytes: bytes::Bytes = if raw.starts_with(b"PAR1") {
    raw                                                          // plain Parquet
} else {
    bytes::Bytes::from(zstd::stream::decode_all(&raw[..])?)      // zstd-wrapped
};

use parquet::file::reader::{FileReader, SerializedFileReader};
use parquet::record::Field;

let reader = SerializedFileReader::new(parquet_bytes)?;          // Bytes implements ChunkReader
for row in reader.get_row_iter(None)? {
    let Ok(row) = row else { continue };
    for (name, field) in row.get_column_iter() {
        match (name.as_str(), field) {
            ("event_time", Field::Long(v)) => { /* ... */ }
            ("price", Field::Str(s)) => { let p: f64 = s.parse()?; /* decimal strings keep exact precision */ }
            ("price", Field::Double(v)) => { /* ... */ }
            _ => {}
        }
    }
}
```

The ticks are replayed through the same `LiveOrderBook` and sampled once per minute into heatmap snapshots, so history and live data look identical on screen. (The row API is convenient; for millions of rows, the Arrow column readers are much faster.)

`zstd` wraps a C library and does not build for `wasm32-unknown-unknown`, which is why it sits in the native-only dependency table.

---

## Checklist

- [ ] `timeout` around every `ws.next()` and every HTTP request
- [ ] Reply to `Ping` with `Pong`
- [ ] Outer reconnect loop with a delay
- [ ] Detect and backfill gaps in a spawned task, not inline
- [ ] Owned clones into `tokio::spawn`
- [ ] Throttle what you forward to the UI
- [ ] Base URLs in config, not constants

## Next

- [Bridging Async Tasks and a UI Thread](./02-bridging-async-and-ui-threads)
