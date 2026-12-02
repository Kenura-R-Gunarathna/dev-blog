---
title: "Packaging & Publishing"
date: 2026-12-02
description: "Ship a Python library: pyproject.toml and build backends, the src layout, versioning, console scripts and entry points, wheels, uv build/publish, and PyPI trusted publishing."
tags: [python, advanced, packaging]
lang: python
topic: advanced
---

# Packaging & Publishing

A Python **distribution** is described by one file, `pyproject.toml`, built by a **build backend** into a **wheel** (`.whl`, a zip that installers unpack directly) and an **sdist** (`.tar.gz` of the source). `setup.py` is no longer needed for pure-Python projects. With `uv`, the whole cycle — scaffold, build, version, publish — is a handful of commands. Toolchain setup is in the [Python overview](../index); importing and module structure in the [basics](../basics/index).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>uv init --lib --build-backend uv mypkg</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>[project.scripts] cmd = "pkg.module:func"</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>[project.entry-points."group"] name = "pkg.module:obj"</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>uv version --bump patch|minor|major</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>uv build</code><span class="syntax-num">(5)</span></div>
  <div class="syntax-row"><code>uv publish [--index testpypi]</code><span class="syntax-num">(6)</span></div>
</div>

1. Scaffold a library with a `src/` layout, `py.typed` marker, and a `[build-system]` table.
2. **Console script** — installers generate an executable `cmd` that calls `func()`.
3. **Entry point** in a custom group — the standard plugin-discovery mechanism.
4. Bump `[project].version` in place (also accepts an explicit version, e.g. `uv version 1.0.0`).
5. Build sdist and wheel into `dist/` using whatever backend `[build-system]` names.
6. Upload `dist/*` to PyPI. In GitHub Actions it uses **trusted publishing** automatically.

---

## Explanation

### Build backends

`[build-system]` tells *any* frontend (`pip`, `uv`, `build`) how to build your project (PEP 517/518). Metadata lives in the standard `[project]` table (PEP 621), so switching backends is mostly a two-line change.

| Backend | `requires` | Notes |
| --- | --- | --- |
| `uv_build` | `uv_build>=0.11,<0.12` | Fast, zero-config for `src/` layout pure-Python packages |
| `hatchling` | `hatchling` | Flexible; plugins for VCS versioning (`hatch-vcs`) |
| `setuptools` | `setuptools>=77` | Legacy projects, C extensions via `ext_modules` |
| `maturin` | `maturin>=1.7,<2` | Rust/PyO3 extensions — see [C extensions & PyO3](./09-c-extensions-ctypes-cffi-and-pyo3) |
| `scikit-build-core` | `scikit-build-core` | C/C++ via CMake |

### Why the `src/` layout

With `src/mypkg/`, the package is **not** importable from the project root, so tests run against the *installed* package. That catches missing files in the wheel and stops accidental imports of the working tree.

### Versioning

Use **semantic versioning** (`MAJOR.MINOR.PATCH`), and PEP 440 suffixes for pre-releases (`1.2.0rc1`, `1.2.0.dev3`). Keep a single source of truth: either a static `version` bumped with `uv version`, or `dynamic = ["version"]` derived from git tags (`hatch-vcs`, `setuptools-scm`). At runtime read it with `importlib.metadata.version("mypkg")` rather than duplicating it in code.

### Wheel tags

A wheel's file name encodes compatibility: `name-ver-pythontag-abitag-platform.whl`. Pure Python gives `py3-none-any` (one wheel for everywhere). Extensions produce one wheel per interpreter/OS/arch (`cp313-cp313-manylinux_2_28_x86_64`), usually built in CI with `cibuildwheel` or `maturin-action`.

---

## Examples

### 1. A complete `pyproject.toml`

```toml
[project]
name = "tinyslug"
version = "0.1.0"
description = "Turn titles into URL slugs"
readme = "README.md"
license = "MIT"                      # SPDX expression (PEP 639)
authors = [{ name = "Your Name", email = "you@example.com" }]
requires-python = ">=3.12"
dependencies = []                    # runtime deps, e.g. "httpx>=0.27"
classifiers = [
    "Programming Language :: Python :: 3",
    "Operating System :: OS Independent",
]

[project.urls]
Homepage = "https://github.com/you/tinyslug"

[project.scripts]
slugify = "tinyslug.cli:main"

[project.entry-points."tinyslug.plugins"]
ascii = "tinyslug.plugins:ascii_only"

[dependency-groups]                  # PEP 735: dev-only, never published
dev = ["pytest>=8"]

[build-system]
requires = ["uv_build>=0.11,<0.12"]
build-backend = "uv_build"
```

```text
tinyslug/
├── pyproject.toml
├── README.md
├── src/tinyslug/
│   ├── __init__.py
│   ├── cli.py
│   ├── plugins.py
│   └── py.typed        # tells type checkers the package ships hints
└── tests/test_slug.py
```

### 2. Package code with a console script

```python
# norun — src/tinyslug/__init__.py
"""Turn titles into URL slugs."""
import re
from importlib.metadata import version

__version__ = version("tinyslug")     # single source of truth: pyproject.toml

def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
```

```python
# norun — src/tinyslug/cli.py
import argparse
from tinyslug import slugify, __version__

def main() -> None:
    parser = argparse.ArgumentParser(prog="slugify")
    parser.add_argument("text", nargs="+")
    parser.add_argument("--version", action="version", version=__version__)
    args = parser.parse_args()
    print(slugify(" ".join(args.text)))
```

```bash
uv run slugify "Hello, Packaging World!"
uv run slugify --version
```

```text
hello-packaging-world
0.1.0
```

`uv run` installs the project into `.venv` in editable mode first, so the `slugify` command exists immediately.

### 3. Discovering plugins through entry points

Any installed distribution can register into the `tinyslug.plugins` group; the host discovers them without importing anything up front:

```python
# norun — needs tinyslug installed
from importlib.metadata import entry_points

for ep in entry_points(group="tinyslug.plugins"):
    print(ep.name, "->", ep.value, ep.load()("café"))
```

```text
ascii -> tinyslug.plugins:ascii_only caf
```

This is how pytest plugins, Flake8 extensions, and Jupyter kernels are found.

### 4. Build and inspect the wheel

```bash
uv version --bump minor       # tinyslug 0.1.0 => 0.2.0
uv build
python -m zipfile -l dist/tinyslug-0.2.0-py3-none-any.whl
```

```text
Successfully built dist/tinyslug-0.2.0.tar.gz
Successfully built dist/tinyslug-0.2.0-py3-none-any.whl
File Name                                             Modified             Size
tinyslug/__init__.py                           1980-01-01 00:00:00          213
tinyslug/cli.py                                1980-01-01 00:00:00          322
tinyslug/plugins.py                            1980-01-01 00:00:00           79
tinyslug/py.typed                              1980-01-01 00:00:00            0
tinyslug-0.2.0.dist-info/WHEEL                 1980-01-01 00:00:00           81
tinyslug-0.2.0.dist-info/entry_points.txt      1980-01-01 00:00:00          103
tinyslug-0.2.0.dist-info/METADATA              1980-01-01 00:00:00          387
tinyslug-0.2.0.dist-info/RECORD                1980-01-01 00:00:00          597
```

Always check the wheel contents before the first upload, and smoke-test it in a clean env: `uv run --isolated --no-project --with dist/*.whl slugify hi` (directory rows trimmed from the listing above).

### 5. Publishing with PyPI trusted publishing

Trusted publishing replaces long-lived API tokens with short-lived OIDC credentials minted by GitHub Actions. One-time setup on PyPI: *Your projects → Publishing → Add a new publisher* (owner, repo, workflow file name `release.yml`, environment `pypi`). Then:

```yaml
# .github/workflows/release.yml
name: release
on:
  push:
    tags: ["v*"]

jobs:
  publish:
    runs-on: ubuntu-latest
    environment: pypi
    permissions:
      id-token: write          # required for trusted publishing
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v6
      - run: uv build
      - run: uv run --isolated --no-project --with dist/*.whl slugify --version
      - run: uv publish        # picks up the OIDC token automatically
```

Release by tagging: `git tag v0.2.0 && git push --tags`. Rehearse against TestPyPI first by adding an index to `pyproject.toml` (`[[tool.uv.index]]` with `name = "testpypi"`, `url = "https://test.pypi.org/simple/"`, `publish-url = "https://test.pypi.org/legacy/"`) and running `uv publish --index testpypi`.

---

## Pitfalls

- **Versions are immutable on PyPI.** You can't re-upload `0.2.0`, even after deleting it. Bump and publish again.
- **Name squatting and normalisation.** `My_Pkg`, `my-pkg`, and `my.pkg` are the same project name; check availability before you choose.
- **Pinning in libraries.** Use lower bounds (`httpx>=0.27`) for library dependencies; exact pins belong in applications' lock files (`uv.lock`).
- **Data files left out.** Non-`.py` files outside the package directory aren't included automatically; keep them inside `src/pkg/` and load with `importlib.resources.files("pkg")`.
- **Stale `dist/`.** `uv publish` uploads everything in `dist/`; clean it (`uv build --clear` or `rm -rf dist`) between versions.

---

## See also

- [Python toolchain setup](../index) — installing `uv`
- [C extensions & PyO3](./09-c-extensions-ctypes-cffi-and-pyo3) — building binary wheels with maturin
- [Python Packaging User Guide](https://packaging.python.org/) · [uv: building & publishing](https://docs.astral.sh/uv/guides/package/) · [PyPI trusted publishers](https://docs.pypi.org/trusted-publishers/)

---

Next: [Pythonic design patterns →](./12-design-patterns-pythonic)
