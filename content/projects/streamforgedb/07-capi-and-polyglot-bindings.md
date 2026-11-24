---
title: 07. C-API & Polyglot Runtime Bindings
date: 2026-11-12
description: Stable C-ABI interface (sf_store.h), memory buffer management, Python ctypes and Apache Arrow integration, and embedding StreamForgeDB in external runtimes.
tags: [database, cpp, capi, python, arrow, polyglot, bindings]
lang: cpp
topic: databases
project: streamforgedb
---

# 07. C-API & Polyglot Runtime Bindings

While network protocols (like Postgres Wire) provide broad interoperability, maximum-performance applications (such as low-latency algorithmic trading engines or in-process machine learning feature stores) cannot afford TCP/IP serialization overhead.

StreamForgeDB exports a battle-tested, zero-allocation C Application Binary Interface (C-ABI) declared in [`sf_store.h`](file:///Users/kenura/work/projects/StreamForgeDB/src/capi/sf_store.h).

---

## 1. The C-ABI Specification (`sf_store.h`)

All exported functions follow standard `extern "C"` linkage, enabling seamless binding to C, C++, Rust, Python, Go, Java (JNI), and C# (.NET P/Invoke).

```c
#ifndef SF_STORE_H
#define SF_STORE_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct sf_db_t sf_db_t;
typedef struct sf_cursor_t sf_cursor_t;

// Open or initialize a database instance
sf_db_t* sf_db_open(const char* data_path, const char* config_path);

// Close and release database resources
void sf_db_close(sf_db_t* db);

// Fast zero-copy batch ingestion
int sf_db_ingest_ticks(
    sf_db_t* db,
    const char* table_name,
    const uint64_t* timestamps,
    const uint32_t* symbol_ids,
    const double* prices,
    const double* quantities,
    size_t count
);

// Query execution returning a columnar cursor
sf_cursor_t* sf_db_query(sf_db_t* db, const char* sfql_query);

// Retrieve raw pointer to column memory slice (zero-copy)
const void* sf_cursor_get_column(
    sf_cursor_t* cursor,
    size_t col_index,
    size_t* out_byte_len,
    size_t* out_row_count
);

void sf_cursor_free(sf_cursor_t* cursor);

#ifdef __cplusplus
}
#endif

#endif // SF_STORE_H
```

---

## 2. Python Integration with `ctypes` & Apache Arrow

Using the C-API, Python developers can query StreamForgeDB and wrap the returned memory buffers directly into Apache Arrow tables or NumPy arrays without copying a single byte:

```python
import ctypes
import pyarrow as pa

# Load the compiled shared object
lib = ctypes.CDLL("./build/libsf_store.so")

# Configure return types
lib.sf_db_open.restype = ctypes.c_void_p
lib.sf_db_open.argtypes = [ctypes.c_char_p, ctypes.c_char_p]

db = lib.sf_db_open(b"/var/lib/streamforge/data", b"config.ini")

# Execute high-throughput analytical query
cursor = lib.sf_db_query(db, b"SELECT price, volume FROM trades WHERE symbol = 'AAPL'")

# Retrieve zero-copy pointer to prices column
out_len = ctypes.c_size_t()
out_rows = ctypes.c_size_t()
ptr = lib.sf_cursor_get_column(cursor, 0, ctypes.byref(out_len), ctypes.byref(out_rows))

# Wrap directly into a zero-copy PyArrow Buffer
buffer = pa.foreign_buffer(ptr, out_len.value)
arrow_prices = pa.Array.from_buffers(pa.float64(), out_rows.value, [None, buffer])

print(f"Loaded {len(arrow_prices)} prices in 0 copies!")
```

---

## 3. Embedding StreamForgeDB into Rust or Go

Because the C-API does not rely on complex C++ exception handling or dynamic memory allocators across the ABI boundary, embedding StreamForgeDB inside external hosts is straightforward:

* **In Rust**: Bindings are generated automatically via `bindgen`, exposing safe Rust wrappers with RAII `Drop` implementations calling `sf_db_close`.
* **In Go**: Accessible directly via standard `cgo` directives without intermediate C wrapper shims.
