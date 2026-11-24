---
title: 08. Configuration, Telemetry & Operations
date: 2026-11-12
description: Production operational runbook for StreamForgeDB, including native config.ini parameters, CLI precedence overrides, telemetry metrics, and deployment options.
tags: [database, cpp, devops, configuration, telemetry, operations]
lang: cpp
topic: databases
project: streamforgedb
---

# 08. Configuration, Telemetry & Operations

Operating StreamForgeDB in production is designed to be straightforward and predictable. The server requires zero external services (no ZooKeeper, no etcd, no JVM runtime). A single static binary with a clean `.ini` configuration file runs on bare metal, inside Docker, or as a systemd service.

---

## 1. Native `config.ini` Configuration

StreamForgeDB features a built-in, zero-dependency C++23 INI parser ([`src/server/ini_parser.hpp`](file:///Users/kenura/work/projects/StreamForgeDB/src/server/ini_parser.hpp)). It automatically discovers configuration files in standard locations:

```text
Discovery Precedence:
1. Explicit CLI argument:  sf-db-server --config /path/to/custom.ini
2. Working directory:      ./config.ini
3. System configuration:   /etc/streamforge/config.ini
```

### Full Configuration Example (`config.ini`):
```ini
[server]
# Network bind address and Postgres Wire Protocol port
bind_address = 0.0.0.0
port = 5432
max_connections = 1024
worker_threads = 8

[storage]
# Data directory root and disk sync guarantees
data_dir = /var/lib/streamforge/data
wal_dir = /var/lib/streamforge/wal
granule_size = 65536
# Sync policies: always (maximum durability) | interval | never
fsync_mode = interval
fsync_interval_ms = 50

[memory]
# Ingestion memory pool and OS page cache limits
ingest_buffer_mb = 512
max_mmap_cache_gb = 16
enable_huge_pages = true

[metrics]
# Internal Prometheus metrics telemetry endpoint
enable_telemetry = true
telemetry_port = 9100
```

---

## 2. CLI Parameter Overrides

Every INI configuration key can be dynamically overridden at server launch without editing files on disk:

```bash
# Launch with custom data directory and debug logging
./build/sf-db-server \
  --config /etc/streamforge/config.ini \
  --data-dir /mnt/nvme0/streamforge \
  --port 5433 \
  --verbose
```

**Order of Precedence:**
$$\text{CLI Flags} > \text{Explicit Config File} > \text{Auto-discovered INI} > \text{Compiled Defaults}$$

---

## 3. Telemetry & Prometheus Observability

When `enable_telemetry = true`, StreamForgeDB exposes an HTTP scrape endpoint at `http://localhost:9100/metrics`:

```text
# HELP sfdb_ingested_rows_total Total number of ticks ingested
# TYPE sfdb_ingested_rows_total counter
sfdb_ingested_rows_total{table="trades"} 48921820

# HELP sfdb_query_latency_seconds Query latency percentiles
# TYPE sfdb_query_latency_seconds summary
sfdb_query_latency_seconds{quantile="0.5"} 0.00042
sfdb_query_latency_seconds{quantile="0.99"} 0.00185

# HELP sfdb_active_connections Current active Postgres wire clients
# TYPE sfdb_active_connections gauge
sfdb_active_connections 42

# HELP sfdb_granules_total Total number of splayed granules on disk
# TYPE sfdb_granules_total gauge
sfdb_granules_total{table="trades"} 746
```

---

## 4. Systemd Service Deployment

```ini
[Unit]
Description=StreamForgeDB Ultra-Fast Time-Series Database
After=network.target

[Service]
Type=simple
User=streamforge
Group=streamforge
LimitNOFILE=65536
ExecStart=/usr/local/bin/sf-db-server --config /etc/streamforge/config.ini
Restart=always
RestartSec=3s

[Install]
WantedBy=multi-user.target
```
