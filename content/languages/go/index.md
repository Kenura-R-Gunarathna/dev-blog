---
title: "Go: Toolchain Setup & Installation"
date: 2026-12-01
description: "How to install Go on macOS, Linux, and Windows, configure GOPATH/GOBIN, initialize Go modules, and install essential CLI tools."
tags: [go, setup]
lang: go
topic: setup
---

# Go: Toolchain Setup & Installation

Go ships as a single, batteries-included toolchain (`go build`, `go test`, `go mod`, `go fmt`, `go vet`) with fast static compilation and trivial cross-compilation (`GOOS` / `GOARCH`).

---

## Install Go by OS

::: code-group

```bash [macOS (Homebrew)]
brew install go
```

```bash [Ubuntu / Debian]
# Recommended: official tarball for the latest Go version
curl -fsSL https://go.dev/dl/go1.24.0.linux-amd64.tar.gz -o /tmp/go.tar.gz
sudo rm -rf /usr/local/go && sudo tar -C /usr/local -xzf /tmp/go.tar.gz
export PATH="/usr/local/go/bin:$HOME/go/bin:$PATH"
```

```bash [Fedora / RHEL]
sudo dnf install golang
```

```bash [Arch Linux]
sudo pacman -S go
```

```powershell [Windows (winget / Scoop)]
# winget
winget install GoLang.Go

# Scoop
scoop install go
```

:::

> [!TIP]
> Add `$(go env GOPATH)/bin` (default `~/go/bin`) to your `PATH` so tools installed with `go install ...@latest` work directly from your terminal.

---

## Initialize a Project & Add Libraries

Go has no external package manager — `go mod` handles dependencies directly:

```bash
mkdir my-app && cd my-app
go mod init github.com/you/my-app

# Install a library
go get github.com/go-chi/chi/v5

# Sync go.mod & go.sum
go mod tidy
```

### Useful Dev Tools

```bash
# Language server (for VS Code / Neovim / Zed)
go install golang.org/x/tools/gopls@latest

# Linter
brew install golangci-lint # or: go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest

# Live reload for APIs
go install github.com/air-verse/air@latest
```

---

## Verify Your Setup

```bash
go version
go env GOPATH GOBIN
```

---

## In This Section

- [Go Basics](./basics/) — quick references plus detailed topic folders (program structure, variables, strings, loops, functions, collections, types, testing, concurrency, [error handling](./basics/06-error-handling))
- [Go Advanced](./advanced/) — runtime & scheduler, memory model & GC, escape analysis, pprof, concurrency patterns, generics, iterators, reflection, unsafe & cgo, build tooling, API design
- [Bubbletea TUI Setup & Guides](./bubbletea/)
- [Go Production APIs (Chi, pgxpool, Goose & Azure)](/topics/backend-apis/01-go-production-api)
