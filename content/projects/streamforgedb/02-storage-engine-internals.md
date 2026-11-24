---
title: 02. Columnar Storage Engine & SIMD Codecs
date: 2026-11-12
description: Technical deep dive into StreamForgeDB's splayed columnar granule file format (.sfs), SIMD-accelerated FLS bit-packing, Frame-of-Reference (FOR), and delta compression.
tags: [database, cpp, storage, simd, compression, performance]
lang: cpp
topic: databases
project: streamforgedb
---

# 02. Columnar Storage Engine & SIMD Codecs

The StreamForgeDB Columnar Storage Engine is designed to achieve maximum memory bandwidth utilization on modern x86_64 and ARM64 CPUs. By breaking down tables into splayed individual column files grouped into fixed-size granules, the engine achieves instantaneous vectorized scans without reading irrelevant fields into cache.

---

## 1. Splayed Granule Architecture (`.sfs`)

In StreamForgeDB, a table is not stored as a single monolithic file. Instead, it is partitioned horizontally into immutable chunks called **Granules** (typically 65,536 or 131,072 rows), and splayed vertically by column:

```text
/data/tables/trades/
├── MANIFEST               <- Current table snapshot metadata (v3 protocol)
├── MANIFEST.prev          <- Atomic rollback safety buffer
├── SYMBOLS                <- Dictionary-encoded string registry
├── ts.0000000001.sfs      <- Timestamp column, Granule 1
├── px.0000000001.sfs      <- Price column, Granule 1
├── q.0000000001.sfs       <- Quantity column, Granule 1
├── sym.0000000001.sfs     <- Symbol ID column, Granule 1
├── ts.0000000002.sfs      <- Timestamp column, Granule 2
└── ...
```

### Advantages of the Splayed File Layout:
1. **Zero Row Amplification**: A query calculating `AVG(px) WHERE ts BETWEEN T1 AND T2` never loads `sym` or `q` into CPU cache lines.
2. **Predictable Memory Mapping**: Each `.sfs` granule file is mapped directly into virtual memory via `mmap(MAP_SHARED)`. OS page caches handle pre-fetching naturally.
3. **True Parallel Scanning**: Worker threads can process granule `0000000001` and `0000000002` independently without locking shared file handles.

---

## 2. Granule Binary File Header

Each `.sfs` file starts with a compact 64-byte aligned header:

```cpp
struct alignas(64) SfsHeader {
    uint32_t magic;           // 0x53465342 ("SFSB" - StreamForge Splayed Binary)
    uint16_t version;         // Format version (e.g., 0x0003)
    uint16_t codec_type;      // 0 = RAW, 1 = FOR, 2 = DELTA_FOR, 3 = FLS_SIMD, 4 = ZSTD
    uint32_t row_count;       // Exact number of values in this granule
    uint32_t uncompressed_sz; // Uncompressed payload size in bytes
    uint32_t compressed_sz;   // On-disk payload size in bytes
    uint64_t min_value;       // Minimum value in granule (for zone map filtering)
    uint64_t max_value;       // Maximum value in granule
    uint64_t checksum_xxh64;  // xxHash64 cryptographic integrity hash
    uint8_t  reserved[16];    // Alignment padding to exactly 64 bytes
};
```

Because `min_value` and `max_value` are embedded directly in the 64-byte header, query execution can prune entire granules in $O(1)$ time without reading the compressed payload:

$$\text{Skip Granule if } T_{\text{start}} > \text{header.max\_value} \lor T_{\text{end}} < \text{header.min\_value}$$

---

## 3. SIMD Fast Linear Scaling (`FLS`) & Frame-of-Reference (`FOR`)

For high-frequency numeric data (timestamps, prices, volumes), standard generic compression algorithms like gzip or zstd create massive CPU decompression bottlenecks. StreamForgeDB uses **SIMD Fast Linear Scaling (FLS)** and **Delta Frame-of-Reference (FOR)**.

```mermaid
graph LR
    Raw[Raw 64-bit Monotonic Timestamps] -->|Delta Step| Diffs[Consecutive Differences]
    Diffs -->|FOR Step| Residuals[Subtract Min Delta]
    Residuals -->|Bit-Packing| Packed[FLS SIMD Bit-Packed Stream]
```

### The Compression Pipeline:
1. **Delta Transform**: Compute difference between adjacent entries:
   $$\Delta_i = x_i - x_{i-1}$$
2. **Frame of Reference**: Subtract the minimum delta in the block:
   $$R_i = \Delta_i - \Delta_{\min}$$
3. **Bit-Width Calculation**: Determine the minimum bit width $B$ required to represent $\max(R_i)$:
   $$B = \lceil \log_2(\max(R_i) + 1) \rceil$$
4. **SIMD Vector Packing**: Pack values into continuous registers using AVX-512 / AVX2 / ARM NEON instructions.

### Vectorized Decompression Performance:
On an AVX-512 capable CPU, StreamForgeDB decodes up to **8 billion 64-bit integer values per second per core**, transforming query bottlenecks from CPU compute bounds directly into raw memory bus throughput bounds.
