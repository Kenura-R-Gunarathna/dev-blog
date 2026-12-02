---
title: "Engineering Topics & Reference Playbooks"
date: 2026-12-02
description: "Cross-language engineering documentation covering distributed architecture, production backend APIs, build systems, DevOps/Azure infrastructure, and logging."
tags: [architecture, backend-apis, build-systems, devops, logging]
lang: multi
topic: topics
---

# Engineering Topics & Reference Playbooks

Cross-language systems, architecture, build tooling, and cloud playbooks designed as quick-reference documentation you can jump straight back to when starting a project or debugging production.

---

## Topic Directory

| Topic | What's Inside | Reference Hub |
|---|---|---|
| **Architecture** | Monorepos, FlatBuffers vs Protobuf, ConnectRPC/gRPC, schema codegen, Redis real-time pipelines, WebSocket+S3+REST ingestion, self-healing pipelines, ClickHouse time-series | [Architecture Hub](./architecture/) |
| **Backend APIs** | Production REST API blueprints across Go (`Chi` + `pgxpool` + `Goose`), Python (`FastAPI` + `SQLAlchemy` + `Alembic`), and Rust (`Axum` + `SQLx` + `cargo-chef`) | [Backend APIs Hub](./backend-apis/) |
| **Build Systems** | Make, Taskfile, CMake + Ninja, Bazel, xmake, build2, vcpkg/Conan, and IWYU/clangd dependency scanners | [Build Systems Hub](./build-systems/) |
| **DevOps & Cloud** | Docker, Podman on macOS, `git` + `gh` CLI, Azure CLI & ERP architecture, multi-DB failover & scaling, GitHub Actions CI/CD & OIDC secrets, Diagrams-as-Code (`graphviz` + `typst`) | [DevOps Hub](./devops/) |
| **Machine Learning** | Foundations, data preparation, linear & regularized regression, logistic regression & metrics, SVM & kernels, trees & ensembles, neural networks | [Machine Learning Hub](./machine-learning/) |
| **Logging** | Choosing structured, async, and low-latency loggers across C++, Go, Rust, Python, and TypeScript | [Logging Hub](./logging/) |

---

## Quick "Which Guide Do I Need?" Lookup

- **Starting a new API service?** → [Backend APIs Setup & Comparison](./backend-apis/)
- **Designing wire protocols or data pipelines?** → [Architecture Hub](./architecture/)
- **Setting up CMake, Bazel, Make, or C++ packages?** → [Build Systems Hub](./build-systems/)
- **Containerizing, deploying to Azure, or writing CI/CD?** → [DevOps Hub](./devops/)
- **Picking a logging library?** → [Logging Hub](./logging/)
