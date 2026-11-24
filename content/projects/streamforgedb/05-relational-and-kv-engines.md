---
title: 05. Relational & Key-Value Engines
date: 2026-11-12
description: Architecture of StreamForgeDB's embedded libSQL relational engine for metadata/auth and LMDB memory-mapped key-value engine for high-frequency point lookups.
tags: [database, cpp, relational, kv, lmdb, libsql, sqlite]
lang: cpp
topic: databases
project: streamforgedb
---

# 05. Relational & Key-Value Engines

While the columnar engine is optimized for billions of sequential time-stamped numbers, modern databases require transactional management for user authentication, API key validation, table schema definitions, and ultra-low-latency state caching.

StreamForgeDB integrates two battle-tested engines directly into its unified memory space:
1. **Embedded libSQL** (relational, transactional metadata & RBAC).
2. **LMDB** (zero-copy memory-mapped key-value engine).

---

## 1. Relational Engine: libSQL & Auth Store

StreamForgeDB uses an embedded libSQL engine (an open-source fork of SQLite supporting concurrent multi-writer WAL mode) to manage structured metadata.

```mermaid
classDiagram
    class AuthStore {
        +create_user(username, password_hash, role)
        +authenticate_user(username, password) bool
        +grant_permission(role, table_name, privilege)
        +check_permission(username, table_name, privilege) bool
    }

    class SchemaRegistry {
        +register_table(table_name, column_defs)
        +get_table_schema(table_name) TableSchema
        +alter_table_add_column(table_name, col)
    }

    AuthStore --> libSQL : SQL MVCC Transactions
    SchemaRegistry --> libSQL : Schema Persistence
```

### Managed Tables in libSQL:
* `_sf_users`: User credentials, Argon2id/SHA-256 password digests, user active state.
* `_sf_roles`: Role hierarchy (`admin`, `readwrite`, `readonly`, `service`).
* `_sf_permissions`: Table-level granular access controls (`SELECT`, `INSERT`, `ALTER`, `ADMIN`).
* `_sf_schemas`: Column definitions, data types, encoding types, and compression policies.

Because libSQL runs within the same daemon address space, authentication checks during PostgreSQL wire handshakes require **0 network hops** and complete in less than 50 microseconds.

---

## 2. Key-Value Engine: LMDB Zero-Copy Cache

For tick-level state tracking (e.g., latest price for 50,000 crypto pairs or active WebSocket session tokens), columnar scanning or SQL table lookups are unnecessarily heavy. StreamForgeDB embeds **LMDB (Lightning Memory-Mapped Database)**.

```mermaid
flowchart LR
    subgraph StreamForgeDB Daemon Process
        Pointer[Direct C++ Pointer to Key/Value]
    end

    subgraph OS Virtual Memory
        MmapPage[LMDB Read-Only Memory Map]
    end

    subgraph NVMe Drive
        DataFile[data.mdb on disk]
    end

    Pointer -->|0 Allocations / 0 Copies| MmapPage
    MmapPage -->|Demand Paging| DataFile
```

### Why LMDB?
1. **Zero-Copy Reads**: Reading a value returns a direct memory pointer `const void*` into the operating system page cache. No memory is allocated on the heap, and no bytes are copied.
2. **Single-Writer / Multiple-Reader Non-Blocking Concurrency**: Read transactions require no locks or mutexes and never block incoming writes.
3. **Sub-Microsecond Latency**: Read operations routinely execute in **300 to 800 nanoseconds**, making it suitable for pre-trade risk checks and real-time session lookups.

### C++ Zero-Copy API Example:
```cpp
// Direct zero-copy lookup in StreamForgeDB KV engine
auto val_opt = kv_engine.get("SESSION_TOKEN_998124");
if (val_opt.has_value()) {
    std::string_view session_data = *val_opt;
    // session_data points directly to the mmap page, zero bytes allocated
    process_session(session_data);
}
```
