---
title: "Backend APIs: Toolchain & Library Setup (Go, Python, Rust)"
date: 2026-12-01
description: "How to install Go, Python (uv + FastAPI), and Rust (rustup + Axum/SQLx) toolchains and libraries on macOS, Linux, and Windows."
tags: [api, go, python, rust, setup]
topic: backend-apis
---

# Backend APIs: Toolchain & Library Setup

This series compares production-ready REST API stacks across **Go**, **Python**, and **Rust** — each covering routing, async PostgreSQL pooling, schema migrations, minimal Dockerfiles, and Azure Container Apps deployment.

---

## 1. Go Stack (`Chi` + `pgxpool` + `Goose`)

::: code-group

```bash [macOS (Homebrew)]
brew install go goose
```

```bash [Ubuntu / Debian]
sudo apt update && sudo apt install golang-go
go install github.com/pressly/goose/v3/cmd/goose@latest
```

```bash [Fedora / RHEL]
sudo dnf install golang
go install github.com/pressly/goose/v3/cmd/goose@latest
```

```bash [Arch Linux]
sudo pacman -S go
go install github.com/pressly/goose/v3/cmd/goose@latest
```

```powershell [Windows (winget)]
winget install GoLang.Go
go install github.com/pressly/goose/v3/cmd/goose@latest
```

:::

Install the Go API libraries into a module:

```bash
go mod init my-go-api
go get github.com/go-chi/chi/v5
go get github.com/jackc/pgx/v5
go get github.com/pressly/goose/v3
```

---

## 2. Python Stack (`uv` + `FastAPI` + `SQLAlchemy` + `Alembic`)

Using **uv** gives you fast Python version management, virtualenvs, and lockfiles in one tool:

::: code-group

```bash [macOS (Homebrew)]
brew install uv
```

```bash [Ubuntu / Debian / Fedora / Arch]
curl -LsSf https://astral.sh/uv/install.sh | sh
```

```powershell [Windows (winget / PowerShell)]
winget install astral-sh.uv
# Or:
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

:::

Bootstrap a FastAPI + async Postgres project with `uv`:

```bash
uv init my-py-api && cd my-py-api
uv python pin 3.13
uv add fastapi "uvicorn[standard]" sqlalchemy asyncpg alembic pydantic-settings
```

---

## 3. Rust Stack (`rustup` + `Axum` + `Tokio` + `SQLx`)

::: code-group

```bash [macOS / Linux]
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```

```powershell [Windows (winget)]
winget install Rustlang.Rustup
```

:::

Install the `sqlx-cli` migration tool and add crates to a new project:

```bash
cargo install sqlx-cli --no-default-features --features postgres,rustls

cargo new my-rust-api && cd my-rust-api
cargo add axum tokio --features tokio/full
cargo add sqlx --features runtime-tokio,tls-rustls,postgres,macros,migrate
cargo add serde --features derive
```

---

## In This Series

| # | Stack | Key Libraries | Guide |
|---|---|---|---|
| **01** | **Go** | Chi, `pgxpool`, Goose migrations, ~15MB static Docker | [Go Production APIs](./01-go-production-api) |
| **02** | **Python** | FastAPI (vs Litestar/Granian), Async SQLAlchemy, Alembic | [Python Production APIs](./02-fastapi-production-api) |
| **03** | **Rust** | Axum, Tokio, SQLx migrations, `cargo-chef` Docker | [Rust Production APIs](./03-axum-production-api) |
