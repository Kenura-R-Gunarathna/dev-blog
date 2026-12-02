---
title: "Bubbletea: Getting Started & Installation"
date: 2026-12-01
description: "How to install Charm's Bubbletea, Bubbles, and Lip Gloss TUI stack in Go on macOS, Linux, and Windows, and verify your first terminal app."
tags: [go, bubbletea, tui]
lang: go
topic: tui
---

# Bubbletea: Getting Started & Installation

**Bubbletea** is Charm's Elm-Architecture framework for building interactive terminal UIs in Go. Most real-world apps pair it with **Lip Gloss** (styling & layout) and **Bubbles** (pre-built inputs, tables, spinners, and viewports).

| Property | Value |
|---|---|
| **Repository** | `github.com/charmbracelet/bubbletea` |
| **Companion Packages** | `lipgloss` (styling), `bubbles` (components) |
| **Minimum Go Version** | Go 1.21+ |

---

## 1. Prerequisites

Make sure Go is installed ([Go Toolchain Setup](../)):

::: code-group

```bash [macOS (Homebrew)]
brew install go
```

```bash [Ubuntu / Debian]
sudo apt update && sudo apt install golang-go
```

```bash [Fedora / RHEL]
sudo dnf install golang
```

```bash [Arch Linux]
sudo pacman -S go
```

```powershell [Windows (winget)]
winget install GoLang.Go
```

:::

---

## 2. Install Bubbletea, Bubbles & Lip Gloss

Initialize a Go module and pull the Charm TUI stack with `go get`:

```bash
mkdir my-tui && cd my-tui
go mod init my-tui

go get github.com/charmbracelet/bubbletea@latest
go get github.com/charmbracelet/bubbles@latest
go get github.com/charmbracelet/lipgloss@latest
```

---

## 3. Verify Your Setup

```go
package main

import (
	"fmt"
	"os"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

type model struct{}

func (m model) Init() tea.Cmd { return nil }
func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	if _, ok := msg.(tea.KeyMsg); ok {
		return m, tea.Quit
	}
	return m, nil
}
func (m model) View() string {
	style := lipgloss.NewStyle().Bold(true).Foreground(lipgloss.Color("#f53003"))
	return style.Render("Bubbletea works! Press any key to quit.\n")
}

func main() {
	if _, err := tea.NewProgram(model{}).Run(); err != nil {
		fmt.Println("error:", err)
		os.Exit(1)
	}
}
```

Run it with `go run .`.

---

## In This Series

1. [Multi-Screen TUI Architecture with Bubbletea](./01-multi-screen-tui)
