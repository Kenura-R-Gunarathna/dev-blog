---
title: "Custom Errors with thiserror & anyhow"
date: 2026-12-02
description: "Designing error types in Rust: a hand-written error enum with Display, Error and From, the same thing in three lines with thiserror, and anyhow for application code that just needs context and a good message."
tags: [rust, basics, error-handling, thiserror, anyhow]
lang: rust
topic: fundamentals
---

# Custom Errors with thiserror & anyhow

`Box<dyn Error>` and `String` errors are fine to start with, but callers can't **branch** on them ("was it a timeout or a bad status?"). The idiomatic split:

| Code | Error style | Crate |
|---|---|---|
| **Libraries** (others call you) | A concrete `enum` of failure kinds | `thiserror` |
| **Applications** (you call others) | One opaque error with context | `anyhow` |

```bash
cargo add thiserror
cargo add anyhow
```

---

## 1. A Hand-Written Error Enum

Understanding what the crates generate makes them less magical:

```rust
use std::fmt;

#[derive(Debug)]
pub enum FeedError {
    Http(reqwest::Error),
    Status(u16),
    Parse(serde_json::Error),
    Timeout,
}

// Human-readable message
impl fmt::Display for FeedError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            FeedError::Http(e) => write!(f, "request failed: {e}"),
            FeedError::Status(code) => write!(f, "server returned HTTP {code}"),
            FeedError::Parse(e) => write!(f, "invalid JSON: {e}"),
            FeedError::Timeout => write!(f, "request timed out"),
        }
    }
}

// Marks it as an error and exposes the underlying cause
impl std::error::Error for FeedError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            FeedError::Http(e) => Some(e),
            FeedError::Parse(e) => Some(e),
            _ => None,
        }
    }
}

// Lets `?` convert automatically
impl From<reqwest::Error> for FeedError {
    fn from(e: reqwest::Error) -> Self { FeedError::Http(e) }
}
impl From<serde_json::Error> for FeedError {
    fn from(e: serde_json::Error) -> Self { FeedError::Parse(e) }
}
```

Usage:

```rust
async fn fetch_klines(client: &reqwest::Client, url: &str) -> Result<Vec<Vec<serde_json::Value>>, FeedError> {
    let resp = client.get(url).send().await?;                       // reqwest::Error -> FeedError::Http
    if !resp.status().is_success() {
        return Err(FeedError::Status(resp.status().as_u16()));
    }
    let text = resp.text().await?;
    Ok(serde_json::from_str(&text)?)                                // serde_json::Error -> FeedError::Parse
}

// Callers can now react differently per kind
match fetch_klines(&client, url).await {
    Err(FeedError::Status(429)) => back_off().await,
    Err(FeedError::Timeout) => retry().await,
    Err(e) => eprintln!("{e}"),
    Ok(rows) => process(rows),
}
```

---

## 2. The Same Thing with `thiserror`

```rust
use thiserror::Error;

#[derive(Debug, Error)]
pub enum FeedError {
    #[error("request failed: {0}")]
    Http(#[from] reqwest::Error),          // #[from] generates From and source()

    #[error("server returned HTTP {0}")]
    Status(u16),

    #[error("invalid JSON: {0}")]
    Parse(#[from] serde_json::Error),

    #[error("request timed out")]
    Timeout,

    #[error("no candle at {time_ms} for {symbol}")]
    MissingCandle { symbol: String, time_ms: u64 },   // fields in the message
}
```

`thiserror` generates exactly the `Display`, `Error` and `From` impls from section 1 — no runtime cost, and it doesn't appear in your public API.

---

## 3. Applications: `anyhow`

In `main.rs`, CLIs, and glue code, you usually just want "fail with a good message". `anyhow::Error` accepts any error type and lets you add **context** at each layer:

```rust
use anyhow::{bail, Context, Result};

fn load_config(path: &str) -> Result<AppConfig> {
    let text = std::fs::read_to_string(path)
        .with_context(|| format!("reading {path}"))?;
    let cfg: AppConfig = serde_json::from_str(&text)
        .context("parsing config JSON")?;
    if cfg.symbol.is_empty() {
        bail!("config has an empty symbol");          // early return with a new error
    }
    Ok(cfg)
}

fn main() -> Result<()> {
    let cfg = load_config("public/config.json")?;
    println!("streaming {}", cfg.symbol);
    Ok(())
}
```

On failure, `main` prints the whole chain:

```text
Error: parsing config JSON

Caused by:
    expected `,` or `}` at line 3 column 5
```

`anyhow::Result<T>` is shorthand for `Result<T, anyhow::Error>`. You can still inspect a specific cause with `err.downcast_ref::<FeedError>()`.

---

## 4. Choosing

```mermaid
flowchart TD
    Q1{"Will other code match on the kind of failure?"}
    Q1 -->|yes| T["thiserror enum"]
    Q1 -->|no| Q2{"Library or application?"}
    Q2 -->|library| T
    Q2 -->|application| A["anyhow + context"]
```

It's normal for one project to use both: `thiserror` in the reusable crates, `anyhow` in the binary that wires them together.

---

## 5. Good Error Messages

- **Lowercase, no trailing period** — they get chained: `reading config.json: permission denied`.
- **Say what you were doing**, not only what failed (`.context("fetching depth snapshot")`).
- **Include the offending value** when small (`invalid timeframe "7x"`).
- **Don't log and return.** Either handle (log, retry, fall back) or propagate — doing both prints the same error twice.

---

## Common Mistakes / Gotchas

- **`anyhow` in a library's public API.** Callers lose the ability to match on error kinds.
- **One giant error enum for a whole project.** Keep enums per module/domain; convert at boundaries.
- **Forgetting `Send + Sync`.** Errors crossing threads or `tokio::spawn` must be `Send`; `anyhow::Error` is, and `thiserror` enums are if their fields are.
- **Losing the cause** with `map_err(|_| MyError::Failed)`. Keep the source (`#[from]` or a `source` field).

---

## Where This Shows Up in FlowLens

- The native pipeline currently uses `Result<_, String>` and `Box<dyn Error + Send + Sync>` and reports failures as status messages in the UI — a natural candidate for a `thiserror` `FeedError` — [The Live Data Pipeline](/projects/flowlens-chart/02-live-data-pipeline).
- Config loading falls back to defaults on any error and logs it — [serde JSON patterns](/languages/rust/serde/01-json-patterns-for-real-apis).

---

## Next

- [Traits](../traits-and-generics/01-traits)
