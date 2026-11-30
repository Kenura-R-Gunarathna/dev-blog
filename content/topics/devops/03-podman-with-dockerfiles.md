---
title: "Podman on macOS with Standard Dockerfiles & Compose"
date: 2026-11-29
description: "Complete guide to using Podman and Podman Compose on macOS while shipping standard Dockerfiles and docker-compose.yml files — covering networking, volumes, multi-language templates (Node, Python, Go, Java, Nginx), Apple Silicon amd64 builds, and registry pushes."
tags: [podman, docker, devops, containers, macos, tools]
lang: multi
topic: devops
---

# Podman on macOS with Standard Dockerfiles & Compose

You can run **Podman** locally on macOS (daemonless, lightweight, no Docker Desktop license needed) while shipping 100% standard `Dockerfile` and `docker-compose.yml` files to teammates, GitHub Actions, and Azure. Both Podman and Docker implement the **OCI (Open Container Initiative)** standard, so images built with Podman run identically on Docker and Azure Container Apps.

---

## 1. How Podman Works on macOS

Linux containers rely on Linux kernel namespaces and cgroups. On macOS, Podman runs a lightweight Linux VM called a **Podman machine**. Your macOS `podman` CLI sends commands over a Unix socket to that VM.

```mermaid
flowchart LR
  CLI["macOS Terminal<br/>(podman / podman-compose)"] -->|"Unix Socket"| VM["Podman Machine<br/>(Linux VM)"]
  VM --> C1["frontend container<br/>:80"]
  VM --> C2["api container<br/>:8000"]
  VM --> C3["postgres container<br/>:5432"]
  VM --> C4["redis container<br/>:6379"]
```

### One-Time Machine Setup

```bash
# Install Podman & Podman Compose
brew install podman podman-compose

# Initialize VM with enough resources for multi-container stacks
podman machine init --cpus 4 --memory 4096 --disk-size 30

# Start the VM
podman machine start

# Verify VM + CLI + Compose
podman machine list
podman info --format 'OS: {{.Host.OS}}, Arch: {{.Host.Arch}}, Mem: {{.Host.MemTotal}}'
podman-compose --version
```

### Daily Lifecycle & Socket Compatibility

```bash
podman machine start    # run after rebooting your Mac
podman machine stop     # stop VM to reclaim RAM
podman machine ssh      # SSH into the Linux VM for low-level debugging
```

If tools (VS Code Dev Containers, scripts, SDKs) look for a Docker socket:

```bash
# Add to ~/.zshrc
export DOCKER_HOST="unix://$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}')"
alias docker=podman
```

> **Naming rule for teams & competitions:** Always name files `Dockerfile` and `docker-compose.yml` (not `Containerfile`). Podman reads `Dockerfile` automatically, and teammates using Docker get zero friction.

---

## 2. How Podman Compose Networking & Volumes Work

Understanding how containers talk to each other prevents 90% of "connection refused" bugs.

### Container-to-Container DNS
When `podman-compose up` starts a stack, it creates a dedicated **bridge network** for the project. Every service in `docker-compose.yml` gets an automatic DNS name matching its **service key**:

- Inside the `api` container, Postgres is at **`db:5432`** (NOT `localhost:5432`!).
- Inside the `api` container, Redis is at **`redis:6379`** (NOT `localhost:6379`!).
- Inside the `web` (Nginx) container, the backend API is at **`http://api:8000`**.
- From your **Mac browser / `curl`**, you hit the **host-mapped ports** (`localhost:3000`, `localhost:8000`, `localhost:5432`).
- If a container needs to reach a service running directly on your Mac host, use **`host.containers.internal`** (Podman's equivalent of `host.docker.internal`).

### `ports` vs `expose`
- `ports: ["8000:8000"]` publishes the port to your Mac (`hostPort:containerPort`).
- `expose: ["5432"]` keeps the port **internal to the Compose network only** — other containers can connect, but external hosts cannot. (Good practice for DBs!)

### Named Volumes vs Bind Mounts
- **Named volume** (`pgdata:/var/lib/postgresql/data`): Managed by Podman inside the VM. Fast, survives `podman-compose down`, wiped only by `podman-compose down -v`. Use for databases.
- **Bind mount** (`./backend:/app`): Maps a folder on your Mac into the container for live hot-reload during development.

### Full Podman Compose Workflow

```bash
# Build images and start all services in the background
podman-compose up -d --build

# Check running containers, ports, and health status
podman-compose ps

# Follow logs for all services, or just one
podman-compose logs -f
podman-compose logs -f api

# Run a one-off command inside a running container (migrations, shell, psql)
podman-compose exec api sh
podman-compose exec db psql -U erp_user -d novacorp -c '\dt'

# Rebuild and restart ONLY one changed service (fast iteration!)
podman-compose up -d --build --no-deps api

# Stop and remove containers (keeps database volume intact)
podman-compose down

# Stop and WIPE all volumes (fresh database reset)
podman-compose down -v
```

---

## 3. Apple Silicon (`arm64`) vs Cloud (`amd64`) Builds

Apple Silicon Macs build `linux/arm64` images by default, while Azure Container Apps / App Service / Linux CI runners run `linux/amd64`. Pushing an `arm64` image to an `amd64` host causes an immediate `exec format error`.

```bash
# Fast local build (native arm64)
podman build -t erp-api:local ./backend

# Cloud-ready build for Azure / Linux x86_64
podman build --platform linux/amd64 -t erp-api:prod ./backend

# Always verify architecture before pushing
podman inspect erp-api:prod --format '{{.Os}}/{{.Architecture}}'
# Output must be: linux/amd64
```

> **Competition shortcut:** If you use Azure Container Registry, `az acr build --registry <acr> --image erp-api:v1 ./backend` builds `linux/amd64` directly in Azure's cloud — faster over venue Wi-Fi and guaranteed right architecture.

---

## 4. Language-Specific Production `Dockerfile` Templates

Every template below follows four production rules:
1. **Fully qualified base images** (`docker.io/library/...`) — avoids Podman short-name resolution errors.
2. **Multi-stage builds** — keeps final images small and fast to push.
3. **Dependency layer caching** — installs packages before copying app source.
4. **Non-root user + `HEALTHCHECK`** — improves security and enables automatic self-healing.

### A. Node.js / TypeScript (Express, Fastify, NestJS)

```dockerfile
# syntax=docker/dockerfile:1
FROM docker.io/library/node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM docker.io/library/node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Install wget/curl only if needed for healthcheck, or use node itself
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

USER node
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/index.js"]
```

### B. Python (FastAPI / Uvicorn / Gunicorn)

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
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
```

### C. Go (Static Binary, ~15MB Final Image)

```dockerfile
FROM docker.io/library/golang:1.24-alpine AS builder
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /app/server ./cmd/api

FROM docker.io/library/alpine:3.21 AS runner
RUN apk add --no-cache ca-certificates wget \
 && adduser -D -H appuser

WORKDIR /app
COPY --from=builder /app/server /app/server

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/health || exit 1

ENTRYPOINT ["/app/server"]
```

### D. Java (Spring Boot / Maven)

```dockerfile
FROM docker.io/library/maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

COPY pom.xml .
RUN mvn -B dependency:go-offline

COPY src ./src
RUN mvn -B package -DskipTests

FROM docker.io/library/eclipse-temurin:21-jre-alpine AS runner
RUN adduser -D -H appuser
WORKDIR /app

COPY --from=builder /app/target/*.jar app.jar
USER appuser
EXPOSE 8080

HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/actuator/health || exit 1

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
```

### E. Frontend SPA (React / Vite) with Nginx Reverse Proxy

Using Nginx with a `try_files` fallback fixes React Router 404s on page refresh and optionally proxies `/api/*` to your backend container:

```dockerfile
FROM docker.io/library/node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM docker.io/library/nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

Matching `frontend/nginx.conf`:

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  index index.html;

  # SPA routing fallback
  location / {
    try_files $uri $uri/ /index.html;
  }

  # Optional reverse proxy to backend container in Compose
  location /api/ {
    proxy_pass http://api:8000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
}
```

### Mandatory `.dockerignore` (Put Next to Every `Dockerfile`)

```gitignore
.git
.gitignore
.env
.env.*
node_modules
dist
build
target
__pycache__
*.pyc
.venv
.DS_Store
```

---

## 5. Pushing Images from Podman to Cloud Registries

### Azure Container Registry (ACR)

```bash
ACR_NAME="myteamacr"
ACR_TOKEN=$(az acr login --name "$ACR_NAME" --expose-token --output tsv --query accessToken)
echo "$ACR_TOKEN" | podman login "$ACR_NAME.azurecr.io" \
  --username 00000000-0000-0000-0000-000000000000 \
  --password-stdin

podman build --platform linux/amd64 -t "$ACR_NAME.azurecr.io/erp-api:v1" ./backend
podman push "$ACR_NAME.azurecr.io/erp-api:v1"
```

### GitHub Container Registry (GHCR)

```bash
echo "$GITHUB_TOKEN" | podman login ghcr.io -u <github-username> --password-stdin
podman build --platform linux/amd64 -t ghcr.io/<user-or-org>/erp-api:latest ./backend
podman push ghcr.io/<user-or-org>/erp-api:latest
```

---

## 6. Quick Troubleshooting Table

| Error / Symptom | Cause | Fix |
|---|---|---|
| `Cannot connect to Podman` | Podman VM is stopped | `podman machine start` |
| `short-name "..." did not resolve` | Non-interactive pull of unprefixed image | Use `docker.io/library/...` in `Dockerfile` |
| `exec format error` on Azure | Built `arm64` image on Apple Silicon | Rebuild with `--platform linux/amd64` or use `az acr build` |
| `ECONNREFUSED 127.0.0.1:5432` inside API | App used `localhost` instead of Compose service name | Set DB host to `db` (the service key in `docker-compose.yml`) |
| `no space left on device` | Podman VM disk full of old layers | `podman system prune -af --volumes` |
| Port already in use on Mac | Another process or old container bound to port | `podman ps -a` and `podman rm -f <id>`, or change host port `"8001:8000"` |

---

## See also

- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling) — connecting to single/multiple DBs, pooling, health probes, failover, and scaling
- [Azure CLI, Container Deployment & Cloud Architecture Playbook](/topics/devops/04-azure-cli-cloud-deploy) — deploying containers, private DBs, Key Vault, and CI/CD on Azure
- [Docker, Docker Hub, GitHub Packages, and CI/CD Pipelines](/topics/devops/01-docker-cicd-github) — layer caching, GHCR, and GitHub Actions basics

## Official reference

- [Podman macOS documentation](https://podman.io/docs/installation#macos)
- [Podman CLI reference](https://docs.podman.io/en/latest/Commands.html)
- [Compose file specification](https://docs.docker.com/compose/compose-file/)
