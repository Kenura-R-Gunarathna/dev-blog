---
title: "Practical Makefiles: .PHONY, Variables, Automatic Variables & make help"
date: 2026-11-24
description: "A practical guide to writing clean Makefiles as both a project task runner and a lightweight C/C++ builder — covering .PHONY, the tab rule, := vs =, automatic variables ($@, $<, $^), and self-documenting make help."
tags: [build-systems, make, makefile, cli, devops]
lang: multi
topic: build-systems
---

# Practical Makefiles: `.PHONY`, Variables, Automatic Variables & `make help`

Every project accumulates repetitive commands—starting Docker containers, generating protobufs, building binaries, running tests, and cleaning artifacts. Putting them in a `README.md` forces everyone to copy-paste commands in the right order.

A **`Makefile`** turns those workflows into a zero-dependency CLI pre-installed on almost every Linux and macOS machine—and still works cleanly for small C/C++ builds when you understand a handful of core rules.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>&lt;target&gt;: &lt;prerequisites...&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>.PHONY: &lt;target1&gt; &lt;target2&gt; ...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>VAR := &lt;immediate&gt;   /   VAR = &lt;deferred&gt;   /   VAR ?= &lt;default&gt;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>make &lt;target&gt; BUILD_DIR=out   /   make -j8</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Rule anatomy** *(1)* — a target followed by prerequisites; recipe lines beneath it **must start with a literal TAB character**.
- **Non-file targets** *(2)* — `.PHONY` tells Make that a target is an action name, not a file to produce on disk.
- **Variable assignment** *(3)* — `:=` expands once immediately, `=` expands lazily on each use, and `?=` sets a fallback only if unset.
- **CLI invocation** *(4)* — run a target, override `$(VAR)` values from the command line, or run independent prerequisites in parallel with `-j`.

---

## Explanation

### 1. `.PHONY` and the tab rule

By default, `make` assumes every target is a **file** it needs to produce. If a directory or file named `build` already exists, `make build` prints `'build' is up to date` and does nothing. Listing non-file task names under `.PHONY` ensures Make always runs their recipes.

- **Recipes must use a real TAB character**, never spaces (spaces cause `*** missing separator`).
- Prefixing a recipe line with `@` (such as `@mkdir -p ...` or `@echo ...`) stops Make from echoing the command itself before running it.

### 2. Variables: `:=` vs `=` (and `?=`)

GNU Make has two main variable flavors:

| Operator | Name | When it expands | When to use |
|---|---|---|---|
| `:=` | Simply expanded (immediate) | Once, at the line where it is defined | **Default choice** — avoids running `$(shell ...)` repeatedly and prevents recursive loops |
| `=` | Recursively expanded (deferred) | Every time `$(VAR)` is referenced in a recipe or another variable | When a variable must reference another variable defined later in the file |
| `?=` | Conditional default | Only if the variable is not already set (e.g. via environment or CLI) | User-overridable settings like `BUILD_DIR ?= build` |

### 3. Automatic variables (`$@`, `$<`, `$^`)

When writing file-based build rules (for example, compiling `.cpp` files into `.o` object files), automatic variables eliminate repetition:

| Variable | Expands to |
|---|---|
| `$@` | The **target** filename of the current rule (e.g. `build/main.o`) |
| `$<` | The **first prerequisite** (e.g. `src/main.cpp`) |
| `$^` | **All prerequisites**, deduplicated and space-separated (e.g. `build/main.o build/util.o`) |

### 4. Self-documenting `make help`

Adding `## description` comments on the same line as your targets and parsing `$(MAKEFILE_LIST)` with `grep` + `awk` gives your repo a self-updating `make help` menu without maintaining documentation in two places.

---

## Examples

### 1. Project task runner with `.PHONY`, prerequisite checks, and `make help`

```makefile
BUILD_DIR ?= build
GIT_SHA   := $(shell git rev-parse --short HEAD)

.PHONY: all build test proto-gen docker-up docker-down clean help

all: build

build: ## Build the backend binary
	@mkdir -p $(BUILD_DIR)
	bazel build //backend:theron

test: ## Run all unit tests
	bazel test //backend/...

proto-gen: ## Regenerate protobuf stubs
	@which buf > /dev/null || (echo "Error: buf not installed" && exit 1)
	buf generate

docker-up: ## Start ClickHouse and Redis
	docker compose up -d --wait

docker-down: ## Stop ClickHouse and Redis
	docker compose down

clean: ## Remove build artifacts
	bazel clean
	rm -rf $(BUILD_DIR)

help: ## Show available targets
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| sort \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-15s\033[0m %s\n", $$1, $$2}'
```

Run it from the terminal:

```bash
make help
make test BUILD_DIR=out
```

### 2. Automatic variables (`$@`, `$<`, `$^`) in a minimal C++ build

```makefile
CXX      := g++
CXXFLAGS := -std=c++20 -Wall -Wextra -O2
SRCS     := src/main.cpp src/parser.cpp
OBJS     := $(SRCS:.cpp=.o)

app: $(OBJS)
	$(CXX) $(CXXFLAGS) $^ -o $@

%.o: %.cpp
	$(CXX) $(CXXFLAGS) -c $< -o $@

.PHONY: clean
clean:
	rm -f $(OBJS) app
```

Here, `$^` passes every `.o` file to the linker, `$<` passes the single `.cpp` source to the pattern rule, and `$@` names the output file in both rules.

---

## Notes & gotchas

- **Editor tab conversion:** If your editor converts tabs to spaces, `make` fails with `*** missing separator`. Add a `.editorconfig` rule:
  ```ini
  [Makefile]
  indent_style = tab
  ```
- **Escape shell `$` as `$$`:** Inside a `Makefile` recipe, shell variables like `$HOME` or `awk` `$1` must be written as `$$HOME` and `$$1` so `make` doesn't expand them before passing the line to the shell.
- **Each recipe line runs in its own subshell:** A `cd foo` on line 1 does not persist to line 2 unless you join commands with `&& \` or set `.ONESHELL:`.
- **Don't hand-roll large C++ builds in Make:** Make does not automatically track transitive `#include` header dependencies unless you wire compiler `-MMD -MP` flags yourself—use `CMake + Ninja` or `Bazel` for non-trivial C++ projects and keep `Makefile` as the thin command wrapper.

---

## See also

- [Modern Taskfiles (`Taskfile.yml`)](/topics/build-systems/make-and-task/02-taskfiles) — YAML alternative with parallel `deps:`, `status:` idempotency, and a Make vs. Taskfile comparison
- [How Ninja Works](/topics/build-systems/ninja/01-how-ninja-works) — why generated Ninja build files outperform hand-written Makefiles for C++
- [Bazel: Gazelle, Caching & `bazel query`](/topics/build-systems/bazel/03-gazelle-and-caching) — wrapping Bazel workflows cleanly behind `make` targets
- [Build Systems & C++ Tooling](/topics/build-systems/) — deciding between task runners and compiled-language build systems

## Official reference

- [GNU Make Manual](https://www.gnu.org/software/make/manual/make.html)
- [GNU Make Automatic Variables](https://www.gnu.org/software/make/manual/html_node/Automatic-Variables.html)
- [GNU Make `.PHONY` Targets](https://www.gnu.org/software/make/manual/html_node/Phony-Targets.html)
