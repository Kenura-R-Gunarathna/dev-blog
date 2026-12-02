---
title: "DevOps, Containers & Cloud Infrastructure"
date: 2026-12-02
description: "Reference documentation for Docker, Podman on macOS, Git + GitHub CLI, Azure CLI & ERP cloud architecture, multi-DB fail-safe scaling, CI/CD release workflows, and Diagrams-as-Code."
tags: [devops, docker, podman, azure, ci-cd, github, tools]
lang: multi
topic: devops
---

# DevOps, Containers & Cloud Infrastructure

End-to-end operational playbooks for local containers, terminal Git/GitHub workflows, GitHub Actions CI/CD, Azure Container Apps & private networking, database failover/scaling, and diagrams-as-code.

---

## Install Core DevOps CLI Tools

::: code-group

```bash [macOS (Homebrew)]
brew install podman podman-compose gh azure-cli graphviz typst
podman machine init && podman machine start
```

```bash [Ubuntu / Debian]
sudo apt update
sudo apt install -y docker.io docker-compose-v2 gh graphviz
# Azure CLI:
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
```

```bash [Fedora / RHEL]
sudo dnf install -y podman podman-compose gh graphviz
sudo dnf install -y azure-cli
```

```bash [Arch Linux]
sudo pacman -S podman podman-compose github-cli graphviz typst
```

```powershell [Windows (winget)]
winget install RedHat.Podman GitHub.cli Microsoft.AzureCLI Graphviz.Graphviz Typst.Typst
```

:::

---

## Reference Playbooks by Category

### Containers & Local Workflow
| # | Guide | Key Topics |
|---|---|---|
| **01** | [Docker, Docker Hub, GHCR & CI/CD](./01-docker-cicd-github) | Images, multi-stage builds, registries, GitHub Actions |
| **02** | [Git + GitHub CLI (`gh`) Terminal Workflow](./02-git-gh-productivity) | Branching, PRs, reviews, CI checks, releases from terminal |
| **03** | [Podman on macOS with Standard Dockerfiles](./03-podman-with-dockerfiles) | Rootless containers, `docker-compose.yml`, Apple Silicon `amd64` builds |

### Cloud, Databases & Releases
| # | Guide | Key Topics |
|---|---|---|
| **04** | [Azure CLI, Container Deployment & Cloud Playbook](./04-azure-cli-cloud-deploy) | Resource groups, ACR, Container Apps, Key Vault, low-cost student stack |
| **05** | [Multi-DB Connections, Fail-Safe & Scaling](./05-databases-failsafe-and-scaling) | Postgres/Redis/Blob pooling, health probes, failover, vertical vs horizontal scaling |
| **06** | [Azure ERP Cloud Architecture Blueprint](./06-azure-erp-architecture-blueprint) | VNet/Private Endpoints, Entra ID RBAC, async queues, SKU budgeting, AI integration |
| **07** | [CI/CD Pipelines, Commit vs Tag Releases & Secrets](./07-cicd-release-workflows-and-secrets) | Staging vs SemVer production releases, GitHub Environments, OIDC federation |

### Documentation & Architecture Diagrams
| # | Guide | Key Topics |
|---|---|---|
| **08** | [Architecture Diagrams as Code (Graphviz + Typst)](./08-diagrams-as-code-graphviz-typst) | `mingrammer/diagrams` in Python + publication-grade Typst PDFs |
