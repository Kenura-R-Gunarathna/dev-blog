---
title: "Go Production APIs: Chi, pgxpool, Goose Migrations & Azure Deploy"
date: 2026-11-29
description: "Complete guide to building ultra-lean, fast Go REST APIs with Chi (or stdlib net/http), pgxpool connection pooling, Goose SQL migrations (CLI + embedded), graceful shutdown, ~15MB static Dockerfiles, and Azure Container Apps deployment."
tags: [go, chi, pgx, goose, postgresql, api, docker, azure]
lang: go
topic: go
---

# Go Production APIs: Chi, pgxpool, Goose Migrations & Azure Deploy

Go is an ideal cloud-native API language: it compiles to a single **~15MB static binary**, starts in **< 50ms** (zero cold-start pain on serverless/Container Apps), and handles thousands of concurrent requests in **~15–30MB RAM**.

---

## 1. Framework Choice (Resource-Optimized)

| Framework | RAM (idle) | Stdlib `net/http` Compatible? | Best For |
|---|---|---|---|
| **Chi (`go-chi/chi/v5`)** | ~10–15 MB | **Yes (100%)** | Production APIs: tiny, idiomatic, composable middleware, zero lock-in |
| **Go 1.22+ `net/http`** | ~10 MB | Native | Zero external router dependencies (`GET /items/{id}` built-in) |
| **Echo / Gin** | ~15–20 MB | Mostly | Batteries-included binding/validation if your team already knows them |
| **Fiber** | ~15 MB | No (`fasthttp`) | Extreme microbenchmarks, but breaks standard `net/http` middleware |
| **gorilla/mux** | ~15 MB | Yes | Legacy/familiar projects; slower regex-based linear matching (largely superseded by `chi` and Go 1.22+ `net/http`) |

> **Recommendation:** Use **`chi/v5`** + **`pgx/v5/pgxpool`** + **`goose/v3`**. Everything stays idiomatic, fast, and easy to debug.

---

## 2. Clean Project Architecture

```text
backend/
├── cmd/
│   └── api/
│       └── main.go            # Wiring, config, DB pool, graceful shutdown
├── internal/
│   ├── config/
│   │   └── config.go          # Env var loading & validation
│   ├── db/
│   │   └── postgres.go        # pgxpool setup + embedded Goose runner
│   ├── handler/
│   │   ├── health.go          # /health/live & /health/ready
│   │   └── items.go           # HTTP JSON handlers
│   └── repo/
│       └── items_repo.go      # Parameterized SQL queries (or sqlc generated)
├── migrations/
│   ├── embed.go               # //go:embed *.sql
│   └── 2026112901_init.sql    # Versioned Up/Down SQL migrations
├── go.mod
├── go.sum
└── Dockerfile
```

### Install Packages

```bash
go mod init novacorp-api
go get github.com/go-chi/chi/v5
go get github.com/jackc/pgx/v5/pgxpool
go get github.com/jackc/pgx/v5/stdlib
go get github.com/pressly/goose/v3
```

---

## 3. Database Pool & Embedded Migrations (`Goose`)

Embedding your SQL migrations directly into the Go binary via `//go:embed *.sql` means you never have to ship separate migration scripts or worry about missing files in containers.

### Migration File (`migrations/2026112901_init.sql`)

```sql
-- +goose Up
CREATE TABLE IF NOT EXISTS inventory_items (
    id          BIGSERIAL PRIMARY KEY,
    sku         VARCHAR(64) UNIQUE NOT NULL,
    name        VARCHAR(200) NOT NULL,
    quantity    INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    unit_price  NUMERIC(12, 2) NOT NULL CHECK (unit_price > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_sku ON inventory_items (sku);

-- +goose Down
DROP TABLE IF EXISTS inventory_items;
```

### Embed Helper (`migrations/embed.go`)

```go
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
```

### Connection Pool + Migration Runner (`internal/db/postgres.go`)

```go
package db

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"novacorp-api/migrations"
)

func NewPool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse dsn: %w", err)
	}
	cfg.MaxConns = 15
	cfg.MinConns = 2
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.HealthCheckPeriod = 1 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, err
	}

	// Startup retry loop so container waits cleanly for Postgres
	for i := 1; i <= 8; i++ {
		if err = pool.Ping(ctx); err == nil {
			return pool, nil
		}
		time.Sleep(time.Duration(i) * time.Second)
	}
	return nil, fmt.Errorf("db unreachable after retries: %w", err)
}

func RunMigrations(dsn string) error {
	sqlDB, err := sql.Open("pgx", dsn)
	if err != nil {
		return err
	}
	defer sqlDB.Close()

	goose.SetBaseFS(migrations.FS)
	if err := goose.SetDialect("postgres"); err != nil {
		return err
	}
	return goose.Up(sqlDB, ".")
}
```

### Goose CLI Commands (Optional for Manual Control)

```bash
brew install goose

# Create a new timestamped migration file
goose -dir migrations create add_orders_table sql

# Check status, apply, or roll back manually
goose -dir migrations postgres "$DATABASE_URL" status
goose -dir migrations postgres "$DATABASE_URL" up
goose -dir migrations postgres "$DATABASE_URL" down
```

---

## 4. Main Server: Chi Router, Health Probes & Graceful Shutdown

```go
// cmd/api/main.go
package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"novacorp-api/internal/db"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	dsn := os.Getenv("DATABASE_URL") // Azure: add ?sslmode=require
	port := os.Getenv("PORT")
	if port == "" {
		port = "8000"
	}

	ctx := context.Background()
	pool, err := db.NewPool(ctx, dsn)
	if err != nil {
		slog.Error("failed to connect to db", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := db.RunMigrations(dsn); err != nil {
		slog.Error("migration failed", "err", err)
		os.Exit(1)
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(15 * time.Second))

	r.Get("/health/live", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"alive"}`))
	})

	r.Get("/health/ready", func(w http.ResponseWriter, r *http.Request) {
		if err := pool.Ping(r.Context()); err != nil {
			http.Error(w, `{"status":"not_ready"}`, http.StatusServiceUnavailable)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ready"}`))
	})

	r.Get("/api/items", func(w http.ResponseWriter, r *http.Request) {
		rows, err := pool.Query(r.Context(), "SELECT id, sku, name, quantity, unit_price FROM inventory_items ORDER BY id DESC")
		if err != nil {
			http.Error(w, "query failed", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		type Item struct {
			ID        int64   `json:"id"`
			SKU       string  `json:"sku"`
			Name      string  `json:"name"`
			Quantity  int     `json:"quantity"`
			UnitPrice float64 `json:"unit_price"`
		}
		items := make([]Item, 0)
		for rows.Next() {
			var it Item
			if err := rows.Scan(&it.ID, &it.SKU, &it.Name, &it.Quantity, &it.UnitPrice); err == nil {
				items = append(items, it)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(items)
	})

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
	}

	// Start server & wait for SIGTERM / SIGINT
	go func() {
		slog.Info("listening", "port", port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server error", "err", err)
			os.Exit(1)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	slog.Info("shutting down gracefully...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
```

---

## 5. Ultra-Small Multi-Stage `Dockerfile` (~15MB Image)

```dockerfile
FROM docker.io/library/golang:1.24-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /app/server ./cmd/api

FROM docker.io/library/alpine:3.21 AS runner
RUN apk add --no-cache ca-certificates wget \
 && adduser -D -H appuser

WORKDIR /app
COPY --from=builder /app/server /app/server

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/health/live || exit 1

ENTRYPOINT ["/app/server"]
```

---

## 6. Deploying to Azure Container Apps

```bash
# 1. Build linux/amd64 image in ACR (takes ~20s for Go!)
az acr build --registry "$ACR" --image go-erp-api:v1 ./backend

# 2. Deploy Container App (runs smoothly on the smallest 0.25 vCPU / 0.5Gi SKU)
az containerapp create \
  --name api-novacorp-go \
  --resource-group "$RG" \
  --environment env-novacorp \
  --image "$ACR.azurecr.io/go-erp-api:v1" \
  --registry-server "$ACR.azurecr.io" \
  --registry-identity system \
  --target-port 8000 \
  --ingress external \
  --cpu 0.25 --memory 0.5Gi \
  --min-replicas 1 --max-replicas 5 \
  --env-vars "PORT=8000" "DATABASE_URL=secretref:db-url"
```

> **Note for Azure PostgreSQL:** Include `?sslmode=require` in your `DATABASE_URL` secret stored in Azure Key Vault.

---

## See also

- [Python Production APIs: FastAPI, Async SQLAlchemy, Alembic & Azure Deploy](/topics/backend-apis/02-fastapi-production-api)
- [Rust Production APIs: Axum, SQLx, Migrations & Azure Deploy](/topics/backend-apis/03-axum-production-api)
- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling)
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles)
