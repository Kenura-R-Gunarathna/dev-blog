---
title: "Logging & Observability"
date: 2026-12-02
description: "Quick reference for picking and configuring structured, async, and low-latency logging libraries across C++, Go, Rust, Python, and TypeScript."
tags: [logging, cpp, go, rust, python, typescript]
lang: multi
topic: logging
---

# Logging & Observability

A quick lookup for picking the right logger for each language and workload — whether you need nanosecond hot-path latency in C++ or zero-boilerplate structured JSON logs in a cloud API.

---

## Quick Pick by Language

| Language | Default / General-Purpose | High-Throughput / Low-Latency | Guide |
|---|---|---|---|
| **C++** | [**spdlog**](/languages/cpp/spdlog/) (`{fmt}` syntax, rotating sinks, async mode) | [**Quill**](/languages/cpp/quill/) (lock-free SPSC queue, off-thread formatting) | [Choosing a Logger](./choosing-a-logger) |
| **Go** | `log/slog` (stdlib structured JSON/text) | `zerolog` / `zap` (zero-allocation hot path) | [Choosing a Logger](./choosing-a-logger) |
| **Rust** | `tracing` + `tracing-subscriber` (spans + async context) | `tracing` with non-blocking appender | [Choosing a Logger](./choosing-a-logger) |
| **Python** | `structlog` (structured JSON + stdlib integration) | `loguru` (ergonomic scripts & services) | [Choosing a Logger](./choosing-a-logger) |
| **TypeScript / Node** | `pino` (fast JSON logs) | `pino` (worker-thread transports) | [Choosing a Logger](./choosing-a-logger) |

---

## Deep-Dive Guides

- [Choosing a logging library across languages](./choosing-a-logger)
- [C++ spdlog: Getting Started & 10-Part Guide](/languages/cpp/spdlog/)
- [C++ Quill: Getting Started & 8-Part Guide](/languages/cpp/quill/)
