---
title: 04. SFQL Query Engine & Postgres Wire Protocol
date: 2026-11-12
description: Architecture of the SFQL parser, AST planner, vectorized aggregation pipelines, ASOF joins, and the Postgres Wire Protocol (pgwire) server.
tags: [database, cpp, sfql, postgres, sql, parser, query-engine]
lang: cpp
topic: databases
project: streamforgedb
---

# 04. SFQL Query Engine & Postgres Wire Protocol

StreamForgeDB exposes both high-performance SQL compatibility and specialized time-series syntax extensions via its native dialect: **SFQL (SQL+)**. To allow seamless drop-in integration with existing business intelligence dashboards, Grafana, DBeaver, and ORMs, the engine natively speaks the standard **PostgreSQL Wire Protocol v3.0**.

---

## 1. SFQL Syntax & Temporal Extensions

While standard ANSI SQL operates primarily on unordered sets of relational tuples, financial and IoT telemetry requires order-preserving operations and fuzzy temporal joins.

### Key SFQL Language Extensions:

#### A. Temporal Fuzzy Join (`ASOF JOIN`)
Matches records from two time-series tables where timestamps are closest without looking into the future:

```sql
SELECT 
    t.timestamp,
    t.symbol,
    t.price AS trade_price,
    q.bid AS prevailing_bid,
    q.ask AS prevailing_ask
FROM trades t
ASOF JOIN quotes q 
    ON t.symbol = q.symbol 
    AND t.timestamp >= q.timestamp
WHERE t.timestamp >= '2026-11-11 09:30:00'
```

#### B. Dynamic Time Bucketing (`SAMPLE BY`)
Downsamples millions of raw ticks into aggregated interval bars (OHLCV) with vectorized grouping:

```sql
SELECT 
    FIRST(price) AS open,
    MAX(price)   AS high,
    MIN(price)   AS low,
    LAST(price)  AS close,
    SUM(volume)  AS volume
FROM trades
WHERE symbol = 'NVDA'
SAMPLE BY 1m FILL(PREVIOUS);
```

#### C. Temporal Range Filters (`LATEST BY`)
Returns the latest known state for every unique entity in $O(1)$ amortized time:

```sql
SELECT * FROM device_telemetry
LATEST BY device_id;
```

---

## 2. Parser & AST Execution Pipeline

The query pipeline transforms raw SQL text into hardware-optimized vector instructions:

```mermaid
flowchart TD
    SQL[Raw SQL Query String] --> Lexer[Zero-Copy StringView Lexer]
    Lexer --> Parser[Recursive Descent AST Parser]
    Parser --> AST[Abstract Syntax Tree Node Graph]
    AST --> Analyzer[Semantic Analysis & Type Checking]
    Analyzer --> Planner[Cost-Based Logical Planner]
    Planner --> Optimizer[Predicate Pushdown & Zone-Map Pruning]
    Optimizer --> VectorExec[Vectorized SIMD Execution Engine]
    VectorExec --> ResultBuffer[Postgres Row Buffer Format]
```

1. **Zero-Copy Lexing**: Identifiers and string literals are represented as `std::string_view` referencing the incoming network packet memory directly, completely eliminating string allocation during tokenization.
2. **Zone-Map Pruning**: The planner compares `WHERE` clause timestamp ranges against granule header `[min_value, max_value]` bounds, instantly discarding up to 99% of granules without disk I/O.
3. **Vectorized Batch Processing**: Intermediate expressions are computed over blocks of 2,048 values using CPU vector registers rather than the traditional Volcanian tuple-at-a-time iterator model.

---

## 3. Postgres Wire Protocol Server (`pgwire`)

StreamForgeDB listens on standard port `5432` and implements the full PostgreSQL v3.0 frontend/backend protocol:

```mermaid
sequenceDiagram
    autonumber
    participant Client as psql / Python psycopg2
    participant PGWire as StreamForgeDB pgwire Handler
    participant Engine as SFQL Execution Engine

    Client->>PGWire: StartupMessage (user, database, client_encoding)
    PGWire-->>Client: AuthenticationOk (0)
    PGWire-->>Client: ParameterStatus (server_version, server_encoding)
    PGWire-->>Client: ReadyForQuery ('I')

    Client->>PGWire: Query ('SELECT * FROM trades LIMIT 5;')
    PGWire->>Engine: Parse and execute query
    Engine-->>PGWire: Column schemas & vectorized row batch
    PGWire-->>Client: RowDescription (field count, type OIDs)
    loop For each row batch
        PGWire-->>Client: DataRow packets
    end
    PGWire-->>Client: CommandComplete ('SELECT 5')
    PGWire-->>Client: ReadyForQuery ('I')
```

Because it implements standard protocol OIDs (`INT8`, `FLOAT8`, `TIMESTAMPTZ`, `VARCHAR`), standard database drivers in Python (`asyncpg`, `psycopg2`, `SQLAlchemy`), Rust (`tokio-postgres`), Go (`pgx`), and Node.js (`pg`) connect with zero custom libraries required.
