---
title: "Redis as a Real-Time Data Pipeline: Streams, Pub/Sub, and Hash Patterns"
date: 2026-05-03
description: "How to use Redis as the backbone of a real-time data pipeline — using Streams for buffered ingestion, Pub/Sub for fan-out to live subscribers, and Hashes for latest-value storage. Includes concrete patterns from a live market data system."
lang: multi
topic: architecture
tags: [redis, architecture, data-engineering, go]
---

# Redis as a Real-Time Data Pipeline: Streams, Pub/Sub, and Hash Patterns

## Redis Isn't Just a Cache

Most developers know Redis as a key-value cache — put data in, get data out, set a TTL. But Redis has several data structures that make it a powerful backbone for real-time pipelines:

- **Streams** — append-only log with consumer groups (like Kafka, but simpler)
- **Pub/Sub** — fire-and-forget message broadcasting
- **Hashes** — key-value maps with field-level gets and sets
- **Sorted Sets** — ordered data with score-based queries

A real-time market data pipeline uses all of these, each for a different job. Understanding which tool fits which job is the key.

## The Problem: WebSocket to Database

Here's the situation: a WebSocket connection delivers trades at high frequency (hundreds per second during volatile markets). ClickHouse is great for bulk inserts but not individual row inserts — you want to batch 1000+ rows at once.

Naive approach:
```go
// Bad — one INSERT per trade
for msg := range websocketChan {
    clickhouse.Insert(ctx, msg)  // slow, high overhead
}
```

The problem: ClickHouse has overhead per INSERT regardless of row count. One thousand INSERT statements with one row each is 100× slower than one INSERT with 1000 rows.

Better approach: buffer in Redis, flush in batches.

## Redis Streams: Buffered Ingestion

A Redis Stream is an append-only log. Think of it like a persistent queue — producers write to it, consumers read from it, and the data stays until explicitly deleted or trimmed.

**Write to stream (producer — WebSocket handler):**

```go
// Every incoming trade gets appended to the stream
rdb.XAdd(ctx, &redis.XAddArgs{
    Stream: "trades:BTCUSDT",
    MaxLen: 10000,      // trim to last 10k entries
    Approx: true,       // approximate trim (faster)
    Values: map[string]any{
        "id":       trade.AggregateID,
        "price":    trade.Price.String(),
        "qty":      trade.Quantity.String(),
        "ts":       trade.Timestamp.UnixMilli(),
        "is_maker": trade.IsBuyerMaker,
    },
})
```

`XAdd` is O(1) — it just appends to the log. The WebSocket handler doesn't touch ClickHouse at all. It writes to Redis and moves on.

**Read from stream (consumer — flush worker):**

```go
// Flush worker runs every 200ms
func RunTradesFlusher(ctx context.Context, rdb *redis.Client, ch *clickhouse.Conn) {
    cursor := "$"  // start from now (or restore from Redis on restart)

    for {
        results, _ := rdb.XRead(ctx, &redis.XReadArgs{
            Streams: []string{"trades:BTCUSDT", cursor},
            Count:   5000,   // read up to 5000 entries at once
            Block:   200 * time.Millisecond,
        })

        if len(results) == 0 || len(results[0].Messages) == 0 {
            continue
        }

        batch := parseMessages(results[0].Messages)
        ch.AsyncInsert(ctx, "INSERT INTO aggTrades VALUES", batch)

        // Advance cursor to last-read ID
        cursor = results[0].Messages[len(results[0].Messages)-1].ID
        rdb.Set(ctx, "flush:trades:BTCUSDT:lastID", cursor, 0)
    }
}
```

`XRead` with `Block: 200ms` means: "give me up to 5000 messages, but wait up to 200ms if none are available." This achieves natural batching — during a trade burst, you get large batches. During quiet periods, you wait for the timeout.

The cursor (`lastID`) is persisted in Redis. On process restart, the flush worker resumes from where it left off — no trades dropped, no duplicates (ClickHouse deduplicates by trade ID anyway).

## Pub/Sub: Live Fan-Out to gRPC Subscribers

Streams are great for buffered, persistent queues. But for live streaming to connected chart clients, you want something different: fire-and-forget broadcast to all current subscribers.

That's Pub/Sub.

```go
// WebSocket handler — publish every trade immediately
rdb.Publish(ctx, "channel:trades:BTCUSDT", tradeJSON)
```

```go
// gRPC StreamTrades handler — subscribe and forward to client
func (s *Server) StreamTrades(req *pb.StreamTradesRequest, stream pb.CollectorService_StreamTradesServer) error {
    pubsub := s.rdb.Subscribe(stream.Context(), "channel:trades:BTCUSDT")
    defer pubsub.Close()

    ch := pubsub.Channel()
    for {
        select {
        case msg := <-ch:
            trade := parseTrade(msg.Payload)
            stream.Send(&pb.Trade{
                AggregateId:  trade.ID,
                Price:        trade.Price,
                // ...
            })
        case <-stream.Context().Done():
            return nil  // client disconnected
        }
    }
}
```

The same trade is published once and received by all connected chart clients simultaneously. If 10 clients are connected, all 10 get the trade. If 0 clients are connected, the publish is a no-op — no buffering, no storage. Messages are gone once delivered.

This is exactly what you want for live order book updates — you only care about the latest state. Stale order book snapshots are useless.

## The Redis Key Schema

In a real pipeline, many different data types coexist in Redis. A clear naming convention prevents key collisions:

| Key Pattern | Type | Description | TTL |
|---|---|---|---|
| `trades:{symbol}` | Stream | Buffered trades for flush | trimmed at 10k |
| `liquidations:{symbol}` | Stream | Buffered liquidations | trimmed at 5k |
| `channel:trades:{symbol}` | Pub/Sub | Live trade broadcast | n/a |
| `channel:depth:{symbol}` | Pub/Sub | Live order book broadcast | n/a |
| `candle:{symbol}:{intervalMs}` | Hash | Open (unconfirmed) candle | none |
| `stats:{symbol}:latest` | Hash | Latest market stats snapshot | none |
| `ticker:{symbol}` | Hash | Latest 24h ticker data | none |
| `bookTicker:{symbol}` | Hash | Best bid/ask | none |
| `flush:trades:{symbol}:lastID` | String | Flush worker cursor | none |

## Hashes: Latest-Value Storage

Some data doesn't need history — you only care about the latest value. Best bid/ask price, the current open candle, the latest 24h ticker. Redis Hashes are perfect for this.

```go
// Store latest ticker (overwrites previous values)
rdb.HSet(ctx, "ticker:BTCUSDT",
    "open",   ticker.Open,
    "high",   ticker.High,
    "low",    ticker.Low,
    "close",  ticker.Close,
    "volume", ticker.Volume,
    "ts",     ticker.Time.UnixMilli(),
)

// Read specific fields
fields, _ := rdb.HMGet(ctx, "ticker:BTCUSDT", "close", "volume", "ts").Result()
```

`HSet` on a Hash is O(N) where N is the number of fields. Reading individual fields with `HGet` or `HMGET` is O(1) or O(N-fields) respectively — fast for small hashes.

For the open (unconfirmed) candle, the server reads the current partial candle from Redis and merges it with completed candles from ClickHouse before sending to the chart. This gives real-time candle updates without writing to ClickHouse on every tick.

## Choosing Between Stream, Pub/Sub, and Hash

| Use case | Pattern | Why |
|---|---|---|
| Buffer → batch insert to DB | Stream | Persistent, cursor-based, survives restarts |
| Live broadcast to N clients | Pub/Sub | Fire-and-forget, no storage overhead |
| Latest value of a single entity | Hash | Overwrites in-place, fast field reads |
| Ordered set by score | Sorted Set | e.g., leaderboard, time-windowed ranking |
| Simple flag or counter | String | Smallest, fastest |

A common mistake: using Pub/Sub when you need persistence. If your consumer is down for 30 seconds, Pub/Sub messages from that window are permanently lost. Use a Stream instead.

Another common mistake: using a Stream when you only need the latest value. Storing every ticker update in a stream creates unbounded growth. Just use a Hash and overwrite it.

## Why Redis Instead of Kafka or RabbitMQ?

For a system where everything runs on one machine or a small cluster:

**Kafka** is designed for distributed, high-throughput, multi-consumer event logs. It's powerful but heavy — requires its own broker process, ZooKeeper (or KRaft), separate consumer group management. Overkill if you have one producer and two consumers.

**RabbitMQ** is a message broker with routing, queues, and acknowledgements. More complex to operate than Redis for a simple pipeline.

**Redis** is already in your stack (for caching, rate limiting, pub/sub). Streams give you 90% of Kafka's functionality for this use case. The operational burden is zero if Redis is already running.

The tradeoff: Redis Streams don't partition across brokers like Kafka does. If you need multi-machine fan-out at millions of messages per second, Kafka is the right tool. For a single-machine pipeline with hundreds of messages per second, Redis is simpler and good enough.

---

## See also

- [Three-Tier Data Collection](./06-websocket-s3-rest-collection.md) — How WebSocket ingestion feeds Redis Streams and Pub/Sub
- [Serving gRPC and HTTP from One Go Server with ConnectRPC](./03-grpc-connect-dual-server.md) — Forwarding Redis Pub/Sub events to live ConnectRPC/gRPC streams
- [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md) — Merging Redis partial candles with historical ClickHouse candles
