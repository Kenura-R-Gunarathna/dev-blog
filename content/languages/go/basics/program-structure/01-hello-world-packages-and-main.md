---
title: "Hello world, packages & main"
date: 2026-12-02
description: "How a Go program is laid out: package main, func main, modules with go mod init, go run vs go build, init functions, and exit codes."
tags: [go, basics, program-structure]
lang: go
topic: fundamentals
---

# Hello world, packages & `main`

Every Go source file belongs to a **package**. An executable program is simply a package named `main` that contains a function `func main()` — when it returns, the program exits. Packages live inside a **module**, which is a directory tree with a `go.mod` file at its root.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>package main</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>import "fmt"</code> &nbsp;/&nbsp; <code>import ( "fmt"; "os" )</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>func init() { <i>…</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>func main() { <i>…</i> }</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1) Package clause** — must be the first statement of every file. All files in one directory share the same package name.
- **(2) Imports** — standard library paths (`"fmt"`) or module paths (`"github.com/user/repo/pkg"`). An **unused import is a compile error**.
- **(3) `init`** — optional, takes no arguments, returns nothing. Runs automatically after package-level variables are initialised and before `main`. A file may have several.
- **(4) `main`** — the entry point. No arguments (use `os.Args`) and no return value (use `os.Exit`).

---

## Explanation

1. The Go tool compiles every imported package first, then the `main` package.
2. Package-level variables are initialised (in dependency order), then each `init()` runs in the order the files are presented to the compiler.
3. `main()` runs. When it returns, the process exits with status `0` — **even if other goroutines are still running**.

Names starting with an **upper-case letter** (`fmt.Println`, `strings.ToUpper`) are *exported* from their package; lower-case names are package-private. There is no `public`/`private` keyword.

The common commands:

| Command | What it does |
|---|---|
| `go mod init example.com/hello` | Create `go.mod` — do this once per project |
| `go run .` | Compile to a temp dir and run immediately |
| `go build` | Produce a binary (`./hello`) in the current dir |
| `go build -o bin/app .` | Choose the output path |
| `go install` | Build and copy the binary to `$GOBIN` (default `~/go/bin`) |
| `go fmt ./...` / `go vet ./...` | Format code / report suspicious constructs |

---

## Examples

### 1. The minimal program

```bash
mkdir hello && cd hello
go mod init example.com/hello
```

```go
// main.go
package main

import "fmt"

func main() {
	fmt.Println("Hello, Go!")
}
```

```bash
go run .
```

Output:

```text
Hello, Go!
```

The generated `go.mod` records the module path and the minimum Go version (this matters — e.g. per-iteration loop variables depend on it):

```text
module example.com/hello

go 1.23
```

### 2. Initialisation order with `init`

```go
package main

import "fmt"

var greeting = setup()

func setup() string {
	fmt.Println("1. package-level var initialised")
	return "hi"
}

func init() {
	fmt.Println("2. init() runs")
}

func main() {
	fmt.Println("3. main() runs:", greeting)
}
```

Output:

```text
1. package-level var initialised
2. init() runs
3. main() runs: hi
```

### 3. Exit codes and `os.Exit`

`os.Exit` terminates **immediately** — deferred functions do **not** run.

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	defer fmt.Println("this never prints")

	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: app <name>")
		os.Exit(2)
	}
	fmt.Println("hello,", os.Args[1])
}
```

```bash
go run . ; echo "exit status: $?"
```

Output:

```text
usage: app <name>
exit status: 2
```

(With `go run`, the tool also prints `exit status 2` to stderr; a built binary does not.)

A common pattern keeps `defer` working by moving the real logic into a `run() error` function and calling `os.Exit` only in `main`.

### 4. Unused imports and variables are errors

```go
package main

import "os"

func main() {
	x := 1
}
```

Output:

```text
./main.go:3:8: "os" imported and not used
./main.go:6:2: declared and not used: x
```

---

## Notes / Pitfalls

- **One `package main` per directory.** To ship several binaries, use `cmd/app1/main.go`, `cmd/app2/main.go`.
- **`main` returning kills goroutines.** Wait for them with `sync.WaitGroup` or channels before returning.
- **Avoid heavy `init()` logic** — it runs on import, is hard to test, and errors can only `panic`. Prefer explicit setup functions.
- **`go run main.go` vs `go run .`** — passing a single file ignores the other files in the package; `.` compiles the whole package.
- **Blank import** `import _ "image/png"` imports a package only for its `init()` side effects.

---

## See also

- [Printing & formatting](./02-printing-and-formatting) — `fmt.Println`, `Printf` verbs
- [Input, flags & environment](./04-input-flags-and-env) — `os.Args`, `flag`, `os.Getenv`
- [Variables & zero values](../variables-and-types/01-variables-and-zero-values)
- [Go basics quick reference](../index)

Next: [Printing & formatting](./02-printing-and-formatting)
