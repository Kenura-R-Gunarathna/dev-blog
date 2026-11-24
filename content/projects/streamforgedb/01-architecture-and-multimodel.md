---
title: 01. Unified Multi-Model Architecture
date: 2026-11-12
description: In-depth exploration of StreamForgeDB's polymorphic multi-engine architecture, memory layout, inter-engine routing, and daemon execution lifecycle.
tags: [database, cpp, architecture, multimodel, systems]
lang: cpp
topic: databases
project: streamforgedb
---

# 01. Unified Multi-Model Architecture

Traditional database engines impose a single universal storage engine upon distinct problem domains. Relational databases force time-series logs into heavy B-Trees with high write amplification; pure time-series stores struggle with complex relational joins; key-value stores cannot execute topological traversals; graph databases fail at vectorized columnar aggregations.

StreamForgeDB resolves this architectural impasse with a **hybrid polymorphic architecture**: four specialized engines running co-located in a single C++23 process with shared memory pointers and unified transactional routing.

```mermaid
flowchart TD
    subgraph Client Layer
        PG[psql / DBeaver / BI Tools]
        SDK[Python / C / Go SDKs]
    end

    subgraph Interface & Routing Layer
        Wire[Postgres Wire Protocol Handler]
        Parser[SFQL Parser & Lexer]
        Planner[Cost-Based Unified Query Planner]
    end

    subgraph Core Engines
        TS[Columnar Time-Series Engine]
        REL[libSQL Relational Engine]
        KV[LMDB Key-Value Engine]
        GRAPH[CSR Graph Engine]
    end

    subgraph OS / Storage Hardware
        MMAP[Memory Mapped I/O - Direct Page Cache]
        SSD[NVMe Storage - Splayed Granules]
    end

    PG --> Wire
    SDK --> Wire
    Wire --> Parser
    Parser --> Planner
    
    Planner -->|Time-Series Queries| TS
    Planner -->|Auth & Schema Metadata| REL
    Planner -->|Session & Hot Caching| KV
    Planner -->|Topology & Path Queries| GRAPH

    TS --> MMAP
    REL --> MMAP
    KV --> MMAP
    GRAPH --> MMAP
    MMAP --> SSD
```

---

## 1. The Four Specialized Engines

| Engine | Storage Paradigm | Core Data Structure | Primary Target Workload | Latency SLA |
| :--- | :--- | :--- | :--- | :--- |
| **Columnar Engine** | Append-only Splayed Columns | SIMD-FLS Encoded Granules (`.sfs`) | Millisecond-level tick ingestion & analytical scans | $O(1)$ append, $O(\log N)$ granule seek |
| **Relational Engine** | Write-Ahead Log MVCC | libSQL / SQLite Concurrent B-Trees | User identities, RBAC, schema registries | sub-millisecond ACID writes |
| **Key-Value Engine** | Memory-Mapped COW B+Tree | LMDB Memory Pages | Active session tokens, state tracking, tick caches | < 1 microsecond reads |
| **Graph Engine** | Compressed Sparse Row | In-memory Row Pointer & Column Index Arrays | Entity relationships, network topology, routing | 100M+ edges/sec BFS traversal |

---

## 2. Shared Memory Architecture & Zero-Copy Execution

The key architectural innovation of StreamForgeDB is how queries traverse engine boundaries without serializing or deserializing data.

When a query requests financial ticks joined against user portfolios and relationship paths:
1. The **SFQL Planner** analyzes the query predicates.
2. The **Graph Engine** computes topological adjacency and produces a dense `uint32_t` vector of entity identifiers.
3. This identifier vector is passed directly as a memory slice (`std::span<const uint32_t>`) to the **Columnar Engine**.
4. The Columnar Engine uses the slice to mask vectorized SIMD filter instructions on the splayed granule files on disk via memory mapping (`mmap`).
5. Results are projected directly into the **Postgres Wire Protocol** row buffers without intermediate string transformations or heap allocations.

```cpp
// Zero-allocation span passing across engine boundaries
struct EngineQueryContext {
    std::span<const uint32_t> entity_ids;
    uint64_t timestamp_min;
    uint64_t timestamp_max;
    std::pmr::memory_resource* alloc;
};
```

---

## 3. Daemon Lifecycle & Threading Model

The StreamForgeDB daemon (`sf-db-server`) is designed around a modern hardware-conscious concurrency model:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Operator / systemd
    participant Server as Server Daemon (main.cpp)
    participant Config as INI Parser
    participant Subsystems as Engines (TS, REL, KV, GRAPH)
    participant Net as Postgres Wire Server

    Admin->>Server: Executable launch (sf-db-server --config config.ini)
    Server->>Config: Discover and parse configuration
    Config-->>Server: ServerConfig struct initialized
    Server->>Subsystems: Initialize storage paths & run fsck check
    Subsystems-->>Server: Manifest verified, WAL replayed cleanly
    Server->>Net: Bind to 0.0.0.0:5432 and spawn epoll worker threads
    Net-->>Admin: Server ready to accept incoming client connections
```

* **Worker Pools**: Network I/O is handled via non-blocking asynchronous event loops (`epoll`/`kqueue`), decoupling connection management from CPU-intensive analytical vector pipelines.
* **Core Affinity**: Analytical execution threads are pinned to physical cores to avoid NUMA thrashing and L3 cache cross-invalidation.
* **Signal Handling**: Clean shutdown intercepts `SIGTERM` and `SIGINT`, halts incoming queries, flushes active granule WALs, writes final `MANIFEST` records, and safely unmaps all memory regions.
