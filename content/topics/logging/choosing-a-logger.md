---
title: "Choosing a logging library across languages"
date: 2026-11-24
description: "A practical, no-jargon cheat sheet for picking the right logger in C++, Go, Rust, Python, and TypeScript — plus the rules that apply everywhere."
lang: multi
topic: logging
tags: [logging, cpp, go, rust, python, typescript]
---

# Choosing a logging library across languages

Every language has ten logging libraries, and most of them solve the exact same three problems:

1. **Levels** — silence noisy `debug` logs in production, keep `warn` and `error`.
2. **Structure** — print readable text locally, and key-value or JSON logs when a server is running.
3. **Speed without losing crash logs** — write fast without dropping the last 5 lines right before your app dies.

Here is the short, practical pick for each language so you don't waste an afternoon comparing libraries.

---

## The quick picks

| Language | Default everyday pick | Low-latency / power pick | Why |
|---|---|---|---|
| **C++** | [**spdlog**](../../languages/cpp/spdlog/01-first-log.md) | [**Quill**](../../languages/cpp/quill/01-first-log.md) | `spdlog` works in 2 lines for 90% of apps. Switch to `Quill` when nanoseconds on the calling thread matter (trading, audio, game loops). |
| **Go** | `log/slog` *(stdlib)* | `zerolog` / `zap` | `log/slog` (Go 1.21+) is built-in, structured, and fast enough for almost everything. Reach for `zerolog` only if profiling proves logging is a bottleneck. |
| **Rust** | `tracing` + `tracing-subscriber` | `tracing` *(same!)* | Structured spans + async-aware out of the box. Much better than older `log` + `env_logger` once you have async tasks. |
| **Python** | `logging` *(stdlib)* | `structlog` or `loguru` | Stdlib `logging` is fine for libraries; `loguru` gives great ergonomics for scripts/scrapers; `structlog` shines for JSON logs in services. |
| **JS / TS** | `pino` | `pino` *(same!)* | Fast, JSON-by-default, tiny overhead. Pair with `pino-pretty` in local dev so it's easy on the eyes. |

---

## Four rules that apply in every language

1. **Log structured fields, not giant interpolated sentences** once an app goes to production.
   - Harder to search: `"Failed to fetch https://shop.lk after 3 retries (timeout 5000ms)"`
   - Easy to filter & alert on: `event="fetch_failed" domain="shop.lk" retries=3 timeout_ms=5000`
2. **Always rotate file logs.** An unrotated log file on a small VPS will eventually fill the disk and crash your app. Set a max file size + backup count (or daily rotation).
3. **Flush on `error` (or use a backtrace ring buffer).** Buffered file writers and async queues are fast, but if your process crashes, unflushed logs vanish. Flush automatically on `warn`/`error` — or keep a ring buffer of recent debug logs that only dumps when an error happens.
4. **Never log secrets.** Keep API keys, tokens, cookies, and passwords out of logs — especially when dumping HTTP headers or request payloads.

---

## Deep-dive guides in this blog

- **C++ — spdlog (10-part series):** [Start with 01-first-log.md](../../languages/cpp/spdlog/01-first-log.md)
- **C++ — Quill (8-part series):** [Start with 01-first-log.md](../../languages/cpp/quill/01-first-log.md)
