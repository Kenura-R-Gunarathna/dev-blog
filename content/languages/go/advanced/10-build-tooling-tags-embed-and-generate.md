---
title: "Build Tooling: Tags, Embed & Generate"
date: 2026-12-02
description: "Build constraints, version injection with -ldflags -X, embedding files, go generate, cross-compilation, workspaces, and the toolchain directive."
tags: [go, advanced, tooling]
lang: go
topic: advanced
---

# Build Tooling: Tags, Embed & Generate

The `go` command does far more than compile: it selects files per platform, stamps versions into binaries, bakes assets into the executable, runs code generators, cross-compiles to ~50 targets, and even downloads the right compiler version. Knowing these knobs is what turns a `main.go` into a releasable product.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>//go:build <i>expr</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>go build -ldflags "-s -w -X <i>pkg.var</i>=<i>value</i>"</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>//go:embed <i>pattern</i>...</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.16</span>
  </div>
  <div class="syntax-row">
    <code>//go:generate <i>command args</i>...</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>GOOS=<i>os</i> GOARCH=<i>arch</i> go build</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>go work init ./a ./b / go work use ./c</code>
    <span class="syntax-num">(6)</span>
    <span class="std-badge">since Go 1.18</span>
  </div>
  <div class="syntax-row">
    <code>go 1.24 / toolchain go1.24.4 / tool <i>path</i></code>
    <span class="syntax-num">(7)</span>
  </div>
</div>

1. A build constraint: the file is compiled only if the boolean expression of tags is true. Must precede `package`, followed by a blank line.
2. Linker flags: strip symbol table (`-s`) and DWARF (`-w`), set a **string** variable at link time.
3. Embed files or directories into a `string`, `[]byte`, or `embed.FS` variable.
4. A command run by `go generate` (never by `go build`).
5. Cross-compile; `go tool dist list` prints all valid pairs.
6. A workspace: develop several modules together without `replace` directives.
7. `go.mod` directives: minimum language version, preferred toolchain, and tool dependencies (1.24).

---

## Explanation

### Build constraints

Tags available automatically: `GOOS` and `GOARCH` values, `unix`, `cgo`, compiler (`gc`, `gccgo`), and `go1.N` for every release up to the current one. Add your own with `go build -tags=integration,sqlite`. Expressions use `&&`, `||`, `!`, and parentheses.

**File name suffixes** are implicit constraints: `x_linux.go`, `x_arm64.go`, `x_windows_amd64.go`, and `x_test.go`. Prefer suffixes for pure platform splits and `//go:build` for anything else (`integration`, `!cgo`, `go1.23`).

### Version injection

`-X importpath.name=value` overwrites an **uninitialized or string-constant-initialized package-level `string` var** (not a `const`, not a non-string). For `main`, the path is `main`. Since Go 1.18, `debug.ReadBuildInfo()` also exposes VCS info (`vcs.revision`, `vcs.time`, `vcs.modified`) automatically when building inside a git checkout — often enough without ldflags.

### Embedding

- Patterns are relative to the source file's directory, can't contain `..`, and can't cross module boundaries.
- Directories exclude files starting with `.` or `_` unless you use `all:dir`.
- `embed.FS` implements `fs.FS`, so it plugs into `http.FileServerFS` (1.22), `template.ParseFS`, and `fs.WalkDir`.
- Embedded data is read-only and part of the binary; changes need a rebuild.

### go generate

`go generate ./...` scans for `//go:generate` comments and runs them with `$GOFILE`, `$GOPACKAGE`, `$GOLINE` set. It's an explicit, developer-run step: **commit the generated output** so `go build` and `go install` work without the generators. Mark generated files with a `// Code generated ... DO NOT EDIT.` header so linters and reviewers skip them. <span class="std-badge">since Go 1.24</span> track generator versions with `tool` lines in `go.mod` and run them with `go tool <name>`.

### Cross-compilation

The Go toolchain contains every backend, so `GOOS=windows GOARCH=amd64 go build` just works for pure-Go code. Related variables: `GOARM` (ARM v5–v7), `GOAMD64=v1..v4` (newer x86 instructions), `GOARM64`. Cgo complicates this — see [unsafe & cgo](./09-unsafe-and-cgo).

### Workspaces and toolchains

`go.work` lists local modules that override their published versions for every `go` command in the tree. It's a **local development** tool; usually don't commit it for libraries. Disable temporarily with `GOWORK=off`.

The `go` line in `go.mod` is a **minimum requirement** (since 1.21). If your installed Go is older, it downloads the required toolchain automatically (`GOTOOLCHAIN=auto`). The `toolchain` line names a preferred newer version for development.

---

## Examples

### 1. Platform files, version stamping, and embedded assets

```go
// main.go
package main

import (
	"embed"
	"fmt"
	"io/fs"
	"runtime/debug"
)

var (
	version = "dev" // overwritten by -ldflags -X
	commit  = "none"
)

//go:embed static
var static embed.FS

//go:embed VERSION_NOTES.txt
var notes string

func main() {
	fmt.Printf("app %s (%s) on %s\n", version, commit, platform())
	fmt.Print("notes: ", notes)

	fs.WalkDir(static, ".", func(path string, d fs.DirEntry, err error) error {
		if !d.IsDir() {
			data, _ := static.ReadFile(path)
			fmt.Printf("embedded %s (%d bytes)\n", path, len(data))
		}
		return nil
	})

	if info, ok := debug.ReadBuildInfo(); ok {
		for _, s := range info.Settings {
			if s.Key == "GOOS" || s.Key == "GOARCH" || s.Key == "CGO_ENABLED" {
				fmt.Printf("build setting %s=%s\n", s.Key, s.Value)
			}
		}
	}
}
```

```go
// platform_unix.go
//go:build linux || darwin

package main

func platform() string { return "unix-like" }
```

```go
// platform_other.go
//go:build !(linux || darwin)

package main

func platform() string { return "something else" }
```

```bash
go run -ldflags "-X main.version=v1.2.3 -X main.commit=$(git rev-parse --short HEAD)" .
```

Output:

```text
app v1.2.3 (e80d737) on unix-like
notes: first public release
embedded static/app.css (7 bytes)
embedded static/index.html (12 bytes)
build setting CGO_ENABLED=1
build setting GOARCH=arm64
build setting GOOS=darwin
```

### 2. Cross-compiling a release matrix

```bash
go tool dist list | wc -l          # 47 GOOS/GOARCH pairs (Go 1.26)
GOOS=windows GOARCH=amd64 go build -o app.exe .
file app.exe
```

```text
app.exe: PE32+ executable (console) x86-64, for MS Windows
```

A typical release loop:

```bash
for target in linux/amd64 linux/arm64 darwin/arm64 windows/amd64; do
  os=${target%/*}; arch=${target#*/}
  CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath \
    -ldflags "-s -w -X main.version=$VERSION" -o "dist/app-$os-$arch" .
done
```

`-trimpath` removes local file paths from the binary for reproducible builds. Tools like GoReleaser wrap exactly this.

### 3. go generate with a tracked tool (Go 1.24)

```bash
go get -tool golang.org/x/tools/cmd/stringer   # adds a "tool" line to go.mod
```

```go
package main

import "fmt"

//go:generate go tool stringer -type=Color
type Color int

const (
	Red Color = iota
	Green
	Blue
)

func main() { fmt.Println(Red, Blue, Color(7)) }
```

```bash
go generate ./...   # writes color_string.go
go run .
```

```text
Red Blue Color(7)
```

Before 1.24 the convention was a `tools.go` file with `//go:build tools` and blank imports; the `tool` directive replaces it.

### 4. A multi-module workspace

```text
myproject/
├── go.work
├── api/        (module example.com/api)
└── shared/     (module example.com/shared)
```

```bash
go work init ./api ./shared
cat go.work
```

```text
go 1.26.4

use (
	./api
	./shared
)
```

Now `api` builds against your local, unpublished `shared` changes. When you're done, tag `shared`, bump the version in `api/go.mod`, and the workspace becomes optional.

### 5. Requiring a newer toolchain

```text
module example.com/app

go 1.23.0

toolchain go1.24.4
```

A developer on Go 1.22 running `go build` sees `go: downloading go1.24.4` and the build proceeds with that toolchain. Libraries should keep the `go` line as **low** as their code allows, since it forces the minimum on every consumer.

---

## Pitfalls

- **Old `// +build` syntax.** Since Go 1.17, `//go:build` is canonical; `gofmt` adds or syncs the old line only for pre-1.17 compatibility.
- **No blank line after the constraint.** Without it, the comment is treated as package documentation and ignored as a constraint.
- **`-X` on the wrong path or type.** It fails silently: a typo in `main.versoin` or targeting a `const` leaves the default. Print the version in CI to verify.
- **Embedding huge directories.** Everything ends up in the binary and memory map; exclude test fixtures with explicit patterns.
- **Running `go generate` in CI only.** Then `go install module@version` breaks for users. Commit generated code and verify it's up to date with `go generate ./... && git diff --exit-code`.
- **Committed `go.work` in a library.** CI and contributors silently build against sibling checkouts instead of published versions.
- **Raising the `go` line casually.** Bumping a library to `go 1.24` forces every importer onto 1.24.

---

## See also

- [Go toolchain setup](../index) — installing Go and initializing modules
- [unsafe & cgo](./09-unsafe-and-cgo) — `CGO_ENABLED` and cross-compiling with C
- [Designing packages & APIs](./12-designing-packages-and-apis) — module versioning and `v2+` paths

## Official reference

- [Build constraints](https://pkg.go.dev/cmd/go#hdr-Build_constraints)
- [`embed` package](https://pkg.go.dev/embed)
- [Go toolchains](https://go.dev/doc/toolchain) and [workspaces](https://go.dev/doc/tutorial/workspaces)

**Next:** [Error Handling at Scale](./11-error-handling-at-scale)
