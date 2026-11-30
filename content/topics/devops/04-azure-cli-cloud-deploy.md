---
title: "Azure CLI, Container Deployment & Cloud Architecture Playbook"
date: 2026-11-29
description: "Practical Azure CLI commands and a low-cost, secure reference architecture for deploying a containerized full-stack app (frontend, backend API, private database, Key Vault, observability, and GitHub Actions CI/CD) on Azure for Students."
tags: [azure, devops, containers, ci-cd, architecture, cloud]
lang: multi
topic: devops
---

# Azure CLI, Container Deployment & Cloud Architecture Playbook

A practical, copy-pasteable reference for going from a local `Dockerfile` to a secure, observable, CI/CD-backed deployment on **Microsoft Azure** — optimized for fast implementation sprints and staying well within the **\$100 Azure for Students** credit.

## 1. Reference Architecture (Low-Cost & Secure)

```mermaid
flowchart LR
  User["Browser / Client"] -->|"HTTPS"| SWA["Azure Static Web Apps<br/>(Frontend - Free)"]
  User -->|"HTTPS /api"| ACA["Azure Container Apps<br/>(Backend API - Consumption)"]
  GH["GitHub Actions<br/>(CI/CD)"] -->|"Build & Push"| ACR["Azure Container Registry<br/>(Basic)"]
  GH -->|"Deploy"| SWA
  GH -->|"Update Revision"| ACA
  ACR -->|"Pull via Managed Identity"| ACA
  ACA -->|"Managed Identity"| KV["Azure Key Vault<br/>(Secrets Control)"]
  ACA -->|"Private / Firewall-Restricted"| DB["Azure PostgreSQL Flexible<br/>(Burstable B1ms - Private)"]
  ACA -->|"Logs & Metrics"| LAW["Log Analytics +<br/>App Insights"]
```

### Why This Stack Works Under Time Pressure
- **Azure Static Web Apps (Free tier)**: \$0, automatic HTTPS, built-in GitHub Actions deployment for React/Vite/Next.js frontends.
- **Azure Container Apps (Consumption plan)**: Scales to zero when idle (near-\$0 cost), automatic HTTPS ingress URL, built-in Log Analytics, native Managed Identity, and zero VM/Kubernetes management.
- **Azure Container Registry (Basic)**: ~\$0.17/day, plus **`az acr build`** lets you build `linux/amd64` Docker images directly in Azure's cloud (saves venue Wi-Fi upload bandwidth and avoids Apple Silicon arch mismatches).
- **Two Clean Security/Governance Controls**:
  1. **Azure Key Vault + Managed Identity**: Secrets live in Key Vault; the container app fetches them via Managed Identity — zero secrets in GitHub or container images.
  2. **Private / Restricted Database + Observability**: Database has public internet access disabled (or locked down to Azure/VNet only), and Log Analytics + Application Insights capture live API telemetry.

## 2. Azure CLI Setup & Sanity Checks

```bash
# Install or update on macOS
brew update && brew install azure-cli

# Sign in and verify active subscription
az login
az account show --output table

# If you have multiple subscriptions, pick the Student/target one
az account list --output table
az account set --subscription "<SUBSCRIPTION_ID>"

# Set convenient defaults so you don't repeat -g and -l on every command
export RG="rg-novacorp-prod"
export LOC="southeastasia"   # or eastus / centralindia (check quota!)
export ACR="acrnvc$(date +%s | tail -c 5)"

az group create --name "$RG" --location "$LOC"
```

> **Tip:** If a region throws `QuotaExceeded` or `LocationIsOfferRestricted` on Azure for Students, switch `LOC` to another supported region (common reliable ones: `eastus`, `eastus2`, `westeurope`, `southeastasia`, `centralindia`, `swedencentral`).

## 3. Cloud Build with ACR (`az acr build`) — No Local Push Bottleneck

Instead of building locally and pushing a 300MB image over slow Wi-Fi, send only your source folder (respecting `.dockerignore`) and let Azure build the `linux/amd64` image in the cloud:

```bash
# 1. Create the registry (Basic SKU is cheapest)
az acr create \
  --resource-group "$RG" \
  --name "$ACR" \
  --sku Basic

# 2. Build directly in Azure from your local Dockerfile (always linux/amd64)
az acr build \
  --registry "$ACR" \
  --image erp-api:v1 \
  ./backend

# 3. Verify image exists in ACR
az acr repository list --name "$ACR" --output table
az acr repository show-tags --name "$ACR" --repository erp-api --output table
```

## 4. Deploy Backend API to Azure Container Apps

```bash
# Install/update the containerapp extension (one-time)
az extension add --name containerapp --upgrade

# Register required resource providers (one-time per subscription)
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights

# Create Container Apps Environment (automatically wires up Log Analytics!)
az containerapp env create \
  --name env-novacorp \
  --resource-group "$RG" \
  --location "$LOC"

# Deploy the container app with external HTTPS ingress
az containerapp create \
  --name api-novacorp \
  --resource-group "$RG" \
  --environment env-novacorp \
  --image "$ACR.azurecr.io/erp-api:v1" \
  --registry-server "$ACR.azurecr.io" \
  --registry-identity system \
  --system-assigned \
  --target-port 8000 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 3 \
  --cpu 0.25 \
  --memory 0.5Gi
```

> **Note:** If `--registry-identity system` needs the ACR pull role created first, enable system identity on the app or grant `AcrPull`:
> ```bash
> PRINCIPAL_ID=$(az containerapp identity show -n api-novacorp -g "$RG" --query principalId -o tsv)
> ACR_ID=$(az acr show -n "$ACR" -g "$RG" --query id -o tsv)
> az role assignment create --assignee "$PRINCIPAL_ID" --role AcrPull --scope "$ACR_ID"
> ```

Get the live HTTPS URL and test it immediately:

```bash
API_URL=$(az containerapp show -n api-novacorp -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)
echo "https://$API_URL"

# Live API health check (great for judge demo!)
curl -i "https://$API_URL/health"
```

## 5. Control #1: Azure Key Vault + Managed Identity (Zero Hardcoded Secrets)

```bash
export KV="kv-nvc-$(date +%s | tail -c 5)"

# Create Key Vault with RBAC authorization
az keyvault create \
  --name "$KV" \
  --resource-group "$RG" \
  --location "$LOC" \
  --enable-rbac-authorization true

# Grant YOUR user permission to add secrets
MY_ID=$(az ad signed-in-user show --query id -o tsv)
KV_ID=$(az keyvault show --name "$KV" -g "$RG" --query id -o tsv)
az role assignment create --assignee "$MY_ID" --role "Key Vault Secrets Officer" --scope "$KV_ID"

# Store database URL / JWT secret in Key Vault (never in Git!)
az keyvault secret set --vault-name "$KV" --name "database-url" --value "postgresql://..."
az keyvault secret set --vault-name "$KV" --name "jwt-secret" --value "$(openssl rand -hex 32)"

# Grant the Container App's Managed Identity read-only access to secrets
APP_PRINCIPAL_ID=$(az containerapp identity show -n api-novacorp -g "$RG" --query principalId -o tsv)
az role assignment create --assignee "$APP_PRINCIPAL_ID" --role "Key Vault Secrets User" --scope "$KV_ID"

# Reference the Key Vault secret inside Container Apps
az containerapp secret set \
  --name api-novacorp \
  --resource-group "$RG" \
  --secrets "db-url=keyvaultref:https://$KV.vault.azure.net/secrets/database-url,identityref:system"

az containerapp update \
  --name api-novacorp \
  --resource-group "$RG" \
  --set-env-vars "DATABASE_URL=secretref:db-url"
```

## 6. Control #2: Private Database & Locked-Down Storage

Never open a database firewall to `0.0.0.0 - 255.255.255.255` or leave a Storage Account with anonymous public blob access enabled.

```bash
# Example: Storage Account with public blob access strictly disabled
az storage account create \
  --name "stnvc$(date +%s | tail -c 5)" \
  --resource-group "$RG" \
  --location "$LOC" \
  --sku Standard_LRS \
  --allow-blob-public-access false \
  --min-tls-version TLS1_2

# Example: PostgreSQL Flexible Server (Burstable B1ms - cheapest tier)
# Use --vnet / --subnet for private VNet access, and NEVER add 0.0.0.0-255.255.255.255
az postgres flexible-server create \
  --resource-group "$RG" \
  --name "pg-novacorp-01" \
  --location "$LOC" \
  --tier Burstable \
  --sku-name Standard_B1ms \
  --storage-size 32 \
  --version 16 \
  --public-access None
```

## 7. GitHub Actions CI/CD Pipeline to Azure Container Apps

Create a Service Principal (or OIDC federated credential) for GitHub Actions and save the JSON output as a GitHub Actions secret named `AZURE_CREDENTIALS`:

```bash
SUB_ID=$(az account show --query id -o tsv)
az ad sp create-for-rbac \
  --name "gh-actions-novacorp" \
  --role contributor \
  --scopes "/subscriptions/$SUB_ID/resourceGroups/$RG" \
  --json-auth
```

Then add `.github/workflows/deploy-azure.yml`:

```yaml
name: Build & Deploy to Azure Container Apps

on:
  push:
    branches: [main]
  workflow_dispatch:

env:
  AZURE_RG: rg-novacorp-prod
  ACR_NAME: myteamacr
  CONTAINER_APP: api-novacorp

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Azure Login
        uses: azure/login@v2
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Build & Push Image via ACR
        run: |
          az acr build \
            --registry ${{ env.ACR_NAME }} \
            --image erp-api:${{ github.sha }} \
            --image erp-api:latest \
            ./backend

      - name: Deploy New Revision to Container Apps
        run: |
          az containerapp update \
            --name ${{ env.CONTAINER_APP }} \
            --resource-group ${{ env.AZURE_RG }} \
            --image ${{ env.ACR_NAME }}.azurecr.io/erp-api:${{ github.sha }}
```

## 8. Live Demo, Debugging & Cost-Protection Commands

```bash
# Stream live backend logs during testing or judge demo
az containerapp logs show -n api-novacorp -g "$RG" --follow

# List all deployed resources in your Resource Group
az resource list -g "$RG" --output table

# Check recent Container App revisions & traffic split
az containerapp revision list -n api-novacorp -g "$RG" --output table

# Verify no .env or secrets are tracked in Git before pushing
git status
git ls-files | grep -iE '\.env|secret|key|pem' || echo "Clean!"

# Clean up test resource groups immediately to protect your $100 credit
az group delete --name rg-test-check --yes --no-wait
```

---

## See also

- [Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control](/topics/devops/06-azure-erp-architecture-blueprint) — VNet/Private Endpoints, Entra ID, async queues, +5 AI integration, SKU costs, and 8-minute demo playbook
- [CI/CD Pipelines, Commit vs. Tag Releases & GitHub Secrets Management](/topics/devops/07-cicd-release-workflows-and-secrets) — commit-based staging, SemVer tag production releases, OIDC, and GitHub Secrets
- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling) — connecting to single/multiple DBs, health probes, failover, and scaling on Azure
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles) — local Podman setup, Apple Silicon `--platform linux/amd64`, and Dockerfile templates
- [Docker, Docker Hub, GitHub Packages, and CI/CD Pipelines](/topics/devops/01-docker-cicd-github) — multi-stage builds, layer caching, and GHCR
- [Git + GitHub CLI: A Unified Terminal Workflow](/topics/devops/02-git-gh-productivity) — watching GitHub Actions runs and managing PRs from the terminal

## Official reference

- [Azure CLI documentation](https://learn.microsoft.com/en-us/cli/azure/)
- [Azure Container Apps documentation](https://learn.microsoft.com/en-us/azure/container-apps/)
- [Azure Container Registry Tasks (`az acr build`)](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-tasks-overview)
- [Azure Static Web Apps documentation](https://learn.microsoft.com/en-us/azure/static-web-apps/)
