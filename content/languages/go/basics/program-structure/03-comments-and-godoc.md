---
title: "Comments & godoc"
date: 2026-12-02
description: "Line and block comments, Go's doc comment conventions, package docs, deprecation notices, doc links, and reading docs with go doc."
tags: [go, basics, documentation]
lang: go
topic: fundamentals
---

# Comments & godoc

Go has two comment forms, but the interesting part is the convention on top of them: a comment placed **directly above** a top-level declaration, with no blank line in between, is that declaration's **doc comment**. The `go doc` command, `pkg.go.dev` and editors all render these, so the docs live right next to the code.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>// <i>line comment</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>/* <i>block comment</i> */</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>// <i>Name</i> does … <br>func <i>Name</i>(…)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>// Package <i>name</i> … <br>package <i>name</i></code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>// Deprecated: Use <i>[Other]</i> instead.</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Runs to the end of the line. This is what idiomatic Go uses almost everywhere, including for doc comments.
- **(2)** Can span lines but **does not nest**. Mostly used to temporarily disable code or for package docs in a `doc.go` file.
- **(3)** **Doc comment** — a full sentence that starts with the name being documented.
- **(4)** **Package comment** — starts with `Package name`; put it in one file only (often `doc.go`).
- **(5)** **Deprecation notice** — a paragraph starting with `Deprecated:`; tools such as `gopls` and `staticcheck` flag callers.

---

## Explanation

Doc comment conventions (followed by the standard library and checked by linters such as `revive`):

- Begin with the identifier: `// Dist returns …`, `// Point is …`. That makes search results and `go doc` output read naturally.
- Document **every exported** name. Unexported names may have comments but are hidden from `go doc` by default.
- **Paragraphs** are separated by a `//` blank line. Lines indented by an extra space or tab become **code blocks**; lines starting with `-`, `*` or `1.` become **lists**; `# Heading` lines become headings (package comments only).
- **Doc links:** `[Point]`, `[Point.Dist]`, `[strings.Cut]` or `[io.Reader]` in square brackets become hyperlinks to that symbol. Plain URLs are linked automatically.
- `gofmt` reformats doc comments (e.g. indentation of code blocks and lists), so write them the way it expects.

Special comments that are **not** documentation:

| Comment | Purpose |
|---|---|
| `//go:build linux` | build constraint (top of file, before `package`) |
| `//go:generate stringer -type=Color` | command run by `go generate` |
| `//go:embed static/*` | embed files into a variable |
| `// TODO(name): …` | convention only; no tool meaning |

Directives have **no space** after `//`.

---

## Examples

### 1. A documented package

```go
// Package geo provides basic 2D geometry helpers.
//
// Distances are Euclidean and all values are float64.
package geo

import "math"

// Point is a location on a 2D plane.
type Point struct {
	X, Y float64
}

// Dist returns the Euclidean distance between p and q.
// It is symmetric: p.Dist(q) == q.Dist(p).
func (p Point) Dist(q Point) float64 {
	return math.Hypot(q.X-p.X, q.Y-p.Y)
}

// Origin is the point (0, 0).
var Origin = Point{}

// Distance returns the distance between p and q.
//
// Deprecated: Use [Point.Dist] instead.
func Distance(p, q Point) float64 { return p.Dist(q) }
```

### 2. Reading docs with `go doc`

```bash
go doc ./geo
```

Output:

```text
package geo // import "example.com/shapes/geo"

Package geo provides basic 2D geometry helpers.

Distances are Euclidean and all values are float64.

var Origin = Point{}
func Distance(p, q Point) float64
type Point struct{ ... }
```

Ask for one symbol, including methods:

```bash
go doc ./geo Point.Dist
go doc ./geo Distance
```

Output:

```text
package geo // import "example.com/shapes/geo"

func (p Point) Dist(q Point) float64
    Dist returns the Euclidean distance between p and q. It is symmetric:
    p.Dist(q) == q.Dist(p).

package geo // import "example.com/shapes/geo"

func Distance(p, q Point) float64
    Distance returns the distance between p and q.

    Deprecated: Use Point.Dist instead.
```

Note how `go doc` re-wraps the text and renders the doc link `[Point.Dist]` as plain `Point.Dist` in the terminal (on `pkg.go.dev` it becomes a hyperlink). The same works for the standard library: `go doc strings.Cut`, `go doc -all fmt`, `go doc -src strings.Cut`.

### 3. Comments inside code

```go
package main

import "fmt"

func main() {
	total := 0 // running sum
	/*
		for i := 0; i < 3; i++ {
			total += i
		}
	*/
	fmt.Println("total:", total)
}
```

Output:

```text
total: 0
```

---

## Notes / Pitfalls

- **A blank line breaks the link.** A comment separated from a declaration by an empty line is just a comment, not its documentation.
- **Block comments don't nest:** commenting out code that already contains `*/` ends the comment early and yields a syntax error. Editors' "toggle line comment" (`//`) is safer.
- **Comment the *why*, not the *what*.** `i++ // increment i` adds nothing.
- **Example functions** (`func ExampleDist()` in `_test.go` files with an `// Output:` comment) show up in docs *and* run as tests — see [Testing & benchmarks](../05-testing-and-benchmarks).
- Run a local doc browser with `go run golang.org/x/pkgsite/cmd/pkgsite@latest` to preview exactly how `pkg.go.dev` will render your package.

---

## See also

- [Hello world, packages & main](./01-hello-world-packages-and-main) — packages and exported names
- [Printing & formatting](./02-printing-and-formatting)
- [Go Doc Comments specification](https://go.dev/doc/comment)

Next: [Input, flags & environment](./04-input-flags-and-env)
