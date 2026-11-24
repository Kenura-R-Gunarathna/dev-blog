---
title: "Modern Taskfiles (Taskfile.yml): Deps, Status Checks & Parallel Output"
date: 2026-11-24
description: "A practical guide to Taskfile.yml (go-task) — covering desc:, vars:, sh: dynamic variables, parallel deps:, status: idempotency checks, sources:/generates:, output: prefixed, and Make vs. Taskfile."
tags: [build-systems, taskfile, go-task, cli, devops]
lang: multi
topic: build-systems
---

# Modern Taskfiles (`Taskfile.yml`): Deps, Status Checks & Parallel Output

**Task** (`go-task`) is a modern, cross-platform task runner configured with a single `Taskfile.yml`. It replaces tab-sensitive `Makefile` boilerplate with readable YAML, native Windows/macOS/Linux execution, parallel dependencies, and built-in idempotency checks (`status:` and `sources:`/`generates:`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>task --list   /   task --list-all</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>task &lt;name&gt; VAR=&lt;value&gt;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>task &lt;name&gt; --force   /   task &lt;name&gt; --watch</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Discover tasks** *(1)* — list all tasks with a `desc:` field (`--list`) or every task including undocumented ones (`--list-all`).
- **Run with variable overrides** *(2)* — execute a task and override `{{.VAR}}` template variables from the CLI.
- **Force or watch** *(3)* — bypass `status:`/`sources:` freshness checks (`--force`) or re-run automatically when `sources:` files change (`--watch`).

---

## Explanation

### Core `Taskfile.yml` features

- **`desc:`** — documents a task so it appears automatically in `task --list` (no `awk` hack required).
- **`vars:` (static & `sh:` dynamic)** — define Go-template variables referenced as `{{.VAR}}`. Using `sh:` computes paths, git SHAs, or environment defaults cleanly without GNU Make's `$(shell ...)` quoting quirks.
- **`deps:`** — lists prerequisite tasks that run **in parallel** before `cmds:` starts. Use `cmds: [{task: step1}, {task: step2}]` instead when steps must run sequentially.
- **`output: prefixed`** — labels every line of interleaved parallel stdout/stderr with `[task-name]`, keeping parallel `deps:` logs readable.
- **`status:`** — one or more shell commands that check whether a task's work is already done. If *all* `status:` commands exit `0`, Task skips the task immediately. Running `task start` on a fresh machine sets everything up; running it again jumps straight to `serve`.
- **`sources:` and `generates:`** — glob patterns for input files and output artifacts. Task hashes or compares timestamps and skips the task when no source file has changed since the outputs were generated.

### `Makefile` vs. `Taskfile.yml`

| Feature | `Makefile` | `Taskfile.yml` |
|---|---|---|
| **Installation** | Pre-installed on Linux & macOS | Separate binary (`go-task`) |
| **Syntax** | Tab-indented Make DSL | Clean YAML + Go templates |
| **Variables** | `$(VAR)` | `{{.VAR}}` + `sh:` dynamic vars |
| **Parallel deps** | `make -j` (opt-in) | `deps:` runs in parallel by default |
| **Idempotency checks** | Manual shell `if` / file timestamps | Built-in `status:` and `sources:`/`generates:` |
| **Self-documentation** | `## comment` + `awk` snippet | Native `desc:` + `task --list` |
| **Windows support** | Needs MSYS2/WSL/Git Bash | Native cross-platform |

**Which should you pick?**
- **Use `Makefile`** when you want zero setup for contributors on Linux/macOS, or when wrapping simple `cmake` / `bazel` / `go` commands.
- **Use `Taskfile.yml`** when starting fresh, supporting Windows contributors, or orchestrating idempotent multi-step developer workflows.
- **Use both together:** Many teams keep a tiny `Makefile` for low-level CI targets (`make build`, `make test`) and a `Taskfile.yml` for local developer orchestration (`task start`).

---

## Examples

### Full idempotent developer workflow (`Taskfile.yml`)

Install `task` once (`brew install go-task`, `sudo pacman -S go-task`, or via `taskfile.dev/install.sh`), then drop a `Taskfile.yml` in your repo root:

```yaml
version: '3'

output: prefixed   # label parallel output with the task name

vars:
  BINARY: ../bazel-bin/backend/theron_/theron
  SYMBOL: '{{.SYMBOL | default "BTCUSDT"}}'
  PROFILE_PATH:
    sh: echo "${XDG_STATE_HOME:-$HOME/.local/state}/theron/profile.toml"

tasks:
  default:
    cmds:
      - task --list

  up:
    desc: Start ClickHouse and Redis
    cmds:
      - docker compose up -d --wait
    status:
      - docker compose ps clickhouse | grep -q "running"

  build:
    desc: Build the binary (skips if sources unchanged)
    cmds:
      - bazel build //backend:theron
    sources:
      - "**/*.go"
      - go.mod
    generates:
      - "{{.BINARY}}"

  profile:
    desc: Create backfill profile if missing
    cmds:
      - '{{.BINARY}} backfill profile init'
    status:
      - test -f "{{.PROFILE_PATH}}"

  start:
    desc: Idempotent dev startup
    deps: [up, build, profile]   # runs in parallel before cmds
    cmds:
      - '{{.BINARY}} serve --symbol {{.SYMBOL}}'
```

Run it:

```bash
# Show documented tasks
task --list

# Boot services, build if needed, init profile if missing, then serve
task start SYMBOL=ETHUSDT
```

---

## Notes & gotchas

- **`status:` combined with `sources:`/`generates:`:** If both `status:` and `sources:`/`generates:` are set on the same task, Task skips the task only when *both* report it as up to date.
- **`deps:` runs in parallel, not in order:** If task `B` depends on task `A` finishing first, declare `deps: [A]` inside `B` or invoke them sequentially inside `cmds:` (`- task: A` followed by `- task: B`).
- **Checksum vs. timestamp method:** Task defaults to `method: checksum` for `sources:`/`generates:`, which stores hashes in `.task/`. Add `.task/` to `.gitignore`, or switch to `method: timestamp` for large file trees.
- **Quote YAML strings with `{{...}}`:** Always wrap values starting with `{{` in quotes (`'{{.BINARY}} serve'`), otherwise YAML parses `{` as a flow mapping and fails.

---

## See also

- [Practical Makefiles](/topics/build-systems/make-and-task/01-makefiles) — zero-install Unix alternative with `.PHONY`, automatic variables, and `make help`
- [Bazel: Gazelle, Caching & `bazel query`](/topics/build-systems/bazel/03-gazelle-and-caching) — using `Taskfile.yml` as an ergonomic developer front-end for Bazel
- [Build Systems & C++ Tooling](/topics/build-systems/) — hub comparing Make, Taskfile, CMake + Ninja, Bazel, xmake, and build2

## Official reference

- [Task (`Taskfile.yml`) Usage Guide](https://taskfile.dev/usage/)
- [Taskfile Schema Reference](https://taskfile.dev/reference/schema/)
- [Task Preventing Unnecessary Work (`status:` & `sources:`)](https://taskfile.dev/usage/#prevent-unnecessary-work)
