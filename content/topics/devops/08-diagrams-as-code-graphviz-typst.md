---
title: "Architecture Diagrams as Code: Python Diagrams, Graphviz & Typst"
date: 2026-11-29
description: "Complete guide to generating crisp, official Microsoft Azure (and multi-cloud) architecture diagrams in Python with mingrammer/diagrams + Graphviz and embedding them into uniform publication-grade Typst PDFs."
tags: [diagrams, graphviz, typst, python, azure, architecture, tools]
lang: multi
topic: devops
---

# Architecture Diagrams as Code: Python `diagrams`, Graphviz & Typst

Instead of dragging boxes and aligning arrows manually in Draw.io, you can write your cloud architecture as **version-controlled Python code** using **`mingrammer/diagrams`** (backed by **Graphviz**), which bundles **official Microsoft Azure, AWS, GCP, Kubernetes, and On-Prem icons**, and embed the rendered diagram straight into **Typst** for a razor-sharp PDF.

---

## 1. Setup on macOS

```bash
# Install Graphviz (rendering engine) and Typst + uv
brew install graphviz typst uv

# Run any diagram script with zero manual virtualenv setup
uv run --with diagrams arch.py
```

---

## 2. Discovering Available Azure Icons (All Modules)

`diagrams.azure` contains hundreds of official icons split by category. Use this one-liner anytime to list every icon inside a module:

```bash
# Inspect any module (replace 'integration' with compute, database, network, etc.)
uv run --with diagrams python3 -c "import diagrams.azure.integration as m; print([x for x in dir(m) if x[0].isupper()])"

# List ALL available azure submodules
uv run --with diagrams python3 -c "import pkgutil, diagrams.azure as a; print([m.name for m in pkgutil.iter_modules(a.__path__)])"
```

### Most Useful Azure & On-Prem Icons Cheatsheet

| Module | Common Official Icons |
|---|---|
| `diagrams.azure.compute` | `ContainerApps`, `ContainerRegistries`, `KubernetesServices`, `AppServices`, `FunctionApps`, `VM`, `ContainerInstances` |
| `diagrams.azure.database` | `DatabaseForPostgresqlServers`, `SQLDatabases`, `CosmosDb`, `CacheForRedis`, `DatabaseForMysqlServers` |
| `diagrams.azure.network` | `FrontDoors`, `ApplicationGateway`, `VirtualNetworks`, `Subnets`, `NetworkSecurityGroupsClassic`, `LoadBalancers`, `DNSZones`, `Firewall`, `CDNProfiles` |
| `diagrams.azure.security` | `KeyVaults`, `SecurityCenter`, `Sentinel` |
| `diagrams.azure.storage` | `BlobStorage`, `StorageAccounts`, `QueuesStorage`, `DataLakeStorage` |
| `diagrams.azure.web` | `StaticApps`, `AppServicePlans`, `Search` |
| `diagrams.azure.identity` | `ActiveDirectory`, `ManagedIdentities`, `Users` |
| `diagrams.azure.monitor` | `LogAnalyticsWorkspaces`, `ApplicationInsights`, `Monitor` |
| `diagrams.azure.integration` | `ServiceBus`, `APIManagement`, `EventGridTopics`, `LogicApps`, `DataFactories` |
| `diagrams.azure.ml` | `CognitiveServices`, `MachineLearningServiceWorkspaces`, `AzureOpenAI` *(or `CognitiveServices`)* |
| `diagrams.azure.devops` | `Pipelines`, `Repos`, `Artifacts` |
| `diagrams.onprem.ci` | `GithubActions`, `GitlabCI`, `Jenkins` |
| `diagrams.onprem.client` | `Users`, `User`, `Client` |
| `diagrams.onprem.container` | `Docker`, `Podman` |

---

## 3. Graphviz Layout, Clusters & Edge Styling

### Core Layout Primitives
- **`Diagram(...)`**: The outer canvas (`direction="LR"` for left-to-right widescreen, `"TB"` for top-to-bottom).
- **`Cluster("Title", graph_attr={...})`**: Draws a grouped boundary box (VNet, Subnet, Resource Group). Clusters can be nested arbitrarily deep.
- **`>>` and `Edge(...)`**: Connects nodes with directed arrows.

### Useful Graphviz `graph_attr` & `Edge` Options

```python
graph_attr = {
    "dpi": "300",          # High-res print/PDF quality
    "pad": "0.2",          # Outer padding
    "nodesep": "0.45",     # Vertical spacing between icons
    "ranksep": "0.65",     # Horizontal spacing between columns
    "splines": "ortho",    # Optional: crisp 90-degree orthogonal arrows ("spline" is curved)
    "bgcolor": "white",    # Clean background for PDFs
}

# Custom cluster colors (e.g., light blue VNet, light green Private Data Subnet)
vnet_style = {"bgcolor": "#EBF5FB", "pencolor": "#2E86C1", "style": "rounded"}
data_style = {"bgcolor": "#EAFAF1", "pencolor": "#1E8449", "style": "rounded"}

# Edge styles
api >> Edge(label="TLS 1.2+", color="#1E8449", style="bold") >> pg
api >> Edge(label="Secrets", color="#7D3C98", style="dashed") >> kv
api >> Edge(label="Logs", color="#566573", style="dotted") >> mon

# One-to-many shortcut
api >> [pg, cache, blob]
```

### Complete Working `arch.py` Example

```python
from diagrams import Cluster, Diagram, Edge
from diagrams.azure.compute import ContainerApps, ContainerRegistries
from diagrams.azure.database import DatabaseForPostgresqlServers, CacheForRedis
from diagrams.azure.identity import ActiveDirectory
from diagrams.azure.integration import ServiceBus
from diagrams.azure.monitor import LogAnalyticsWorkspaces
from diagrams.azure.network import FrontDoors
from diagrams.azure.security import KeyVaults
from diagrams.azure.storage import BlobStorage
from diagrams.azure.web import StaticApps
from diagrams.onprem.ci import GithubActions
from diagrams.onprem.client import Users

with Diagram(
    "NovaCorp ERP — Azure Cloud Architecture",
    filename="novacorp_arch",
    outformat="png",
    show=False,
    direction="LR",
    graph_attr={"dpi": "300", "pad": "0.2", "nodesep": "0.45", "ranksep": "0.65", "bgcolor": "white"},
):
    users = Users("ERP Users")
    entra = ActiveDirectory("Microsoft Entra ID\n(SSO & RBAC)")
    edge = FrontDoors("Azure Front Door\n+ WAF (HTTPS)")
    swa = StaticApps("Static Web Apps\n(Frontend SPA)")

    with Cluster("Azure VNet + NSGs"):
        with Cluster("App Subnet"):
            api = ContainerApps("Container Apps\n(Stateless API 1..5)")
            sb = ServiceBus("Service Bus\n(Async Jobs)")
        with Cluster("Private Data Subnet (No Public IP)"):
            pg = DatabaseForPostgresqlServers("PostgreSQL Flexible\n(Primary + Replica)")
            cache = CacheForRedis("Azure Cache\nfor Redis")
            blob = BlobStorage("Blob Storage\n(Private Invoices)")
            kv = KeyVaults("Key Vault\n(Managed Identity)")

    mon = LogAnalyticsWorkspaces("Log Analytics +\nApp Insights")
    ci = GithubActions("GitHub Actions\nCI/CD")
    acr = ContainerRegistries("Azure Container\nRegistry (Basic)")

    users >> Edge(label="HTTPS") >> edge >> swa
    users >> Edge(style="dashed", label="Auth") >> entra
    edge >> Edge(label="/api") >> api
    api >> Edge(label="TLS") >> pg
    api >> [cache, blob, sb]
    api >> Edge(style="dashed", label="Secrets") >> kv
    api >> Edge(style="dotted", label="Logs") >> mon
    ci >> Edge(label="az acr build") >> acr >> Edge(label="AcrPull") >> api
```

---

## 4. Why 300 DPI PNG Beats SVG for Typst

Graphviz `.svg` output references icon PNGs via **absolute local paths** (`xlink:href="/Users/.../site-packages/resources/..."`). Typst's sandbox intentionally blocks external absolute paths inside SVGs, causing a compile error.

Setting `outformat="png"` with `graph_attr={"dpi": "300"}` bakes every Azure icon directly into a single self-contained high-resolution PNG that Typst embeds cleanly with zero path issues.

---

## 5. Uniform 2-Page A4 Landscape Typst Template (`submission.typ`)

Keep **one consistent page size** (`#set page(paper: "a4", flipped: true, margin: 12mm)` once at the top) so PDF viewers and projectors never jump between landscape and portrait or insert accidental extra pages:

```typst
#set page(paper: "a4", flipped: true, margin: 12mm)
#set text(font: "Helvetica Neue", size: 9.5pt)

// ── PAGE 1: Full-Page Architecture Diagram ──────────────────────────
#align(center)[
  #text(size: 15pt, weight: "bold")[NovaCorp ERP — Azure Cloud Architecture]
  #v(1mm)
  #text(size: 8.5pt, fill: luma(100))[Cloud Architecture Diagram • Official Microsoft Azure Icons]
]
#v(3mm)
#align(center + horizon)[
  // height: 84% + fit: "contain" guarantees zero vertical or horizontal clipping
  #image("novacorp_arch.png", width: 100%, height: 84%, fit: "contain")
]

// ── PAGE 2: 2-Column Executive Notes Sheet ──────────────────────────
#pagebreak()
#align(center)[
  #text(size: 14pt, weight: "bold")[Architecture Notes, Controls & Scaling]
]
#v(4mm)

#columns(2, gutter: 10mm)[
  == 1. Architecture & Scope
  - Describe live thin slice vs. production target.

  == 2. Security Controls
  - Key Vault + Managed Identity; Private DB/Storage + TLS 1.2+.

  #colbreak()

  == 3. Scaling & Resilience
  - Horizontal autoscaling (Container Apps) + Vertical/Read Replica (PostgreSQL).

  == 4. CI/CD & Cost Control
  - GitHub Actions -> ACR -> Container Apps; low-cost SKUs.
]
```

### Build & Export Commands

```bash
# Generate diagram + compile 2-page PDF
uv run --with diagrams arch.py && typst compile submission.typ

# Optional: export each page as 300 DPI PNG images
typst compile submission.typ page-{n}.png --ppi 300

# Live auto-rebuild while editing submission.typ
typst watch submission.typ
```

---

## See also

- [Azure ERP Cloud Architecture Blueprint: Networking, Security, AI & Cost Control](/topics/devops/06-azure-erp-architecture-blueprint)
- [Azure CLI, Container Deployment & Cloud Architecture Playbook](/topics/devops/04-azure-cli-cloud-deploy)

## Official reference

- [Diagrams (mingrammer) Azure Nodes](https://diagrams.mingrammer.com/docs/nodes/azure)
- [Graphviz Attributes Reference](https://graphviz.org/doc/info/attrs.html)
- [Typst Documentation](https://typst.app/docs/)
