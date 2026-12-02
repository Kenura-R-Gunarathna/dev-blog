---
title: "Rust Production APIs: Axum, SQLx Migrations, cargo-chef Docker & Azure Deploy"
date: 2026-11-29
description: "Complete guide to building ultra-fast, low-memory Rust REST APIs with Axum, Tokio, SQLx connection pooling and embedded migrations, graceful shutdown, cargo-chef cached Dockerfiles, and Azure Container Apps deployment."
tags: [rust, axum, sqlx, postgresql, api, docker, azure]
lang: rust
topic: rust
---

# Rust Production APIs: Axum, SQLx Migrations, cargo-chef Docker & Azure Deploy

Rust gives you the **lowest memory footprint (~5–15MB RAM)**, **sub-millisecond tail latency**, and **zero garbage-collection pauses**. With **Axum** and **SQLx**, you get ergonomic async handlers, built-in database migrations, and type-safe SQL.

---

## 1. Framework Choice (Resource-Optimized)

| Framework | RAM (idle) | Ecosystem | Best For |
|---|---|---|---|
| **Axum** (Tokio team) | ~5–12 MB | Tower middleware, Tokio | Modern production APIs — clean extractors, zero macros, best Tower/tracing integration |
| **Actix Web** | ~8–15 MB | Mature, standalone | High-throughput APIs if your team already knows Actix |
| **Poem / Rocket** | ~10–15 MB | Smaller | Rapid OpenAPI ergonomics, less Tower compatibility |

> **Recommendation:** **Axum 0.8 + Tokio + SQLx 0.8 + `tower-http`**. Use **`cargo-chef`** in your `Dockerfile` so dependency compilation is cached across builds.

---

## 2. Clean Project Architecture

```text
backend/
├── Cargo.toml
├── Cargo.lock
├── migrations/
│   └── 202611290001_init.sql   # Embedded automatically by sqlx::migrate!()
├── src/
│   ├── main.rs                 # App startup, DB pool, migrations, graceful shutdown
│   ├── state.rs                # Shared AppState (PgPool, Redis, config)
│   ├── error.rs                # Unified AppError -> HTTP JSON response
│   └── routes/
│       ├── mod.rs              # Router composition
│       ├── health.rs           # /health/live & /health/ready
│       └── items.rs            # CRUD handlers
└── Dockerfile                  # Multi-stage cargo-chef build
```

### `Cargo.toml`

```toml
[package]
name = "novacorp-api"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = "0.8"
tokio = { version = "1", features = ["full"] }
tower-http = { version = "0.6", features = ["trace", "cors", "timeout"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
sqlx = { version = "0.8", features = ["runtime-tokio-rustls", "postgres", "migrate", "chrono", "rust_decimal"] }
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter", "json"] }

[profile.release]
lto = true
codegen-units = 1
strip = true
```

> **TLS note:** Using `runtime-tokio-rustls` avoids OpenSSL native linking headaches inside Alpine/Debian slim containers and natively supports Azure PostgreSQL's `?sslmode=require`.

---

## 3. Migrations with SQLx (`sqlx-cli` + Embedded Runner)

### Create & Manage Migrations Locally

```bash
# Install sqlx-cli once (Postgres only for fast install)
cargo install sqlx-cli --no-default-features --features rustls,postgres

# Create a new timestamped SQL migration
sqlx migrate add init

# Run / revert migrations manually
sqlx migrate run
sqlx migrate revert
```

### Migration File (`migrations/202611290001_init.sql`)

```sql
CREATE TABLE IF NOT EXISTS inventory_items (
    id          BIGSERIAL PRIMARY KEY,
    sku         VARCHAR(64) UNIQUE NOT NULL,
    name        VARCHAR(200) NOT NULL,
    quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit_price  DOUBLE PRECISION NOT NULL CHECK (unit_price > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_sku ON inventory_items (sku);
```

At startup, `sqlx::migrate!("./migrations").run(&pool).await?` embeds the `migrations/` folder right into the compiled binary and applies any unapplied migrations automatically.

---

## 4. Production Server: Pool, Probes, Handlers & Graceful Shutdown

```rust
// src/main.rs
use std::{net::SocketAddr, time::Duration};
use axum::{
    extract::{State, Json},
    http::StatusCode,
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use sqlx::{postgres::PgPoolOptions, PgPool};
use tokio::signal;
use tower_http::{cors::CorsLayer, timeout::TimeoutLayer, trace::TraceLayer};

#[derive(Clone)]
struct AppState {
    db: PgPool,
}

#[derive(Serialize, sqlx::FromRow)]
struct Item {
    id: i64,
    sku: String,
    name: String,
    quantity: i32,
    unit_price: f64,
}

#[derive(Deserialize)]
struct CreateItem {
    sku: String,
    name: String,
    quantity: i32,
    unit_price: f64,
}

async fn health_live() -> (StatusCode, &'static str) {
    (StatusCode::OK, r#"{"status":"alive"}"#)
}

async fn health_ready(State(state): State<AppState>) -> (StatusCode, &'static str) {
    match sqlx::query_scalar::<_, i32>("SELECT 1").fetch_one(&state.db).await {
        Ok(_) => (StatusCode::OK, r#"{"status":"ready"}"#),
        Err(_) => (StatusCode::SERVICE_UNAVAILABLE, r#"{"status":"not_ready"}"#),
    }
}

async fn list_items(State(state): State<AppState>) -> Result<Json<Vec<Item>>, StatusCode> {
    let items = sqlx::query_as::<_, Item>(
        "SELECT id, sku, name, quantity, unit_price FROM inventory_items ORDER BY id DESC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(items))
}

async fn create_item(
    State(state): State<AppState>,
    Json(payload): Json<CreateItem>,
) -> Result<(StatusCode, Json<Item>), StatusCode> {
    let item = sqlx::query_as::<_, Item>(
        "INSERT INTO inventory_items (sku, name, quantity, unit_price)
         VALUES ($1, $2, $3, $4)
         RETURNING id, sku, name, quantity, unit_price",
    )
    .bind(payload.sku)
    .bind(payload.name)
    .bind(payload.quantity)
    .bind(payload.unit_price)
    .fetch_one(&state.db)
    .await
    .map_err(|_| StatusCode::BAD_REQUEST)?;

    Ok((StatusCode::CREATED, Json(item)))
}

async fn shutdown_signal() {
    let ctrl_c = async {
        signal::ctrl_c().await.expect("failed to install Ctrl+C handler");
    };
    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("SIGTERM received, draining connections...");
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt().json().init();

    let dsn = std::env::var("DATABASE_URL").expect("DATABASE_URL must be set");
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8000);

    let db = PgPoolOptions::new()
        .max_connections(15)
        .min_connections(2)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&dsn)
        .await?;

    // Run embedded migrations automatically on startup
    sqlx::migrate!("./migrations").run(&db).await?;

    let app = Router::new()
        .route("/health/live", get(health_live))
        .route("/health/ready", get(health_ready))
        .route("/api/items", get(list_items).post(create_item))
        .with_state(AppState { db })
        .layer(TimeoutLayer::new(Duration::from_secs(15)))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http());

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    tracing::info!(%addr, "starting Axum server");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}
```

---

## 5. Fast Multi-Stage `Dockerfile` Using `cargo-chef`

Without `cargo-chef`, every 1-line edit to `src/main.rs` forces Docker/Podman to recompile every crate from scratch (3–5 minutes). `cargo-chef` caches all dependencies in their own Docker layer so subsequent builds finish in ~15 seconds.

```dockerfile
FROM docker.io/library/rust:1.85-slim-bookworm AS chef
RUN cargo install cargo-chef --locked
WORKDIR /app

# Stage 1: Compute dependency recipe
FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

# Stage 2: Build & cache dependencies, then compile app
FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
RUN cargo chef cook --release --recipe-path recipe.json

COPY . .
RUN cargo build --release --bin novacorp-api

# Stage 3: Minimal runtime (~25MB total)
FROM docker.io/library/debian:bookworm-slim AS runner
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -m -u 10001 appuser

WORKDIR /app
COPY --from=builder /app/target/release/novacorp-api /usr/local/bin/novacorp-api

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8000/health/live || exit 1

ENTRYPOINT ["/usr/local/bin/novacorp-api"]
```

---

## 6. Deploying to Azure Container Apps

```bash
# 1. Build linux/amd64 in ACR (avoids slow Apple Silicon QEMU emulation for Rust!)
az acr build --registry "$ACR" --image rust-erp-api:v1 ./backend

# 2. Deploy Container App (runs effortlessly on 0.25 vCPU / 0.5Gi RAM)
az containerapp create \
  --name api-novacorp-rs \
  --resource-group "$RG" \
  --environment env-novacorp \
  --image "$ACR.azurecr.io/rust-erp-api:v1" \
  --registry-server "$ACR.azurecr.io" \
  --registry-identity system \
  --target-port 8000 \
  --ingress external \
  --cpu 0.25 --memory 0.5Gi \
  --min-replicas 1 --max-replicas 5 \
  --env-vars "PORT=8000" "DATABASE_URL=secretref:db-url"
```

---

## 7. Quick Decision Matrix: Python vs. Go vs. Rust for a Sprint

| Metric | Python (FastAPI + Granian) | Go (Chi + pgxpool) | Rust (Axum + SQLx) |
|---|---|---|---|
| **Build/Compile Speed** | Instant | Very Fast (~5–15s) | Slower first build (~2–4m; fast with `cargo-chef`) |
| **Container Image Size** | ~150–200 MB | ~15–20 MB | ~25–35 MB |
| **Idle RAM Usage** | ~50–80 MB | ~12–20 MB | ~5–12 MB |
| **Migration Tool** | Alembic (`alembic upgrade head`) | Goose (`embed.FS` auto-run) | SQLx (`sqlx::migrate!()` auto-run) |
| **Best Choice When…** | You want fastest CRUD + instant `/docs` Swagger + AI/data libraries | You want fast compile + tiny binary + dead-simple concurrency | You want maximum efficiency, zero GC, and compile-time safety |

---

## See also

- [Python Production APIs: FastAPI, Async SQLAlchemy, Alembic & Azure Deploy](/topics/backend-apis/02-fastapi-production-api)
- [Go Production APIs: Chi, pgxpool, Goose Migrations & Azure Deploy](/topics/backend-apis/01-go-production-api)
- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling)
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles)
