---
title: "CI/CD Pipelines, Commit vs. Tag Releases & GitHub Secrets Management"
date: 2026-11-29
description: "Complete guide to production CI/CD pipelining with GitHub Actions — covering build processes, commit-based staging deploys vs. SemVer tag-based production releases, GitHub Environments, OIDC/Azure secrets management, and automated secret scanning."
tags: [ci-cd, github-actions, devops, azure, secrets, releases, docker]
lang: multi
topic: devops
---

# CI/CD Pipelines, Commit vs. Tag Releases & GitHub Secrets Management

A clean CI/CD pipeline separates **Continuous Integration** (verify every commit/PR automatically), **Commit-Based Delivery** (fast staging deploys on merge to `main`), and **Tag-Based Releases** (controlled, auditable, versioned production releases on `v*` Git tags) — all without ever committing a single secret to Git.

---

## 1. End-to-End CI/CD Pipeline Flow

```mermaid
flowchart LR
  PR["Pull Request"] --> CI["CI Job<br/>Lint + Tests + Secret Scan"]
  CI -->|"Merge to main"| Main["Commit on main<br/>(sha-abc1234)"]
  Main --> BuildS["Build & Push Image<br/>erp-api:sha-abc1234"]
  BuildS --> Stage["Deploy Staging<br/>(Auto / Commit-Based)"]

  Tag["Git Tag v1.2.0<br/>(git push origin v1.2.0)"] --> BuildP["Build & Push Image<br/>erp-api:v1.2.0"]
  BuildP --> Gate{"Production<br/>Environment Gate"}
  Gate -->|"Approved"| Prod["Deploy Production<br/>(Azure Container Apps)"]
  Prod --> Rel["Create GitHub Release<br/>+ Changelog"]
```

---

## 2. Commit-Based vs. Tag-Based Releases

| Strategy | Git Trigger | Image Tag | Best For | Rollback |
|---|---|---|---|---|
| **Commit-Based** | `push` to `main` | `:sha-a1b2c3d` | **Staging / Dev** or rapid sprint deploys where every merge to `main` goes live automatically | Redeploy previous commit SHA image |
| **Tag-Based (SemVer)** | `push` tag `v1.2.0` | `:v1.2.0` (+ `:latest`) | **Production** releases with clean changelogs, manual approval gates, and audit trails | Redeploy previous tag `:v1.1.0` |

### Cutting a Tag-Based Release from Your Terminal

```bash
# Make sure main is clean and up to date
git checkout main && git pull

# Create an annotated SemVer tag and push it (triggers the release workflow!)
git tag -a v1.0.0 -m "Release v1.0.0: initial ERP thin slice"
git push origin v1.0.0

# Watch the live GitHub Actions workflow run from your terminal
gh run watch
```

---

## 3. Complete Production Workflow (CI + Commit Staging + Tag Production)

Drop this into `.github/workflows/ci-cd.yml`. It handles:
1. **PR & Push CI** (tests + secret leak check).
2. **Commit-based Staging deploy** on every push to `main`.
3. **Tag-based Production release** on every `v*.*.*` tag (with Environment protection + GitHub Release notes).

```yaml
name: CI/CD & Release Pipeline

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
    tags: ['v*.*.*']
  workflow_dispatch:

# Cancel superseded runs on the same branch/PR to save CI minutes
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: write      # required to create GitHub Releases on tags
  id-token: write      # required for passwordless Azure OIDC login

jobs:
  # ── 1. CI: Build, Test & Secret Scan (runs on PRs, main, and tags) ────
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Scan for accidental secrets
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}

      # Example: Go build & test (swap for Python pytest / Rust cargo test / Node npm test)
      - name: Setup Go
        uses: actions/setup-go@v5
        with:
          go-version: '1.24'
          cache: true

      - name: Build & Run Tests
        working-directory: ./backend
        run: |
          go vet ./...
          go test -race -count=1 ./...

  # ── 2. Commit-Based Deploy → Staging (every push to main) ─────────────
  deploy-staging:
    needs: ci
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: staging   # uses 'staging' Environment Secrets & Variables

    steps:
      - uses: actions/checkout@v4

      - name: Azure Login
        uses: azure/login@v2
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Build & Push Commit Image via ACR
        run: |
          SHORT_SHA="${GITHUB_SHA::7}"
          az acr build \
            --registry ${{ vars.ACR_NAME }} \
            --image erp-api:sha-${SHORT_SHA} \
            ./backend

      - name: Deploy Commit Revision to Staging
        run: |
          SHORT_SHA="${GITHUB_SHA::7}"
          az containerapp update \
            --name ${{ vars.CONTAINER_APP }} \
            --resource-group ${{ vars.AZURE_RG }} \
            --image ${{ vars.ACR_NAME }}.azurecr.io/erp-api:sha-${SHORT_SHA}

  # ── 3. Tag-Based Release → Production (every SemVer tag v*.*.*) ───────
  deploy-production:
    needs: ci
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    environment: production  # can require manual reviewer approval in GitHub Settings!

    steps:
      - uses: actions/checkout@v4

      - name: Azure Login
        uses: azure/login@v2
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Build & Push Versioned Release Image
        run: |
          VERSION="${GITHUB_REF_NAME}"
          az acr build \
            --registry ${{ vars.ACR_NAME }} \
            --image erp-api:${VERSION} \
            --image erp-api:latest \
            ./backend

      - name: Deploy Versioned Image to Production
        run: |
          VERSION="${GITHUB_REF_NAME}"
          az containerapp update \
            --name ${{ vars.CONTAINER_APP }} \
            --resource-group ${{ vars.AZURE_RG }} \
            --image ${{ vars.ACR_NAME }}.azurecr.io/erp-api:${VERSION}

      - name: Smoke Test Production Health Endpoint
        run: |
          FQDN=$(az containerapp show -n ${{ vars.CONTAINER_APP }} -g ${{ vars.AZURE_RG }} --query properties.configuration.ingress.fqdn -o tsv)
          curl -fsS --retry 5 --retry-delay 5 "https://${FQDN}/health/ready"

      - name: Create GitHub Release
        uses: softprops/action-gh-release@v2
        with:
          generate_release_notes: true
```

---

## 4. Build Process Optimization in CI

| Build Technique | When to Use | Why It Helps |
|---|---|---|
| **`az acr build`** | Deploying to Azure Container Apps / App Service | Builds `linux/amd64` directly inside Azure's cloud — fast, zero local Docker daemon required |
| **`docker/build-push-action` + `cache-from: type=gha`** | Pushing to GHCR or Docker Hub | Caches Docker layers in GitHub Actions cache so dependency installs don't re-run on every commit |
| **Language Dependency Caching** (`setup-go`, `setup-python`, `Swatinem/rust-cache`, `setup-node`) | All CI test jobs | Cuts test job time from minutes to ~15 seconds |
| **Smoke Test Step** (`curl -fsS .../health/ready`) | Immediately after deploy | Fails the pipeline loudly if the deployed container didn't pass readiness checks |

---

## 5. GitHub Secrets & Environment Management

Never put passwords, connection strings, or API keys in `.github/workflows/*.yml`, `Dockerfile`, or `.env` files committed to Git.

### Secrets vs. Variables vs. Environments

| Type | Syntax in Workflow | Use For |
|---|---|---|
| **Repository Secret** | `${{ secrets.API_KEY }}` | Sensitive values shared across the repo (masked in logs as `***`) |
| **Environment Secret** | `${{ secrets.AZURE_CREDENTIALS }}` | Sensitive values scoped to `staging` vs. `production` (same name, different creds!) |
| **Repository / Env Variable** | `${{ vars.AZURE_RG }}` | Non-secret config (`ACR_NAME`, `AZURE_RG`, `CONTAINER_APP`) — visible in logs for easy debugging |
| **Azure Key Vault** | `secretref:db-url` (runtime) | **Runtime app secrets** (`DATABASE_URL`, `JWT_SECRET`, AI keys) — GitHub Actions doesn't even need to know them! |

> **Clean Separation Rule:** GitHub Secrets store **deployment credentials** (`AZURE_CREDENTIALS`). **Azure Key Vault** stores **runtime application secrets** (`DATABASE_URL`, `JWT_SECRET`).

### Setting GitHub Secrets Fast via GitHub CLI (`gh`)

```bash
# Set a repository secret directly from stdin (never saved in shell history)
az ad sp create-for-rbac \
  --name "gh-actions-novacorp" \
  --role contributor \
  --scopes "/subscriptions/$(az account show --query id -o tsv)/resourceGroups/$RG" \
  --json-auth | gh secret set AZURE_CREDENTIALS

# Set environment-specific secrets & non-secret variables
gh variable set AZURE_RG --env staging --body "rg-novacorp-staging"
gh variable set ACR_NAME --env staging --body "acrnvc12345"
gh variable set CONTAINER_APP --env staging --body "api-novacorp-staging"

gh variable set AZURE_RG --env production --body "rg-novacorp-prod"
gh variable set ACR_NAME --env production --body "acrnvc12345"
gh variable set CONTAINER_APP --env production --body "api-novacorp"

# Verify configured secrets & variables (values are never printed for secrets)
gh secret list
gh variable list
```

### Passwordless Upgrade: Azure OIDC Federated Credentials (Zero Stored Passwords)

Instead of a long-lived `AZURE_CREDENTIALS` JSON secret that can expire or leak, production teams use **OpenID Connect (OIDC)** so GitHub mints a short-lived token per workflow run:

```yaml
- name: Azure Login (OIDC — No Client Secret Needed!)
  uses: azure/login@v2
  with:
    client-id: ${{ secrets.AZURE_CLIENT_ID }}
    tenant-id: ${{ secrets.AZURE_TENANT_ID }}
    subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}
```

### Instant Rollback Procedure (If a Release Breaks)

```bash
# Option 1: Shift Container Apps traffic back to the previous healthy revision (5 seconds)
az containerapp revision list -n api-novacorp -g "$RG" --output table
az containerapp ingress traffic set -n api-novacorp -g "$RG" --revision-weight <old-revision>=100

# Option 2: Redeploy the previous known-good SemVer tag
az containerapp update -n api-novacorp -g "$RG" --image "$ACR.azurecr.io/erp-api:v0.9.0"
```

---

## See also

- [Azure CLI, Container Deployment & Cloud Architecture Playbook](/topics/devops/04-azure-cli-cloud-deploy)
- [Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control](/topics/devops/06-azure-erp-architecture-blueprint)
- [Docker, Docker Hub, GitHub Packages, and CI/CD Pipelines](/topics/devops/01-docker-cicd-github)
- [Git + GitHub CLI: A Unified Terminal Workflow](/topics/devops/02-git-gh-productivity)

## Official reference

- [GitHub Actions: Using secrets & environments](https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions)
- [Configuring OpenID Connect in Azure](https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/configuring-openid-connect-in-azure)
- [Azure Container Apps GitHub Actions deployment](https://learn.microsoft.com/en-us/azure/container-apps/github-actions)
