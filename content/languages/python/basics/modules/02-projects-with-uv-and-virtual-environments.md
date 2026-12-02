---
title: "Projects with uv and virtual environments"
date: 2026-12-02
description: "Managing Python projects with uv: init, add, run and sync, pyproject.toml and uv.lock, virtual environments, single-file scripts with inline dependencies, and ruff."
tags: [python, basics, modules]
lang: python
topic: fundamentals
---

# Projects with `uv` and virtual environments

A **virtual environment** (`.venv/`) is a private `site-packages` folder plus a Python interpreter link, so each project gets its own dependency versions without touching the system Python. **`uv`** is a single fast tool that creates the venv, installs Python itself if needed, resolves dependencies into a lockfile, and runs commands inside the environment — replacing `pip`, `venv`, `pip-tools`, `pyenv` and `pipx` for most day-to-day work.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>uv init [--package] <i>name</i> [--python 3.12]</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>uv add <i>pkg</i> &nbsp;|&nbsp; uv add --dev <i>pkg</i> &nbsp;|&nbsp; uv remove <i>pkg</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>uv run <i>script.py</i> | <i>command</i> [<i>args</i>]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>uv sync [--locked] [--no-dev]</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>uv add --script <i>file.py</i> <i>pkg</i> &nbsp;→&nbsp; uv run <i>file.py</i></code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>uvx <i>tool</i> [<i>args</i>]</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

1. Create a project: `pyproject.toml`, `.python-version`, `README.md`, a git repo, and `main.py` (or a `src/` package with `--package`).
2. Add/remove a dependency: edits `pyproject.toml`, updates `uv.lock`, installs into `.venv`. `--dev` puts it in the `dev` dependency group.
3. Run inside the project's environment. Creates/updates `.venv` first if `pyproject.toml` or `uv.lock` changed — no activation needed.
4. Make `.venv` match the lockfile exactly (installs missing, removes extra). `--locked` errors if the lock is out of date (use in CI).
5. Standalone script with dependencies declared in a comment header ([PEP 723](https://peps.python.org/pep-0723/)); `uv run` builds a throwaway env for it.
6. Run a CLI tool in a temporary, cached environment (like `npx`) — e.g. `uvx ruff check`.

---

## Explanation

The project files and who owns them:

| File | Purpose | Edit by hand? | Commit? |
|---|---|---|---|
| `pyproject.toml` | name, version, `requires-python`, **direct** dependencies (as ranges), tool config | yes (or via `uv add`) | yes |
| `uv.lock` | **exact** versions + hashes of every package, direct and transitive | no | yes |
| `.python-version` | interpreter version `uv` uses for this project | `uv python pin 3.12` | yes |
| `.venv/` | the installed environment | no | no (already in the generated `.gitignore`) |

`pyproject.toml` says *what you want* (`httpx>=0.29.0`); `uv.lock` records *what you got*, so every machine and CI run installs identical versions. Delete `.venv` any time — `uv sync` rebuilds it from the lock in milliseconds.

Inside `.venv/bin/` (`.venv\Scripts\` on Windows) are `python` and the console scripts of installed packages (`pytest`, `ruff`). `uv run pytest` simply runs that one. If you prefer, `source .venv/bin/activate` puts them on your `PATH` for the shell session.

---

## Examples

### 1. Create and run a project

```text
$ uv init hello --python 3.12
Initialized project `hello` at `~/hello`
$ cd hello && ls -A
.git  .gitignore  .python-version  main.py  pyproject.toml  README.md

$ uv run main.py
Using CPython 3.12.13
Creating virtual environment at: .venv
Hello from hello!
```

```toml
# pyproject.toml (generated)
[project]
name = "hello"
version = "0.1.0"
description = "Add your description here"
readme = "README.md"
requires-python = ">=3.12"
dependencies = []
```

If Python 3.12 isn't installed, `uv` downloads a managed build automatically. List what's available with `uv python list`.

### 2. Adding runtime and dev dependencies

```text
$ uv add httpx
Resolved 8 packages in 361ms
Installed 7 packages in 12ms
 + anyio==4.16.0
 + certifi==2026.11.20
 + h11==0.16.0
 + httpcore==1.0.9
 + httpx==0.29.0
 + idna==3.20
 + typing-extensions==4.16.0

$ uv add --dev pytest ruff
...
 + pytest==9.2.0
 + ruff==0.17.6

$ uv tree --depth 1
Resolved 15 packages in 3ms
hello v0.1.0
├── httpx v0.29.0
├── pytest v9.2.0 (group: dev)
└── ruff v0.17.6 (group: dev)
```

```toml
# pyproject.toml after the two commands
[project]
name = "hello"
version = "0.1.0"
description = "Add your description here"
readme = "README.md"
requires-python = ">=3.12"
dependencies = [
    "httpx>=0.29.0",
]

[dependency-groups]
dev = [
    "pytest>=9.2.0",
    "ruff>=0.17.6",
]
```

Seven packages were installed for one `uv add httpx` — the lockfile records all of them. Upgrade later with `uv lock --upgrade-package httpx` (or `uv lock --upgrade` for everything), then `uv sync`.

### 3. Reproducing an environment with `uv sync`

```text
$ rm -rf .venv
$ uv sync
Using CPython 3.12.13
Creating virtual environment at: .venv
Resolved 15 packages in 6ms
Installed 13 packages in 15ms

$ uv sync --no-dev              # production install: drop the dev group
...
 - pytest==9.2.0
 - ruff==0.17.6
```

In CI, `uv sync --locked` fails instead of silently re-resolving if someone edited `pyproject.toml` without updating `uv.lock`.

### 4. Single-file scripts with inline dependencies

```python
# fetch.py  — created with: uv init --script fetch.py && uv add --script fetch.py httpx
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "httpx>=0.29.0",
# ]
# ///

import httpx

url = httpx.URL("https://api.example.com/v1/items?page=2")
print(url.host, url.path, url.params["page"])
```

```text
$ uv run fetch.py
Installed 7 packages in 14ms
api.example.com /v1/items 2
```

No project, no manual venv: perfect for one-off utilities you want to share as a single file.

### 5. A packaged project with a command-line entry point

```text
$ uv init --package greeter --python 3.12
$ tree greeter
greeter
├── pyproject.toml
├── README.md
└── src
    └── greeter
        └── __init__.py         # def main() -> None: print("Hello from greeter!")
```

```toml
[project.scripts]
greeter = "greeter:main"        # command name = "module:function"

[build-system]
requires = ["uv_build>=0.11.21,<0.12.0"]
build-backend = "uv_build"
```

```text
$ uv run greeter
Using CPython 3.12.13
Creating virtual environment at: .venv
   Building greeter @ file:///.../greeter
      Built greeter @ file:///.../greeter
Installed 1 package in 3ms
Hello from greeter!
```

With `--package`, your code lives under `src/` and is installed into `.venv` (in editable mode), so imports like `from greeter import main` work from tests without any `sys.path` tricks. `uv build` produces a wheel for publishing.

### 6. Linting and formatting with `ruff`

```python
# messy.py
import os, sys
def add(a,b):
    unused = 1
    return a+b
```

```text
$ uv run ruff check --output-format concise messy.py
messy.py:1:1: I001 [*] Import block is un-sorted or un-formatted
messy.py:1:8: F401 [*] `os` imported but unused
messy.py:1:12: F401 [*] `sys` imported but unused
messy.py:3:5: F841 Local variable `unused` is assigned to but never used
Found 4 errors.
[*] 3 fixable with `--fix` (1 unsafe fix available with `--fix --unsafe-fixes`).

$ uv run ruff check --fix messy.py && uv run ruff format messy.py
...
1 file reformatted
```

`ruff check` is the linter (replaces flake8, isort, pyupgrade…) and `ruff format` is the formatter (Black-compatible). Configure both under `[tool.ruff]` in `pyproject.toml`.

---

## Notes / Pitfalls

- **Use `uv add`, not `uv pip install`.** `uv pip install` changes `.venv` but not `pyproject.toml` or `uv.lock`, so the next `uv sync` removes it again.
- **Commit `uv.lock`** for applications. For libraries it is still useful for reproducible CI, but users of your library resolve from `pyproject.toml` ranges.
- **`requires-python` matters:** the resolver only picks package versions that support every Python in that range. Bumping it to `>=3.12` can unlock newer versions.
- **Don't commit `.venv/`** and don't copy it between machines — it contains absolute paths. Rebuild with `uv sync`.
- **IDE setup:** point VS Code / PyCharm at `.venv/bin/python` so type checking and "run" use the same packages.
- **Dependency groups** (<span class="std-badge">PEP 735</span>) are for development-only tools; **optional dependencies** (`[project.optional-dependencies]`, installed as `pkg[extra]`) are for features *users* can opt into. Add the latter with `uv add --optional <extra> <pkg>`.
- Global tools you use everywhere: `uv tool install ruff` puts a persistent `ruff` on your `PATH`; `uvx` runs one without installing.

---

## See also

- [Modules, packages and imports](./01-modules-packages-and-imports) — what `sys.path` and `site-packages` mean for imports
- [pytest basics](../testing/01-pytest-basics) — `uv add --dev pytest` and `uv run pytest`
- [Coverage and property-based testing](../testing/05-coverage-and-property-based-testing) — more dev-group tools
- [uv documentation](https://docs.astral.sh/uv/) · [ruff documentation](https://docs.astral.sh/ruff/)

Back to: [Python basics index](../index)
