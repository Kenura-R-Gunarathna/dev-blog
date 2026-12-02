---
title: "Architecture & Data Pipelines"
date: 2026-12-02
description: "Reference documentation for monorepos, Protobuf vs FlatBuffers, ConnectRPC/gRPC, schema-driven codegen, Redis real-time pipelines, self-healing ingestion, and ClickHouse time-series."
tags: [architecture, protobuf, flatbuffers, grpc, redis, clickhouse]
lang: multi
topic: architecture
---

# Architecture & Data Pipelines

Practical reference guides for designing high-throughput, strongly-typed distributed systems — from wire formats and RPC servers to real-time Redis pipelines, self-healing ingestion, and ClickHouse time-series analytics.

---

## Quick Decision Matrix

| Problem | Recommended Pattern | Deep-Dive Guide |
|---|---|---|
| Multiple services & languages sharing schemas | Monorepo (Bazel / Turborepo / Taskfile) | [01. Monorepo Guide](./01-monorepo-guide) |
| Service-to-service RPC vs zero-copy hot-path reads | **Protobuf** for RPC/APIs, **FlatBuffers** for zero-copy C++/low-latency feeds | [02. FlatBuffers vs Protobuf](./02-flatbuffers-vs-protobuf) |
| Serving browsers, mobile, and native gRPC from one Go server | **ConnectRPC** (gRPC + gRPC-Web + HTTP/JSON on one port) | [03. gRPC + Connect Dual Server](./03-grpc-connect-dual-server) |
| Keeping DB tables, SQL views, and Go structs in sync | Single-source-of-truth TOML schema + codegen | [04. Schema-Driven Codegen](./04-schema-driven-codegen) |
| Real-time ingestion + live fan-out + latest-value cache | **Redis Streams** (ingest) + **Pub/Sub** (fan-out) + **Hashes** (latest state) | [05. Redis Real-Time Pipeline](./05-redis-realtime-pipeline) |
| Combining live feeds with historical backfill | 3-tier: **WebSocket** (live) + **S3 ZIPs** (bulk) + **REST** (gap fill) | [06. Three-Tier Data Collection](./06-websocket-s3-rest-collection) |
| Detecting & repairing missed ticks automatically | Sequence numbers + SQL window gap detection + recovery queue | [07. Self-Healing Pipelines](./07-self-healing-pipelines) |
| OHLCV candles & footprint charts over billions of ticks | **ClickHouse** materialized views + explicit timezone-aligned buckets | [08. ClickHouse Financial Time-Series](./08-clickhouse-financial-timeseries) |

---

## Core CLI Tools Setup

::: code-group

```bash [macOS (Homebrew)]
brew install protobuf flatbuffers bufbuild/buf/buf redis clickhouse
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install -y protobuf-compiler flatbuffers-compiler redis-tools
# buf CLI:
curl -sSL "https://github.com/bufbuild/buf/releases/latest/download/buf-Linux-x86_64" \
  -o /usr/local/bin/buf && chmod +x /usr/local/bin/buf
```

```bash [Arch Linux]
sudo pacman -S protobuf flatbuffers buf redis
```

```powershell [Windows (winget / Scoop)]
winget install Google.Protobuf bufbuild.buf
scoop install flatbuffers redis
```

:::

---

## All Architecture Guides

1. [Monorepos: What They Are, Why You'd Want One, and When You Wouldn't](./01-monorepo-guide)
2. [FlatBuffers and Protobuf in One System](./02-flatbuffers-vs-protobuf)
3. [Serving gRPC and HTTP from One Go Server with ConnectRPC](./03-grpc-connect-dual-server)
4. [Schema-Driven Codegen: One File to Rule DB, SQL Views & Go Structs](./04-schema-driven-codegen)
5. [Redis as a Real-Time Data Pipeline: Streams, Pub/Sub & Hashes](./05-redis-realtime-pipeline)
6. [Three-Tier Data Collection: WebSocket, S3 Archives & REST Gap Filling](./06-websocket-s3-rest-collection)
7. [Self-Healing Data Pipelines](./07-self-healing-pipelines)
8. [ClickHouse for Financial Data: Candles, Footprints & the Timezone Trap](./08-clickhouse-financial-timeseries)
