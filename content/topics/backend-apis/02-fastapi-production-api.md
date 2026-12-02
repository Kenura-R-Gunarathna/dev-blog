---
title: "Python Production APIs: FastAPI (vs Litestar/Granian), Async SQLAlchemy, Alembic & Azure Deploy"
date: 2026-11-29
description: "Complete guide to building resource-optimized Python APIs with FastAPI (plus Litestar and Granian notes), clean layered architecture, async PostgreSQL pooling, Alembic migrations, Dockerfiles, and Azure Container Apps deployment."
tags: [python, fastapi, alembic, postgresql, api, docker, azure]
lang: python
topic: python
---

# Python Production APIs: FastAPI, Async SQLAlchemy, Alembic & Azure Deploy

Python is the fastest language for shipping an API under tight deadlines, and with the right ASGI server and async database driver it runs comfortably inside a **0.25–0.5 vCPU / 512MB RAM** Azure Container App.

---

## 1. Framework & Runtime Choice (Speed & Memory)

| Stack | RAM (idle) | Throughput | Best For |
|---|---|---|---|
| **FastAPI + Uvicorn (uvloop)** | ~60–90 MB | High | Best ecosystem, instant OpenAPI/Swagger UI (`/docs`), fastest to build |
| **FastAPI + Granian (Rust ASGI)** | ~45–70 MB | Very High | Drop-in replacement for Uvicorn+Gunicorn; lower CPU/RAM under concurrency |
| **Litestar + Granian** | ~40–60 MB | Very High | More resource-optimized than FastAPI (`msgspec` serialization, built-in DI/caching) |
| **Starlette + msgspec** | ~30–45 MB | Highest in Python | Minimal overhead when you don't need Pydantic's full validation layer |

> **Recommendation for sprints:** Use **FastAPI** for speed of development and instant `/docs` Swagger testing, paired with **`asyncpg`** (fastest Postgres driver) and **`Granian`** (or `uvicorn --workers 2`) to keep memory low.

---

## 2. Clean Project Architecture

```text
backend/
├── app/
│   ├── main.py              # FastAPI app, lifespan (DB init/shutdown), routers
│   ├── core/
│   │   ├── config.py        # Typed env settings (pydantic-settings)
│   │   └── database.py      # Async SQLAlchemy engine + session pool
│   ├── models/
│   │   └── item.py          # SQLAlchemy ORM models (tables)
│   ├── schemas/
│   │   └── item.py          # Pydantic request/response DTOs
│   ├── services/
│   │   └── item_service.py  # Business logic (keeps routers thin)
│   └── routers/
│       ├── health.py        # /health/live & /health/ready
│       └── items.py         # REST endpoints
├── alembic/
│   ├── env.py               # Async Alembic migration runner
│   └── versions/            # Auto-generated versioned SQL migrations
├── alembic.ini
├── requirements.txt
└── Dockerfile
```

### Dependencies (`requirements.txt`)

```txt
fastapi==0.115.6
granian==1.7.6
uvicorn[standard]==0.34.0
pydantic-settings==2.7.1
sqlalchemy[asyncio]==2.0.36
asyncpg==0.30.0
alembic==1.14.0
redis==5.2.1
```

---

## 3. Core Implementation

### Typed Configuration (`app/core/config.py`)

```python
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    app_name: str = "NovaCorp ERP API"
    database_url: str  # postgresql+asyncpg://user:pass@host:5432/db
    db_ssl: bool = False
    redis_url: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
```

### Async Database Pool (`app/core/database.py`)

```python
import ssl
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase
from app.core.config import settings

connect_args = {}
if settings.db_ssl:
    # Required for Azure Database for PostgreSQL
    connect_args["ssl"] = ssl.create_default_context()

engine = create_async_engine(
    settings.database_url,
    pool_size=10,          # persistent connections per worker
    max_overflow=5,        # burst connections
    pool_pre_ping=True,    # auto-recover dropped connections
    pool_recycle=1800,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
```

### Model & Schema (`app/models/item.py` & `app/schemas/item.py`)

```python
# app/models/item.py
from sqlalchemy import String, Integer, Numeric
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base

class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unit_price: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
```

```python
# app/schemas/item.py
from pydantic import BaseModel, Field

class ItemCreate(BaseModel):
    sku: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    quantity: int = Field(ge=0)
    unit_price: float = Field(gt=0)

class ItemOut(ItemCreate):
    id: int
    model_config = {"from_attributes": True}
```

### Health Probes & Router (`app/main.py`)

```python
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import engine, get_db
from app.models.item import InventoryItem
from app.schemas.item import ItemCreate, ItemOut

@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await engine.dispose()  # Graceful shutdown of DB pool on SIGTERM

app = FastAPI(title="NovaCorp ERP API", lifespan=lifespan)

@app.get("/health/live")
async def live():
    return {"status": "alive"}

@app.get("/health/ready")
async def ready(db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        raise HTTPException(status_code=503, detail="database unavailable")

@app.get("/api/items", response_model=list[ItemOut])
async def list_items(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(InventoryItem).order_by(InventoryItem.id.desc()))
    return result.scalars().all()

@app.post("/api/items", response_model=ItemOut, status_code=201)
async def create_item(payload: ItemCreate, db: AsyncSession = Depends(get_db)):
    item = InventoryItem(**payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item
```

---

## 4. Database Migrations with Alembic

Never use `Base.metadata.create_all()` in production — it cannot alter columns, add indexes safely, or roll back. Use **Alembic** instead.

### Setup & Daily Workflow

```bash
# 1. Initialize async Alembic template once
alembic init -t async alembic

# 2. In alembic/env.py, import your Base and set:
#    from app.core.database import Base
#    from app.models.item import InventoryItem
#    target_metadata = Base.metadata
#    and read DATABASE_URL from os.environ["DATABASE_URL"]

# 3. Generate a migration automatically from model changes
alembic revision --autogenerate -m "create inventory_items table"

# 4. Apply all pending migrations
alembic upgrade head

# 5. Roll back the last migration if needed
alembic downgrade -1

# 6. Check current DB migration version
alembic current
```

> **Production tip:** Run `alembic upgrade head` in a **pre-deploy CI step** (or container entrypoint before starting Granian/Uvicorn) so schema changes always apply cleanly before traffic hits the new code.

---

## 5. Optimized Multi-Stage `Dockerfile` (Granian + Non-Root)

```dockerfile
FROM docker.io/library/python:3.12-slim AS builder
WORKDIR /app

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM docker.io/library/python:3.12-slim AS runner
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

COPY --from=builder /opt/venv /opt/venv
COPY . .

RUN adduser --disabled-password --gecos "" appuser
USER appuser
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/live')" || exit 1

# Granian uses Rust worker loops for lower RAM and higher throughput than Uvicorn
CMD ["granian", "--interface", "asgi", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "app.main:app"]
```

---

## 6. Deploying to Azure Container Apps

```bash
# 1. Build linux/amd64 image in Azure Container Registry
az acr build --registry "$ACR" --image py-erp-api:v1 ./backend

# 2. Deploy Container App (0.25 vCPU / 0.5Gi RAM is plenty for FastAPI + Granian)
az containerapp create \
  --name api-novacorp-py \
  --resource-group "$RG" \
  --environment env-novacorp \
  --image "$ACR.azurecr.io/py-erp-api:v1" \
  --registry-server "$ACR.azurecr.io" \
  --registry-identity system \
  --target-port 8000 \
  --ingress external \
  --cpu 0.25 --memory 0.5Gi \
  --min-replicas 1 --max-replicas 5 \
  --env-vars "DB_SSL=true" "DATABASE_URL=secretref:db-url"

# 3. Run Alembic migrations against Azure DB (from CI or local with VPN/firewall access)
DATABASE_URL="postgresql+asyncpg://..." DB_SSL=true alembic upgrade head
```

---

## See also

- [Go Production APIs: net/http + Chi, pgxpool, Goose & Azure Deploy](/topics/backend-apis/01-go-production-api) — ~15MB static binary alternative
- [Rust Production APIs: Axum, SQLx, Migrations & Azure Deploy](/topics/backend-apis/03-axum-production-api) — lowest-memory, zero-GC alternative
- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling)
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles)
