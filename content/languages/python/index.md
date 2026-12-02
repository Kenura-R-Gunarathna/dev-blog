---
title: "Python: Toolchain Setup & Installation"
date: 2026-12-01
description: "How to install Python with uv, manage virtual environments, and configure Ruff and Pyright on macOS, Linux, and Windows."
tags: [python, setup]
lang: python
topic: setup
---

# Python: Toolchain Setup & Installation

The fastest, cleanest way to manage Python versions, virtual environments, and dependencies across every OS is **[uv](https://docs.astral.sh/uv/)** — a single Rust binary that replaces `pyenv`, `venv`, `pip`, and `pip-tools`.

---

## Install `uv` & Python by OS

::: code-group

```bash [macOS (Homebrew)]
brew install uv
uv python install 3.12
```

```bash [Ubuntu / Debian]
curl -LsSf https://astral.sh/uv/install.sh | sh
uv python install 3.12
```

```bash [Fedora / RHEL]
curl -LsSf https://astral.sh/uv/install.sh | sh
uv python install 3.12
```

```bash [Arch Linux]
sudo pacman -S uv
uv python install 3.12
```

```powershell [Windows (winget / PowerShell)]
winget install astral-sh.uv
uv python install 3.12
```

:::

---

## Bootstrap a Project & Dev Tools

```bash
mkdir my-project && cd my-project
uv init --python 3.12

# Add runtime & dev dependencies
uv add build123d ocp-vscode
uv add --dev ruff pyright

# Run scripts inside the project's managed venv
uv run python main.py
```

---

## In This Section

| Library / Guide | Topic | Link |
|---|---|---|
| **Python Basics** | Quick references plus detailed folders: program structure, types, strings, loops, functions, collections, classes, errors, modules, `pytest` | [Python Basics](./basics/) |
| **Python Advanced** | Data model, descriptors, metaclasses, advanced typing, asyncio, GIL & concurrency, memory, profiling, C extensions, packaging | [Python Advanced](./advanced/) |
| **NumPy · pandas · Matplotlib · seaborn** | Arrays, dataframes, plotting — basics to advanced | [NumPy](./numpy/) · [pandas](./pandas/) · [Matplotlib](./matplotlib/) · [seaborn](./seaborn/) |
| **scikit-learn · TensorFlow/Keras** | Estimators, pipelines, model selection, metrics, DNNs | [scikit-learn](./scikit-learn/) · [TensorFlow](./tensorflow/) · [Dataset Loaders](./dataset-loaders/) |
| **build123d** | Parametric B-Rep CAD in Python (OpenCascade) | [build123d Getting Started & Guides](./build123d/) |
| **FastAPI / Litestar / Granian** | Production Async REST APIs & Azure Deploy | [Python Production APIs](/topics/backend-apis/02-fastapi-production-api) |
