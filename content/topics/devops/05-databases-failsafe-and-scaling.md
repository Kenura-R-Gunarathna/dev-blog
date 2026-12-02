---
title: "Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling"
date: 2026-11-29
description: "Complete engineering guide to connecting containerized apps to single or multiple databases (PostgreSQL, Redis, MongoDB/Blob), building fail-safe self-healing services (health probes, pooling, graceful degradation, failover), and scaling vertically vs. horizontally on Azure."
tags: [databases, architecture, scaling, failsafe, azure, devops, podman]
lang: multi
topic: devops
---

# Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling

Running one container locally is easy. Making a cloud system **connect reliably to one or more databases**, **survive failures without downtime**, and **scale cleanly under load** is what separates a toy demo from production cloud architecture.

---

## 1. Single Database vs. Multiple Databases (Polyglot Persistence)

In an ERP or multi-module cloud platform, different workloads have different data shapes. You rarely want to force everything into one database engine once traffic grows:

| Data Store | Role in an ERP / Web Platform | Why Use It |
|---|---|---|
| **PostgreSQL** (Relational / ACID) | Orders, invoices, inventory, users, ledger | Strong consistency, transactions, foreign keys, complex joins |
| **Redis / Valkey** (In-Memory Key-Value) | Sessions, JWT blocklist, API caching, rate limiting, job queues | Sub-millisecond reads, relieves load on Postgres, enables stateless horizontal scaling. **Valkey** (`valkey/valkey:8-alpine`) is a 100% wire-compatible, BSD open-source drop-in replacement for Redis. |
| **MongoDB / Azure Cosmos DB** (Document) | Audit logs, product catalogs with flexible attributes, form templates | Schema flexibility, high write throughput |
| **Azure Blob Storage** (Object) | PDF invoices, employee photos, CSV exports | Cheap, durable, never store uploaded files on container disk |

```mermaid
flowchart TB
  API["Stateless API Replicas<br/>(Azure Container Apps)"]
  API -->|"Writes (ACID)"| PG_P["PostgreSQL Primary<br/>(Private VNet)"]
  API -->|"Heavy Reads / Reports"| PG_R["PostgreSQL Read Replica"]
  PG_P -.->|"Async Replication"| PG_R
  API -->|"Cache / Sessions / Rate Limit<br/>(Degrades gracefully if down)"| REDIS["Azure Cache for Redis"]
  API -->|"PDFs / Exports"| BLOB["Azure Blob Storage<br/>(Private Container)"]
```

### Multi-DB `docker-compose.yml` (Local Podman / Docker)

All services share an isolated `internal` network. Databases use `expose` (or localhost-only bindings) instead of exposing publicly, and every backing service has a `healthcheck`.

```yaml
services:
  postgres:
    image: docker.io/library/postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-erp_user}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-localdevpass}
      POSTGRES_DB: ${POSTGRES_DB:-novacorp}
    ports:
      - "127.0.0.1:5432:5432"   # localhost only on Mac
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-erp_user} -d ${POSTGRES_DB:-novacorp}"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [backend_net]

  redis:
    # Drop-in open-source alternative: docker.io/valkey/valkey:8-alpine (same wire protocol & SDKs!)
    image: docker.io/valkey/valkey:8-alpine
    command: ["valkey-server", "--appendonly", "yes"]
    expose:
      - "6379"
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "valkey-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [backend_net]

  mongo:
    image: docker.io/library/mongo:7
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_USER:-audit_user}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_PASSWORD:-localdevpass}
    expose:
      - "27017"
    volumes:
      - mongodata:/data/db
    networks: [backend_net]

  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "8000:8000"
    env_file:
      - .env
    environment:
      # Same app code works locally and on Azure — only env vars change!
      DATABASE_URL: postgresql://${POSTGRES_USER:-erp_user}:${POSTGRES_PASSWORD:-localdevpass}@postgres:5432/${POSTGRES_DB:-novacorp}
      DATABASE_READ_URL: postgresql://${POSTGRES_USER:-erp_user}:${POSTGRES_PASSWORD:-localdevpass}@postgres:5432/${POSTGRES_DB:-novacorp}
      REDIS_URL: redis://redis:6379/0
      MONGO_URL: mongodb://${MONGO_USER:-audit_user}:${MONGO_PASSWORD:-localdevpass}@mongo:27017/audit?authSource=admin
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped
    networks: [backend_net]

volumes:
  pgdata:
  redisdata:
  mongodata:

networks:
  backend_net:
    driver: bridge
```

---

## 2. Production Database Connection Rules (Across Languages)

Never open a brand-new DB connection per HTTP request. Every production backend must configure:
1. **Connection Pooling**: Reuse a bounded pool of connections (`max: 10–20` per replica) so 500 concurrent requests or 10 horizontally scaled replicas don't exhaust Postgres `max_connections`.
2. **TLS / SSL Enforcement**: Azure Database for PostgreSQL **requires TLS** (`sslmode=require`). Always make SSL configurable via env var so local Compose works without certs and Azure enforces TLS.
3. **Startup Retry with Backoff**: Containers start faster than databases. Retry connection 5–10 times with backoff instead of crash-looping immediately.
4. **Timeouts**: Always set `connectionTimeout` (e.g., 3–5s) and `statement_timeout` (e.g., 10s) so a slow query doesn't hang every worker thread.

### Node.js / TypeScript (PostgreSQL Primary + Read Replica + Redis)

```ts
import { Pool } from 'pg'
import { createClient } from 'redis'

const ssl = process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false

// Write pool (Primary DB)
export const writeDb = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl,
})

// Read pool (falls back to primary if no separate read replica is set)
export const readDb = new Pool({
  connectionString: process.env.DATABASE_READ_URL || process.env.DATABASE_URL,
  max: 15,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl,
})

// Redis cache (non-fatal: app keeps working if Redis is unreachable)
export const redis = createClient({
  url: process.env.REDIS_URL,
  socket: { connectTimeout: 3_000, reconnectStrategy: (retries) => Math.min(retries * 200, 3_000) },
})
redis.on('error', (err) => console.warn('[redis] degraded mode:', err.message))

// Graceful cache helper: if Redis fails, fetch directly from DB
export async function getCachedOrQuery<T>(key: string, ttlSec: number, loader: () => Promise<T>): Promise<T> {
  try {
    if (redis.isReady) {
      const hit = await redis.get(key)
      if (hit) return JSON.parse(hit) as T
    }
  } catch { /* degrade gracefully */ }

  const data = await loader()

  try {
    if (redis.isReady) await redis.setEx(key, ttlSec, JSON.stringify(data))
  } catch { /* ignore cache write failure */ }

  return data
}
```

### Python / FastAPI (SQLAlchemy Pool + Redis + Startup Retry)

```python
import os, time
from sqlalchemy import create_engine, text

engine = create_engine(
    os.environ["DATABASE_URL"],
    pool_size=10,
    max_overflow=5,
    pool_pre_ping=True,        # drops stale/broken connections automatically
    pool_recycle=1800,
    connect_args={"connect_timeout": 5},
)

def wait_for_db(retries: int = 8) -> None:
    for attempt in range(1, retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except Exception as exc:
            if attempt == retries:
                raise
            time.sleep(min(2 ** attempt, 10))
```

### Go (`pgxpool` with Context Timeout)

```go
cfg, err := pgxpool.ParseConfig(os.Getenv("DATABASE_URL"))
cfg.MaxConns = 15
cfg.MinConns = 2
cfg.MaxConnLifetime = 30 * time.Minute
cfg.HealthCheckPeriod = 1 * time.Minute

ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()
pool, err := pgxpool.NewWithConfig(ctx, cfg)
```

---

## 3. Fail-Safe & High Availability Patterns

A fail-safe cloud system assumes **containers will crash, networks will blip, and deployments will happen under live traffic**. Design for recovery automatically:

### 1. Liveness vs. Readiness Probes

Always expose two distinct health endpoints:

| Endpoint | What It Checks | What the Cloud Platform Does When It Fails |
|---|---|---|
| **`GET /health/live`** (Liveness) | Process is alive and event loop isn't deadlocked (do **not** query DB here!) | Restarts the container automatically |
| **`GET /health/ready`** (Readiness) | App can reach Primary DB (`SELECT 1`) and is ready for traffic | Removes this replica from the load balancer until healthy — **without** killing it |

```ts
// Express example
app.get('/health/live', (_req, res) => {
  res.status(200).json({ status: 'alive' })
})

app.get('/health/ready', async (_req, res) => {
  try {
    await writeDb.query('SELECT 1')
    res.status(200).json({ status: 'ready', db: 'ok', cache: redis.isReady ? 'ok' : 'degraded' })
  } catch {
    res.status(503).json({ status: 'not_ready', db: 'down' })
  }
})
```

### 2. Graceful Shutdown (`SIGTERM`)
When Azure scales down or deploys a new revision, it sends `SIGTERM` and waits ~30 seconds before force-killing (`SIGKILL`). Handle `SIGTERM` so in-flight HTTP requests finish cleanly and DB connections close without errors:

```ts
const server = app.listen(8000)

async function shutdown(signal: string) {
  console.log(`Received ${signal}, draining connections...`)
  server.close(async () => {
    await writeDb.end()
    await readDb.end()
    if (redis.isOpen) await redis.quit()
    process.exit(0)
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
```

### 3. Graceful Degradation (Non-Critical Dependencies)
- **Redis down?** Fall back to PostgreSQL (slower, still 200 OK).
- **Email/Notification service slow?** Push to an Azure Storage Queue / Service Bus and return `202 Accepted` instead of blocking the user's checkout/ERP order.

### 4. Zero-Downtime Deployments & Instant Rollback (Azure Container Apps)
Azure Container Apps keeps immutable **revisions**. You can shift traffic gradually (canary / blue-green) or roll back in 5 seconds if a new release misbehaves:

```bash
# List revisions
az containerapp revision list -n api-novacorp -g "$RG" --output table

# Split traffic 90% old / 10% new (canary release)
az containerapp ingress traffic set \
  -n api-novacorp -g "$RG" \
  --revision-weight api-novacorp--v1=90 api-novacorp--v2=10

# Instant rollback to v1 if errors spike
az containerapp ingress traffic set \
  -n api-novacorp -g "$RG" \
  --revision-weight api-novacorp--v1=100
```

### 5. Database Resilience & Failover
- **Automated Backups + PITR (Point-in-Time Recovery)**: Enabled by default on Azure PostgreSQL Flexible Server (7–35 days retention).
- **High Availability (Zone-Redundant Standby)**: Automatically maintains a synchronous standby in another Availability Zone — automatic failover in ~60–120s with zero data loss (RPO = 0). *(Note: for a \$100 student budget, keep HA off during the competition sprint to save credits, and document Zone-Redundant HA in your architecture diagram as the production tier!)*

---

## 4. Vertical Scaling vs. Horizontal Scaling

```mermaid
flowchart LR
  subgraph V["Vertical Scaling (Scale Up)"]
    direction TB
    S1["1 vCPU / 2 GB RAM"] -->|"Upgrade SKU"| S2["4 vCPU / 16 GB RAM"]
  end

  subgraph H["Horizontal Scaling (Scale Out)"]
    direction TB
    LB["Load Balancer / Ingress"]
    LB --> R1["Replica 1 (0.5 vCPU)"]
    LB --> R2["Replica 2 (0.5 vCPU)"]
    LB --> R3["Replica 3 (0.5 vCPU)"]
  end
```

### Side-by-Side Comparison

| Dimension | Vertical Scaling (Scale Up) | Horizontal Scaling (Scale Out) |
|---|---|---|
| **How it works** | Bigger machine: more vCPU, RAM, IOPS on one instance | More instances (replicas) behind a load balancer |
| **Best for** | **Databases (Primary)**, memory-heavy analytics, monolithic/stateful workloads | **Stateless APIs**, web frontends, background queue workers |
| **Downtime** | Often requires brief restart when changing SKU | **Zero downtime** — replicas spin up/down seamlessly |
| **Upper limit** | Hard ceiling (largest VM/DB SKU available) | Nearly unlimited (bounded by DB & network) |
| **Fault tolerance** | Single point of failure unless paired with HA standby | High — if 1 replica crashes, others keep serving |
| **Cost pattern** | Step-function jumps (pay for peak size 24/7) | Elastic — scale down to 1 (or 0) when traffic drops |

### The Golden Rule for Horizontal Scaling: Keep Compute Stateless
Horizontal scaling **breaks** if your API stores anything on local disk or in-memory variables:
- **User sessions / rate limits** → Move to **Redis** (or stateless JWTs).
- **Uploaded files (invoices, avatars)** → Move to **Azure Blob Storage**.
- **Scheduled cron jobs** → Don't run `node-cron` inside every replica (it will fire N times!). Use **Azure Container Apps Jobs** or a single worker/queue.

### Concrete Azure CLI Scaling Commands

#### Horizontal Autoscaling on Azure Container Apps (HTTP + CPU)

```bash
# Scale between 1 and 5 replicas automatically when concurrent HTTP requests > 30 per replica
az containerapp update \
  --name api-novacorp \
  --resource-group "$RG" \
  --min-replicas 1 \
  --max-replicas 5 \
  --scale-rule-name http-concurrency \
  --scale-rule-type http \
  --scale-rule-http-concurrency 30
```

> **Competition tip:** Set `--min-replicas 1` during judging so your first API call has **zero cold start**, and `--min-replicas 0` overnight to save student credits.

#### Vertical Scaling on Azure Container Apps (More CPU/RAM per Replica)

```bash
az containerapp update \
  --name api-novacorp \
  --resource-group "$RG" \
  --cpu 1.0 \
  --memory 2.0Gi
```

#### Scaling Azure PostgreSQL (Vertical + Read Replicas)

```bash
# Vertical scale-up (e.g., from Burstable B1ms to General Purpose D2ds_v4)
az postgres flexible-server update \
  --resource-group "$RG" \
  --name pg-novacorp-01 \
  --tier GeneralPurpose \
  --sku-name Standard_D2ds_v4

# Horizontal read scaling: add a Read Replica for reporting/analytics queries
az postgres flexible-server replica create \
  --resource-group "$RG" \
  --replica-name pg-novacorp-read-01 \
  --source-server pg-novacorp-01
```

---

## 5. Architecture & Judge Q&A Cheat Sheet

Quick, crisp talking points if asked about scaling, resilience, or databases:

- **"How does your system handle a sudden 10x traffic spike?"**
  Frontend is served globally via **Azure Static Web Apps** (CDN). Backend API runs on **Azure Container Apps** with stateless replicas that **scale horizontally** based on HTTP concurrency/CPU, backed by **Redis** caching to absorb read spikes and **connection pooling** to protect PostgreSQL.
- **"What happens if a container crashes or a bad release is pushed?"**
  Liveness/Readiness probes automatically stop routing traffic to unhealthy replicas and restart crashed ones. Container Apps revisions allow **zero-downtime rolling updates** and **instant traffic rollback**.
- **"How do you scale the database when writes/reads grow?"**
  Start with **vertical scaling** (higher vCPU/RAM/IOPS SKU) + **PgBouncer connection pooling** + **Redis read-through caching**, then add **PostgreSQL Read Replicas** for heavy ERP reporting queries and **Zone-Redundant HA** for automatic failover.
- **"How are secrets and databases protected?"**
  Zero secrets in Git or Docker images — secrets are stored in **Azure Key Vault** and accessed via **Managed Identity**. Databases and storage disable public access and enforce **TLS 1.2+**.

---

## See also

- [Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control](/topics/devops/06-azure-erp-architecture-blueprint) — VNet/Private Endpoints, Entra ID, async queues, AI bonus, SKU costs, and demo checklist
- [Python Production APIs: FastAPI, Async SQLAlchemy, Alembic & Azure Deploy](/topics/backend-apis/02-fastapi-production-api)
- [Go Production APIs: Chi, pgxpool, Goose Migrations & Azure Deploy](/topics/backend-apis/01-go-production-api)
- [Rust Production APIs: Axum, SQLx Migrations, cargo-chef Docker & Azure Deploy](/topics/backend-apis/03-axum-production-api)
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles) — Podman Compose networking, multi-language Dockerfiles, and Apple Silicon `amd64` builds
- [Azure CLI, Container Deployment & Cloud Architecture Playbook](/topics/devops/04-azure-cli-cloud-deploy) — step-by-step Azure CLI deployment, ACR cloud builds, Key Vault, and GitHub Actions
- [Docker, Docker Hub, GitHub Packages, and CI/CD Pipelines](/topics/devops/01-docker-cicd-github) — multi-stage builds and CI/CD fundamentals

## Official reference

- [Azure Container Apps scaling rules (KEDA)](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Azure Container Apps health probes](https://learn.microsoft.com/en-us/azure/container-apps/health-probes)
- [Azure PostgreSQL Flexible Server HA & Read Replicas](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-high-availability)
