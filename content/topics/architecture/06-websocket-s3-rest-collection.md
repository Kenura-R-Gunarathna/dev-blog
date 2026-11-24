---
title: "Three-Tier Data Collection: WebSocket, S3 Archives, and REST Gap Filling"
date: 2026-05-03
description: "How to combine live WebSocket streams, bulk S3 ZIP downloads, and REST API gap recovery into a single pipeline that handles history, real-time data, and missed data seamlessly."
lang: multi
topic: architecture
tags: [go, architecture, data-engineering, websocket]
---

# Three-Tier Data Collection: WebSocket, S3 Archives, and REST Gap Filling

## The Problem With Just Using a WebSocket

If you're collecting market data, the most obvious approach is: connect to the exchange WebSocket, receive every trade as it happens, write it to the database. Simple.

This works fine *while your system is running*. But what about:

- **Historical data?** The WebSocket only gives you data from now forward. How do you get the last 3 years?
- **Downtime?** If your system was offline for 2 hours, you missed 2 hours of data. The WebSocket doesn't replay missed messages.
- **Slow REST backfill?** Downloading a year of trades via REST API (limited to 1000 rows per request) would take days.

The solution is a **three-tier architecture**: each tier handles what it's best at, and all tiers write to the same storage layer that automatically handles duplicates.

## Tier 1: WebSocket (Real-Time, Low Latency)

The WebSocket connection subscribes to multiple data streams from Binance simultaneously:

```go
streams := []string{
    "btcusdt@aggTrade",         // every trade, ~100ms latency
    "btcusdt@depth20@100ms",    // top 20 order book levels
    "btcusdt@forceOrder",       // liquidation events
    "btcusdt@markPrice@1s",     // mark price + funding rate
    "btcusdt@ticker",           // 24h rolling statistics
}
// wss://fstream.binance.com/stream?streams=...
```

Each message type has a different destination:

| Stream | Where it goes |
|---|---|
| `aggTrade` | Redis stream → flush worker → ClickHouse (persisted permanently) |
| `depth20` | Redis pub/sub only (in-memory order book, not persisted) |
| `forceOrder` | Redis stream → flush worker → ClickHouse |
| `markPrice` | Redis stream → flush worker → ClickHouse |
| `ticker`, `kline`, `bookTicker` | Redis hash (latest value only — old values overwritten) |

**Why Redis in the middle?** Instead of writing each trade directly to ClickHouse (slow, individual INSERTs), the WebSocket handler writes to a Redis stream (fast, in-memory). A separate flush worker reads the stream in batches and does efficient bulk INSERTs to ClickHouse every few hundred milliseconds. This decouples the collection speed from the database write speed.

## Tier 2: S3 Archives (Bulk History, Efficient)

Binance publishes historical data as ZIP archives at `data.binance.vision`. A daily ZIP file contains all trades for one day as a CSV. A monthly ZIP contains a full month.

Downloading a year of BTCUSDT trade history:
- Via REST: ~500,000 requests (1000 trades per request), would take days
- Via S3 ZIPs: ~365 daily files, done in minutes

The pipeline streams ZIPs without saving them to disk first:

```go
resp, _ := http.Get(zipURL)
// Read ZIP central directory (at end of file) to find inner files
zr, _ := zip.NewReader(resp.Body, contentLength)

for _, f := range zr.File {
    rc, _ := f.Open()
    scanner := bufio.NewScanner(rc)
    for scanner.Scan() {
        row := parseCSVRow(scanner.Text())
        batch = append(batch, row)
        if len(batch) >= 10000 {
            clickhouse.Insert(ctx, batch)
            batch = batch[:0]
        }
    }
}
```

The CSV parser uses the `schema/aggtrades.toml` column definitions — so it automatically handles the column rename history (older files use `agg_trade_id`, newer ones use `id`). The schema contract drives both the ingest parser and the silver view SQL.

## Tier 3: REST API (Precision Gap Filling)

S3 archives have a publishing delay — yesterday's data appears after a few hours. And S3 doesn't help for gaps that are just a few minutes long (from WebSocket downtime).

For those cases, the REST API fills the gap by fetching specific trade ID ranges:

```go
// Binance: GET /fapi/v1/aggTrades?symbol=BTCUSDT&fromId=1000&limit=1000
func FetchTradeRange(symbol string, fromID, toID int64) ([]Trade, error) {
    var all []Trade
    cursor := fromID
    for cursor <= toID {
        batch, _ := binanceClient.GetAggTrades(symbol, cursor, 1000)
        all = append(all, batch...)
        if len(batch) == 0 { break }
        cursor = batch[len(batch)-1].ID + 1
    }
    return all, nil
}
```

The loop fetches 1000 trades per request, moving the cursor forward until it reaches `toID`. This is rate-limited (Binance allows 1200 "weight" per minute), but for small gaps it's fast enough.

## Why Deduplication Happens at the Storage Layer

The three tiers overlap. WebSocket delivers trade ID 50000. A gap recovery job fetches the same trade via REST. An S3 daily ZIP also contains it.

You could try to prevent duplicates at the collection layer: before inserting, check if the trade exists. But this adds a database query per trade — expensive at scale, and it introduces race conditions between parallel workers.

The better approach: **insert freely, let the storage layer deduplicate**.

ClickHouse's `ReplacingMergeTree` engine does this automatically. It deduplicates rows with the same `ORDER BY` key `(symbol, timestamp, aggregate_id)` during background merges. Insert the same trade from three different sources — ClickHouse stores it once.

The only thing you need to remember: query with `FINAL` to get deduplicated results before the next merge runs:

```sql
SELECT count() FROM aggTrades FINAL WHERE symbol = 'BTCUSDT'
```

## The Integrated Pipeline

Running all three tiers together:

```bash
theron backfill pipeline
```

This single command runs all of these in one process:
- **WebSocket anchor** — live trades, sequence checking
- **S3 discovery** — periodic scan for new daily/monthly ZIPs
- **Gap auditor** — SQL window function scan every 10 minutes
- **Worker pool** — processes the sync_tasks queue (REST fills + S3 downloads)

On restart, it picks up where it left off — `sync_tasks` remembers what was in progress.

Or for separate deployment (useful if you want to scale the API server independently):

```bash
# Terminal 1: live data collection
theron collect --streams aggTrade,forceOrder,markPrice --pollers all

# Terminal 2: historical backfill + gap recovery
theron backfill pipeline

# Terminal 3: API server for the chart
theron serve
```

All three share the same Redis and ClickHouse. The API server reads from ClickHouse regardless of which tier wrote the data.

## The REST Pollers (Fourth Tier, Roughly)

In addition to the three main tiers, some data only comes from REST endpoints on a polling schedule:

| Endpoint | Interval | Data |
|---|---|---|
| `/fapi/v1/openInterest` | 30s | Open interest |
| `/futures/data/globalLongShortAccountRatio` | 5m | Long/short ratio |
| `/futures/data/takerBuySellVol` | 5m | Taker buy/sell volume |

These are polled on a schedule and written to the `market_stats` ClickHouse table. They're not available in real-time streams or historical archives — only REST. The LOCF enrichment in the candle query (explained in [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md)) uses this data to attach the nearest OI snapshot to each candle.

## What You End Up With

After the system runs for a week, you have:
- Complete trade history going back as far as Binance's S3 archives (years)
- Live trades arriving within milliseconds
- Any gap from downtime automatically detected and filled
- One table with all data from all three sources, deduplicated

The key design insight: don't try to coordinate sources at collection time. Use idempotent storage and let each tier independently write what it knows. The database absorbs the overlap.

---

## See also

- [Redis as a Real-Time Data Pipeline](./05-redis-realtime-pipeline.md) — Buffering WebSocket trades in Redis Streams before bulk insertion
- [Self-Healing Data Pipelines](./07-self-healing-pipelines.md) — Automatic gap detection and recovery via `sync_tasks`
- [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md) — Deduplicating with `ReplacingMergeTree` and querying candles
