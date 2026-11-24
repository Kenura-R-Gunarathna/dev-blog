---
title: "Self-Healing Data Pipelines: How to Build Systems That Fix Their Own Gaps"
date: 2026-05-03
description: "A practical guide to building data pipelines that automatically detect missing data and recover it without operator intervention — using sequence numbers, SQL window functions, and a task queue."
lang: multi
topic: architecture
tags: [architecture, clickhouse, go, data-engineering]
---

# Self-Healing Data Pipelines: How to Build Systems That Fix Their Own Gaps

Here's the reality of running any system that collects real-time data: things will go wrong. Your WebSocket connection will drop at 3am. Your process will restart in the middle of a busy trading session. The network will hiccup for 30 seconds.

When that happens, you miss data. The question is: does your system notice, and does it fix itself?

A "self-healing" pipeline is one that can answer yes to both. This post explains how to build one.

## The Two Types of Gaps

Before we talk about solutions, let's understand the problem. There are two different ways data can go missing:

**Live gaps** happen while the system is running. The WebSocket is connected, but for 2 seconds the connection stutters and you miss 50 trades. Your process is still running — it just lost some messages in flight.

**Restart gaps** happen when the process stops and restarts. If the system was down for 20 minutes, you missed everything in that window. When it comes back up, it has no memory of what was missed.

These need different detection strategies because they happen in different contexts.

## Detecting Live Gaps: Sequence Numbers

Binance's aggregated trade stream assigns every trade a monotonically increasing ID. "Monotonically increasing" just means the numbers always go up, one by one: 1001, 1002, 1003, 1004...

If you receive trade 1001, then the next trade you receive is 1005 — you missed 1002, 1003, and 1004. This is detectable with a single comparison:

```go
// Run this check on every single incoming trade
if trade.ID != lastSeenID + 1 {
    // We skipped some IDs — there's a gap
    gap := GapTask{
        Symbol: trade.Symbol,
        FromID: lastSeenID + 1,
        ToID:   trade.ID - 1,
        Reason: "ws_sequence_break",
    }
    queueForRecovery(gap)
}

lastSeenID = trade.ID  // remember the last ID we saw
```

Cost: one integer comparison per trade. Zero database queries. Gap detected the instant it happens.

The limitation: `lastSeenID` is stored in memory. When the process restarts, it resets to zero, and the first incoming trade passes the check regardless of what was missed during downtime.

## Detecting Restart Gaps: SQL Window Functions

Window functions are a SQL feature that let you look at rows in relation to their neighbors — not just the current row in isolation. ClickHouse's `leadInFrame()` function returns the value of the *next* row:

```sql
-- Run this every 10 minutes as a background job
SELECT
    aggregate_id,
    leadInFrame(aggregate_id, 1) OVER (
        PARTITION BY symbol
        ORDER BY aggregate_id
        ROWS BETWEEN CURRENT ROW AND 1 FOLLOWING
    ) AS next_id
FROM v_aggTrades_main FINAL
WHERE timestamp >= now() - INTERVAL 1 HOUR
HAVING next_id - aggregate_id > 1  -- gap detected: IDs are not consecutive
```

Breaking this down:
- `PARTITION BY symbol` — check each trading pair separately
- `ORDER BY aggregate_id` — look at trades in ID order
- `leadInFrame(aggregate_id, 1)` — "what is the ID of the next row?"
- `HAVING next_id - aggregate_id > 1` — if the next ID is more than 1 higher, there's a gap

Each row this query returns tells you: "between `aggregate_id` and `next_id`, trades are missing." This runs every 10 minutes regardless of whether the process was restarted — it looks at what's actually in the database and finds the holes.

## The sync_tasks Table: One Queue for Everything

Here's the design decision that ties it all together: every gap recovery task — whether detected by sequence checking or by the SQL audit — goes into **one ClickHouse table**:

```sql
CREATE TABLE sync_tasks (
    id         UUID,
    symbol     String,
    task_type  Enum('REST_GAP', 'S3_ZIP', 'S3_MONTHLY'),
    status     Enum('pending', 'in_progress', 'done', 'failed'),
    from_id    Int64,
    to_id      Int64,
    created_at DateTime64(3),
    attempts   UInt8,
    error      String
) ENGINE = ReplacingMergeTree(created_at)
ORDER BY (symbol, task_type, from_id);
```

Why one table? Because it becomes the single source of truth for the health of your data. You can answer questions like:
- "What gaps are currently being filled?" → `WHERE status = 'in_progress'`
- "What failed and needs attention?" → `WHERE status = 'failed'`
- "How much data was recovered today?" → `WHERE status = 'done' AND created_at > today()`

The system's interactive TUI reads this table live and shows it as a monitor view — no log digging needed.

## Three Ways to Fill a Gap

Not all gaps are the same size, and different sizes have different optimal recovery methods.

**Method 1 — Monthly S3 Archive.** If the gap spans an entire month (e.g., the process was never run for a whole month), Binance publishes monthly ZIP archives on their public S3 bucket. One HTTP download, potentially millions of trades.

**Method 2 — Daily S3 Archive.** If the gap is a full day but less than a month, grab the daily ZIP. Still very efficient.

**Method 3 — REST API.** For sub-day gaps (the most common case — a few minutes of downtime), use the Binance REST API to fetch specific trade ID ranges. This is slower because REST is rate-limited (1200 requests/minute), but it can fill any gap regardless of size.

The recovery system automatically picks the most efficient method based on gap size. Small gap → REST. Big gap → S3.

## The Full Self-Healing Loop

Put it all together and the pipeline looks like this:

```
Every trade coming in:
    → check sequence number
    → if gap found → add REST_GAP to sync_tasks

Every 10 minutes:
    → run window function audit on ClickHouse
    → for each gap found → add REST_GAP to sync_tasks

Continuously:
    → worker pool reads pending sync_tasks
    → fetches missing data from Binance (REST or S3)
    → inserts into ClickHouse
    → marks task done
```

The beautiful part: this is **idempotent**. That means you can run recovery multiple times on the same gap and you won't get duplicate data. ClickHouse's `ReplacingMergeTree` engine deduplicates rows with the same `(symbol, timestamp, aggregate_id)` key during background merges. Insert the same trade 10 times, ClickHouse stores it once.

## What "Self-Healing" Actually Looks Like

You set this up, go to sleep, and the system runs overnight. In the morning, `sync_tasks` shows:

```
2026-05-02 03:17:44  BTCUSDT  REST_GAP  done   (filled 147 trades missed during 2min network drop)
2026-05-02 06:30:01  BTCUSDT  S3_ZIP    done   (filled yesterday's full trading day, 1.2M trades)
```

No alerts. No manual intervention. No gaps in the data. The system noticed, queued the work, and fixed it while you were asleep.

That's the goal: a pipeline that treats gaps as a normal operational condition to be handled automatically, not an emergency requiring human intervention.

---

## See also

- [Three-Tier Data Collection](./06-websocket-s3-rest-collection.md) — Combining WebSocket, S3 archives, and REST backfill
- [Redis as a Real-Time Data Pipeline](./05-redis-realtime-pipeline.md) — Buffering live trades before ClickHouse ingestion
- [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md) — `ReplacingMergeTree` deduplication and analytical queries
