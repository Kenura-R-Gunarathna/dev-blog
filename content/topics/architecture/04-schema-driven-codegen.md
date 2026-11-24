---
title: "Schema-Driven Codegen: One File to Rule Your Database, SQL Views, and Go Structs"
date: 2026-05-03
description: "How to define a data schema once in a TOML file and automatically generate everything else — database tables, SQL views, and typed Go structs — so nothing ever drifts out of sync."
lang: multi
topic: architecture
tags: [go, clickhouse, codegen, architecture]
---

# Schema-Driven Codegen: One File to Rule Your Database, SQL Views, and Go Structs

Imagine you're building a system that stores millions of financial trades in a database. You need three things that all describe the same data:

1. A **database table** — tells ClickHouse how to store the rows
2. A **Go struct** — lets your Go code read and write rows in a type-safe way
3. A **SQL view** — a stable "clean" layer your queries always read from

If you write all three by hand, they start identical. Six months later, someone renames a column in the database but forgets to update the struct. A type changes in the view but not in the Go code. These bugs are silent — everything compiles, but your data is wrong at runtime.

The fix: write the schema **once** in a simple config file, and generate the other two automatically.

## What Is Code Generation?

Code generation ("codegen") means a program writes code for you. You define the rules in one place, run a tool, and it produces the files. You never manually edit the generated files — you edit the source of truth and regenerate.

You've probably seen this with Protobuf: you write a `.proto` file and run `protoc`, which spits out Go/TypeScript/Python code. Same idea here, but for database schemas.

## The Schema TOML File

The source of truth is a TOML file — a simple configuration format, easier to read than JSON or YAML:

```toml
# schema/aggtrades.toml
format_version = 1
table = "aggTrades"

[[columns]]
name = "agg_trade_id"     # what the raw data file calls it
ch_type = "Int64"         # ClickHouse column type
rename_to = "aggregate_id" # what your code calls it (stable name)

[[columns]]
name = "price"
ch_type = "Decimal(38, 18)"

[[columns]]
name = "transact_time"
ch_type = "DateTime64(3, 'UTC')"
rename_to = "timestamp"

[[columns]]
name = "is_buyer_maker"
ch_type = "UInt8"
```

Notice `rename_to`. This is the key feature: the raw data files from Binance call the column `agg_trade_id`, but your code wants to call it `aggregate_id`. The TOML captures both names, and the generator bridges them everywhere.

## What Gets Generated

Run one command:

```bash
theron schema regen
```

It reads every `.toml` file in `schema/` and produces two files.

### 1. A Go Struct with Type Tags

```go
// generated/schema_structs.go — DO NOT EDIT BY HAND
type AggTradesRow struct {
    AggTradeId   int64           `ch:"agg_trade_id"`
    Price        decimal.Decimal `ch:"price"`
    Quantity     decimal.Decimal `ch:"quantity"`
    TransactTime time.Time       `ch:"transact_time"`
    IsBuyerMaker uint8           `ch:"is_buyer_maker"`
}
```

The `ch:"..."` tags tell the ClickHouse Go driver how to map struct fields to database columns. You never write these by hand — they're generated from the TOML.

### 2. A ClickHouse SQL View

This is where `rename_to` pays off. The generator produces a SQL `VIEW` that exposes stable names regardless of what the raw table uses:

```sql
-- sql/views/aggTrades.sql — DO NOT EDIT BY HAND
CREATE OR REPLACE VIEW v_aggTrades_main AS
SELECT
    multiIf(
        toDate(transact_time) < toDate('2023-01-01'), `agg_trade_id`,
        `agg_trade_id`
    ) AS `aggregate_id`,

    price,
    quantity,

    multiIf(
        toDate(transact_time) < toDate('2023-01-01'), `transact_time`,
        `transact_time`
    ) AS `timestamp`,

    is_buyer_maker
FROM aggTrades;
```

`multiIf()` is ClickHouse's way of writing a CASE statement. Here it bridges column renames across different data eras — older data files used `agg_trade_id`, newer ones use `id`. The view exposes `aggregate_id` regardless. All your application queries read from `v_aggTrades_main` and never need to know about the underlying rename history.

## Why This Matters: The Binance Column Rename Problem

Binance's historical data files have changed column names over the years:

- Files from 2022: column is called `agg_trade_id`
- Files from 2023+: column is called `id`
- Files from 2022: timestamps in `transact_time`
- Files from 2023+: timestamps in `timestamp`

If you hardcode column names in your Go code, you need `if` statements everywhere to handle both eras. If you hardcode them in SQL, queries break depending on which era's data you're querying.

The silver view (the `v_` prefix means "view") absorbs all of this complexity. One query, any era.

## The Bootstrap: Inferring Schema from Live Data

Here's a neat trick: you don't even need to write the TOML by hand for new tables. The bootstrap command samples actual CSV files from Binance's S3 bucket and infers the schema:

```bash
theron schema bootstrap -f aggTrades
# → downloads 50 rows from a Binance S3 ZIP archive
# → reads the CSV headers
# → infers column types (int, float, datetime, bool)
# → writes schema/aggtrades.toml automatically
```

It samples multiple files from different dates to catch historical renames — if a column exists in 2022 files but not 2025 files, the TOML records both, and the generator handles the `multiIf()` automatically.

Then:

```bash
theron schema regen    # generates Go + SQL from the TOML
theron schema apply    # pushes the SQL view to ClickHouse
```

Or all three at once:

```bash
theron schema sync -f aggTrades
```

## The Key Rule

The only files you ever edit are the `schema/*.toml` files. The generated files (`generated/schema_structs.go`, `sql/views/*.sql`) are committed to git — so code review shows exactly what changed — but you never write them by hand.

This is the discipline that keeps everything in sync: one source of truth, everything else derived from it.

---

## See also

- [Monorepos: What They Are, Why You'd Want One, and When You Wouldn't](./01-monorepo-guide.md) — Keeping schemas and generated code together in one repository
- [Three-Tier Data Collection](./06-websocket-s3-rest-collection.md) — How S3 CSV ingestion uses the generated schema definitions
- [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md) — Querying the generated `v_aggTrades_main` view for candles and footprints
