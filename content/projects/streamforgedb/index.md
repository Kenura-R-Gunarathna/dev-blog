---
title: StreamForgeDB Architectural & Internals Guide
date: 2026-11-12
description: Master technical documentation, architecture specifications, and internals manual for StreamForgeDB — the ultra-fast C++23 multi-model time-series database.
tags: [database, cpp, architecture, internals, storage, sfql, timeseries]
lang: cpp
topic: databases
project: streamforgedb
---

# StreamForgeDB: Complete Architectural & Internals Guide

**StreamForgeDB** is an ultra-fast, zero-dependency C++23 multi-model database engine engineered specifically for high-throughput time-series ingestion, low-latency financial analytics, graph topological navigation, and zero-copy transactional lookups.

Unlike traditional database systems that compromise by attempting to fit every data model into a single generic B-Tree or LSM-Tree, StreamForgeDB implements a **polymorphic multi-engine architecture**. Each engine operates on data structures optimized directly for modern CPU memory hierarchies and cache line bandwidths.

```mermaid
graph TD
    Client[Client Applications / BI / Postgres Clients]
    
    subgraph StreamForgeDB Daemon
        PGWire[Postgres Wire Protocol v3.0 / Port 5432]
        CLI[Direct C-API / Embedded sf_store.h]
        
        Parser[SFQL & SQL+ Recursive Descent Parser]
        Planner[Cost-Based Vectorized Query Planner]
        
        subgraph Polymorphic Storage Engines
            Columnar[Columnar Time-Series Engine<br/>Splayed Granules & SIMD FLS]
            Relational[libSQL Concurrency Engine<br/>WAL Multi-Writer Relational Store]
            KV[LMDB Engine<br/>Mmap Zero-Copy Key-Value Cache]
            Graph[CSR Graph Engine<br/>Compressed Sparse Row Topological Traversal]
        end
    end
    
    Client -->|SQL / SFQL Queries| PGWire
    Client -->|Zero-Copy Embed| CLI
    
    PGWire --> Parser
    CLI --> Parser
    Parser --> Planner
    
    Planner --> Columnar
    Planner --> Relational
    Planner --> KV
    Planner --> Graph
```

---

## Documentation Curriculum

Explore each subsystem in deep technical detail:

1. [**01. Unified Multi-Model Architecture**](/projects/streamforgedb/01-architecture-and-multimodel)
   Examines the polymorphic runtime architecture, memory isolation boundaries, zero-copy inter-engine data routing, and the daemon initialization sequence.

2. [**02. Columnar Storage Engine & SIMD Codecs**](/projects/streamforgedb/02-storage-engine-internals)
   Deep dive into splayed granule layouts (`.sfs` files), Frame-of-Reference (`FOR`), Fast Linear Scaling (`FLS`), delta bit-packing, and SIMD hardware acceleration.

3. [**03. WAL, Manifest Protocol & Durability Guarantees**](/projects/streamforgedb/03-wal-manifest-and-durability)
   The `MANIFEST v3` commit protocol, Write-Ahead Logging, crash-resilience proofs, zero-data-loss rollback drills, and the offline `sf-fsck` forensic repair tool.

4. [**04. SFQL Query Engine & Postgres Wire Protocol**](/projects/streamforgedb/04-sfql-and-postgres-protocol)
   Lexer/parser architecture, AST representation, vectorized pipeline execution, temporal `ASOF JOIN`, window functions, and native Postgres Wire Protocol (`pgwire`).

5. [**05. Relational & Key-Value Engines**](/projects/streamforgedb/05-relational-and-kv-engines)
   Concurrent multi-writer libSQL integration, RBAC and user permission tables, and zero-allocation memory-mapped LMDB key-value caching.

6. [**06. Compressed Sparse Row (CSR) Graph Subsystem**](/projects/streamforgedb/06-graph-csr-and-traversal)
   Mathematical foundations of CSR, cache-line-packed adjacency arrays, 100M+ edges/sec BFS/DFS traversals, and hybrid relational-graph querying.

7. [**07. C-API & Polyglot Runtime Bindings**](/projects/streamforgedb/07-capi-and-polyglot-bindings)
   C-ABI stability, `sf_store.h` export interface, zero-copy memory buffers, Python `ctypes`/Arrow bindings, and embedding StreamForgeDB inside external hosts.

8. [**08. Configuration, Telemetry & Operations**](/projects/streamforgedb/08-configuration-and-operations)
   Zero-dependency native `config.ini` parser, CLI precedence rules, Prometheus-compatible telemetry metrics, live reloads, and operational deployment topologies.

9. [**09. Benchmarks, Performance Profiles & Hardening Drills**](/projects/streamforgedb/09-benchmarks-and-performance)
   Empirical micro-benchmarks against DuckDB and ClickHouse, compiler optimization flags (`-O3 -march=native`), and fuzzing and collision resilience stress tests.
