---
title: "Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control"
date: 2026-11-29
description: "Complete cloud architecture reference for designing and defending an enterprise ERP system on Microsoft Azure — covering VNet/Private Endpoints, Entra ID RBAC, REST vs. gRPC vs. FlatBuffers, async queues, observability, low-cost AI integration, SKU budgeting, and a live Azure Portal demo playbook."
tags: [azure, architecture, security, networking, ai, erp, devops]
lang: multi
topic: devops
---

# Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control

When designing an enterprise ERP system on Microsoft Azure (or defending one in a cloud architecture review), you need more than just a running container — you need **network isolation**, **identity-first security**, **async decoupling**, **observability**, **cost discipline**, and a **clear thin-slice implementation strategy**.

---

## 1. End-to-End Enterprise ERP Architecture on Azure

```mermaid
flowchart TB
  User["Users / Admins"] -->|"HTTPS + WAF"| Edge["Azure Front Door /<br/>Static Web Apps (CDN)"]
  User -->|"SSO / OAuth2 / RBAC"| Entra["Microsoft Entra ID"]

  Edge -->|"SPA Assets"| SWA["Azure Static Web Apps<br/>(Frontend)"]
  Edge -->|"REST / JSON (/api)"| ACA["Azure Container Apps<br/>(API Replicas - VNet Subnet)"]

  subgraph VNet["Azure Virtual Network (VNet) + NSGs"]
    ACA -->|"Async Jobs"| SB["Azure Service Bus /<br/>Storage Queue"]
    SB --> Worker["Container Apps Worker<br/>(PDFs / Emails / Sync)"]
    ACA -.->|"gRPC + Protobuf<br/>(Internal Services)"| Internal["Inventory / Billing<br/>Microservices"]

    subgraph DataSubnet["Private Endpoint Subnet (No Public IP)"]
      PG["Azure PostgreSQL Flexible<br/>(Primary + Read Replica)"]
      Cache["Azure Managed Redis<br/>(or Containerized Valkey)"]
      Blob["Azure Blob Storage<br/>(Invoices / Docs)"]
      KV["Azure Key Vault<br/>(Secrets + Certs)"]
    end

    ACA -->|"Managed Identity + TLS"| PG
    ACA -->|"Managed Identity"| KV
    ACA --> Cache
    Worker --> Blob
    Worker --> PG
  end

  ACA -->|"AI Insights / NL Search"| AI["Azure OpenAI /<br/>Azure AI Services"]
  ACA -->|"Logs, Traces, Metrics"| Mon["Log Analytics +<br/>Application Insights"]
  GH["GitHub Actions CI/CD"] -->|"Build & Push"| ACR["Azure Container Registry"]
  ACR -->|"AcrPull (Managed Identity)"| ACA
```

> **Diagram vs. Thin Slice Rule:** Your **1-page architecture diagram** shows the full production target (WAF, VNet + Private Endpoints, HA Standby, Service Bus, AI, Observability). Your **deployed thin slice** implements the live core (Frontend + Backend API + Private DB + CI/CD + 2 real security/observability controls) and marks **only what is genuinely running** in the Azure Portal as built.

---

## 2. Networking & Zero-Trust Security Controls

Judges and cloud architects look for **defense in depth** — never relying on a single password or open firewall:

| Layer | Control | Why It Matters |
|---|---|---|
| **Edge** | **HTTPS Everywhere (TLS 1.2+)** + WAF / CORS restriction | Prevents MITM, blocks SQLi/XSS bots, restricts API calls to your frontend origin |
| **Identity** | **Microsoft Entra ID** (users) + **Managed Identity** (services) | Eliminates hardcoded DB/ACR/Key Vault credentials; enables RBAC (Admin, Finance, Warehouse) |
| **Secrets** | **Azure Key Vault** + `.gitignore` / `.dockerignore` | Zero secrets in Git history, `.env`, or container images |
| **Network** | **VNet + Subnets + NSGs + Private Endpoints** | Databases, Key Vault, and Storage have **no public internet access** (`public-access: None`) |
| **Data** | **Encryption at Rest (AES-256)** + **TLS in Transit (`sslmode=require`)** | Protects ERP financial/HR records even if storage media or traffic is intercepted |

### Quick CLI Proof Commands (Networking & Security)

```bash
# Create VNet with dedicated subnets for Container Apps and Private Data
az network vnet create \
  --resource-group "$RG" \
  --name vnet-novacorp \
  --address-prefix 10.0.0.0/16 \
  --subnet-name snet-apps \
  --subnet-prefix 10.0.0.0/23

az network vnet subnet create \
  --resource-group "$RG" \
  --vnet-name vnet-novacorp \
  --name snet-data \
  --subnet-prefix 10.0.2.0/24

# Verify Storage Account has public blob access disabled
az storage account show -n "$STORAGE_NAME" -g "$RG" --query allowBlobPublicAccess
# Expected: false
```

---

## 3. Protocol Selection: REST vs. gRPC vs. FlatBuffers

Pick the right protocol for each boundary instead of forcing one everywhere:

| Boundary | Recommended Protocol | Why |
|---|---|---|
| **Browser / Mobile ↔ API Gateway** | **REST + JSON** (or ConnectRPC) | Native browser support, human-readable, instant testing with `curl` / Postman / Swagger |
| **Internal Service ↔ Service** (Go / Rust / Python) | **gRPC + Protobuf** | HTTP/2 multiplexing, strongly typed `.proto` contracts, streaming, smaller payloads than JSON |
| **High-Frequency Telemetry / Market / IoT Streams** | **FlatBuffers** | Zero-copy deserialization & minimal GC pressure — **overkill for standard ERP CRUD** where 90%+ of latency is the database |

---

## 4. Async Decoupling (Service Bus / Storage Queues)

Never block an HTTP request waiting for slow tasks like generating a PDF invoice, sending an email, or syncing with an external ERP vendor:

1. API validates the order, writes it to PostgreSQL, pushes a lightweight JSON message (`{"order_id": 42}`) to **Azure Service Bus** (or **Azure Storage Queue** for near-\$0 cost), and immediately returns `202 Accepted`.
2. A **Container Apps Worker** (scaled automatically via KEDA queue length) consumes the message, generates the PDF, uploads it to private **Azure Blob Storage**, and marks the order complete.
3. If the worker crashes mid-job, the message automatically becomes visible again and retries (with a **Dead-Letter Queue** after N failures so poison messages never stall the system).

---

## 5. Observability & Live Demo Queries

Azure Container Apps automatically connects to a **Log Analytics Workspace**. Pair it with **Application Insights** for request latency, dependency timing (DB/Redis calls), and failure rate alerts.

### Useful KQL Queries in Azure Portal → Log Analytics

```kql
// View recent backend container logs
ContainerAppConsoleLogs_CL
| where ContainerAppName_s == "api-novacorp"
| project TimeGenerated, RevisionName_s, Log_s
| order by TimeGenerated desc
| take 50
```

```kql
// Check HTTP 5xx errors over the last hour
ContainerAppSystemLogs_CL
| where ContainerAppName_s == "api-novacorp"
| where Log_s contains "500" or Log_s contains "error"
| order by TimeGenerated desc
```

### Recommended Alert Rules (Document on Architecture Notes)
- **Availability**: Health probe failure > 2 consecutive checks.
- **Latency**: P95 API response time > 1000ms for 5 minutes.
- **Errors**: HTTP 5xx rate > 2% over 5 minutes.
- **Database**: PostgreSQL CPU > 80% or Storage > 85%.

---

## 6. Practical AI Integration (+5 AI Bonus Ideas)

If a competition awards bonus marks for AI integration, keep it **useful, fast to ship, secure (key in Key Vault), and cheap**:

1. **Natural-Language ERP Query / Inventory Assistant (`POST /api/ai/ask`)**:
   - User asks *"Which warehouse items are running low under 10 units?"*
   - Backend fetches live inventory summary from PostgreSQL, passes it as grounded context to **Azure OpenAI** (or **GitHub Models / Azure AI Inference**), and returns a concise, actionable answer.
2. **Invoice / Receipt Extraction (`POST /api/ai/parse-invoice`)**:
   - Uses **Azure AI Document Intelligence (Prebuilt Invoice model — Free F0 tier: 500 pages/month)** to extract vendor name, line items, and totals from uploaded invoices straight into the ERP database.
3. **Anomaly & Demand Summary**:
   - A `/api/ai/summary` endpoint that summarizes daily order anomalies, low-stock risks, and revenue trends on the ERP dashboard.

> **Security rule for AI:** Always call the AI endpoint from your **backend API** (never from the browser) and store the API key in **Azure Key Vault** (or authenticate via **Managed Identity**).

---

## 7. Azure for Students (\$100 Credit) Cost & SKU Cheat Sheet

| Service | Cheapest / Best Sprint SKU | Approx. Cost |
|---|---|---|
| **Azure Static Web Apps** | Free | **\$0** |
| **Azure Container Apps** | Consumption (0.25 vCPU / 0.5 GiB) | **~\$0** (free monthly grant: 180k vCPU-sec + 2M requests) |
| **Azure Container Registry** | Basic | ~\$0.17 / day |
| **Azure Key Vault** | Standard | **~\$0** (\$0.03 per 10k operations) |
| **Azure Storage Account** | Standard LRS | **~\$0** (pennies for < 1 GB) |
| **Azure PostgreSQL Flexible** | Burstable `Standard_B1ms` (32 GB) | ~\$0.40 / day (stop when not using!) |
| **Azure Cache for Redis** | Basic C0 *(or free Valkey container in ACA)* | ~\$0.55 / day (or **\$0** as Valkey container) |
| **Log Analytics / App Insights** | Pay-as-you-go (first 5 GB/mo free) | **\$0** |

> **Credit protection rule:** Set a **\$25 / \$50 Budget Alert** in **Azure Portal → Cost Management → Budgets**, and delete any unused test resource groups (`az group delete -n <rg> --yes --no-wait`) immediately after testing.

---

## 8. 8-Minute Live Azure Portal Demo Checklist

Keep these browser tabs and terminal commands ready **before** judging starts so you waste zero seconds searching:

1. **Tab 1 — Architecture Diagram (1 min):** Walk through request flow (User → Static Web Apps → Container Apps API → Private DB + Key Vault + Observability) and highlight **horizontal vs. vertical scaling**.
2. **Tab 2 — Azure Portal Resource Group (1 min):** Show all live deployed resources cleanly named in one Resource Group.
3. **Tab 3 — Live Frontend + Backend API Proof (2 min):** Open the live HTTPS frontend, perform a real action (create/list ERP item), and run `curl -i https://<api-url>/health/ready` + `curl https://<api-url>/api/items` to prove live DB-backed responses.
4. **Tab 4 — Control #1: Key Vault + Managed Identity (1 min):** Show Key Vault secrets + Container App **Identity (System Assigned)** and **Secrets** referencing Key Vault (proving zero hardcoded credentials).
5. **Tab 5 — Control #2: Private DB / Storage + Observability (1.5 min):** Show PostgreSQL Networking (`Public access: Disabled`) or Storage (`Allow Blob anonymous access: Disabled`) + live logs in **Log Analytics / Container App Log Stream**.
6. **Tab 6 — GitHub Actions CI/CD (1.5 min):** Show the green workflow run that automatically builds, pushes to ACR, and deploys a new revision on push to `main`.

---

## See also

- [Azure CLI, Container Deployment & Cloud Architecture Playbook](/topics/devops/04-azure-cli-cloud-deploy) — exact CLI commands for every Azure resource above
- [CI/CD Pipelines, Commit vs. Tag Releases & GitHub Secrets Management](/topics/devops/07-cicd-release-workflows-and-secrets) — commit vs. tag release pipelines, GitHub Environments, OIDC, and secrets management
- [Architecture Diagrams as Code: Python Diagrams, Graphviz & Typst](/topics/devops/08-diagrams-as-code-graphviz-typst) — generating official Microsoft Azure architecture diagrams in Python + uniform 2-page Typst PDFs
- [Multi-DB Connections, Fail-Safe Architecture, and Vertical vs. Horizontal Scaling](/topics/devops/05-databases-failsafe-and-scaling) — PostgreSQL, Valkey/Redis, pooling, health probes, and scaling
- [Podman on macOS with Standard Dockerfiles & Compose](/topics/devops/03-podman-with-dockerfiles) — local Podman setup and multi-language Dockerfiles
- [FlatBuffers vs Protobuf](/topics/architecture/02-flatbuffers-vs-protobuf) — deep dive into binary serialization trade-offs
- [gRPC + Connect Dual Server](/topics/architecture/03-grpc-connect-dual-server) — serving gRPC and browser-friendly HTTP from one Go server
