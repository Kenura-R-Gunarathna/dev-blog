---
title: "Designing Packages & APIs"
date: 2026-12-02
description: "Structuring Go packages and modules for long-term maintenance: layout, internal/, accept interfaces return structs, functional options, zero values, and semver with v2+ modules."
tags: [go, advanced, api-design]
lang: go
topic: advanced
---

# Designing Packages & APIs

In Go, the **package** is the unit of encapsulation and the **module** is the unit of versioning. A good package has a small, obvious surface; a good module keeps that surface compatible for years. These guidelines come from the standard library and the Go team's compatibility practices — they matter most once other people (or other teams) import your code.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>module</i>/internal/<i>pkg</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>func New(<i>required</i> T, opts ...Option) *Thing</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>func Process(r io.Reader) (*Result, error)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>module example.com/lib/v2</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>// Deprecated: use <i>NewThing</i> instead.</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Packages under `internal/` can only be imported by code rooted at the parent of `internal`.
2. **Functional options**: required arguments positional, optional ones as variadic option functions.
3. **Accept interfaces, return structs**: take the smallest interface you need, return a concrete type.
4. Major version 2+ lives at a different import path.
5. A recognized comment that makes `gopls`, `staticcheck`, and pkg.go.dev flag uses of an identifier.

---

## Explanation

### Package layout

Start flat: one module, a handful of packages named for **what they provide** (`invoice`, `storage`, `auth`), not for what they contain (`utils`, `models`, `helpers`, `common`). Package names are part of every call site — `invoice.New` reads well; `models.Invoice` and `utils.Format` don't.

A common layout for an application module:

```text
myapp/
├── go.mod
├── cmd/
│   ├── server/main.go     # thin: parse flags, wire dependencies, run
│   └── migrate/main.go
├── internal/              # not importable outside myapp
│   ├── billing/
│   ├── storage/
│   └── httpapi/
└── pkg/ (optional)        # only if you truly intend external reuse
```

`internal/` is enforced by the compiler, so it's the cheapest way to keep implementation packages out of your public API. Avoid import cycles by depending **downward** (handlers → services → storage) and defining interfaces where they're **consumed**.

### Accept interfaces, return structs

- **Parameters as small interfaces** (`io.Reader`, or a one-method interface you define in the consumer package) make functions flexible and easy to test with fakes.
- **Return concrete types** so you can add methods later without breaking anyone. Returning an interface freezes its method set: adding a method breaks every external implementation.
- Exception: return an interface when there are genuinely multiple implementations chosen at runtime (`net.Conn`, `error`, `fs.File`).

### Constructors and configuration

| Approach | Good for |
|---|---|
| Usable **zero value** (`var b bytes.Buffer`) | Simple types; no constructor needed at all |
| `New(required...)` | Few, all-required parameters |
| `New(required, opts ...Option)` | Many optional settings with defaults; extensible without breaking callers |
| Config struct `New(Config{...})` | Many settings loaded from files/env; zero-valued fields mean "default" |

Design types so their **zero value is useful**: `sync.Mutex`, `bytes.Buffer`, `strings.Builder`, `http.Client` all work without initialization. Lazily initialize maps inside methods, and treat zero numeric fields as "use the default".

### Compatibility and semantic versioning

Go modules follow semver, with **import compatibility**: *if an old package and a new package have the same import path, the new one must be backwards compatible.*

- `v0.x.y` — no promises; `v1.x.y` — compatible within v1.
- Breaking changes require **v2**: change the `module` line to `.../v2` and update import paths (in a `v2/` directory or on a major branch). `v1` and `v2` can coexist in one build.
- Compatible changes: adding functions, methods, struct fields, options, or new packages. Breaking: removing or renaming anything exported, changing signatures, adding a method to an exported interface, changing behavior callers depend on.
- Use `// Deprecated:` and keep old APIs working; use `retract` in `go.mod` to withdraw a broken release.
- Check with `gorelease` (`golang.org/x/exp/cmd/gorelease`) or `apidiff` before tagging.

---

## Examples

### 1. Functional options

```go
type Client struct {
	baseURL string
	timeout time.Duration
	retries int
	http    *http.Client
	logger  *slog.Logger
}

type Option func(*Client)

func WithTimeout(d time.Duration) Option { return func(c *Client) { c.timeout = d } }
func WithRetries(n int) Option           { return func(c *Client) { c.retries = n } }
func WithHTTPClient(h *http.Client) Option {
	return func(c *Client) { c.http = h }
}

func NewClient(baseURL string, opts ...Option) *Client {
	c := &Client{
		baseURL: baseURL,
		timeout: 10 * time.Second,
		retries: 3,
		logger:  slog.Default(),
	}
	for _, opt := range opts {
		opt(c)
	}
	if c.http == nil {
		c.http = &http.Client{Timeout: c.timeout}
	}
	return c
}

func main() {
	a := NewClient("https://api.example.com")
	b := NewClient("https://api.example.com", WithTimeout(2*time.Second), WithRetries(0))
	fmt.Printf("default: timeout=%v retries=%d\n", a.timeout, a.retries)
	fmt.Printf("custom:  timeout=%v retries=%d http.Timeout=%v\n", b.timeout, b.retries, b.http.Timeout)
}
```

Output:

```text
default: timeout=10s retries=3
custom:  timeout=2s retries=0 http.Timeout=2s
```

Adding `WithLogger` next year is a compatible change; adding a positional parameter to `NewClient` is not. Note `WithRetries(0)` works because options distinguish "set to zero" from "not set" — something a plain config struct can't.

### 2. A useful zero value

```go
type Counter struct {
	mu     sync.Mutex
	counts map[string]int // nil until first write
}

func (c *Counter) Inc(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.counts == nil {
		c.counts = make(map[string]int) // lazy init
	}
	c.counts[key]++
}

func (c *Counter) Get(key string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.counts[key] // reading a nil map is fine
}

func main() {
	var c Counter // no constructor
	c.Inc("go")
	c.Inc("go")
	fmt.Println("go:", c.Get("go"), "rust:", c.Get("rust"))

	var buf bytes.Buffer
	var sb strings.Builder
	buf.WriteString("bytes.Buffer ")
	sb.WriteString("strings.Builder")
	fmt.Println(buf.String() + sb.String() + " all work as zero values")
}
```

Output:

```text
go: 2 rust: 0
bytes.Buffer strings.Builder all work as zero values
```

### 3. Consumer-defined interfaces

```go
// package billing — defines only what it needs
type InvoiceStore interface {
	SaveInvoice(ctx context.Context, inv Invoice) error
}

type Service struct{ store InvoiceStore }

func NewService(store InvoiceStore) *Service { return &Service{store: store} } // returns a struct

// package postgres — knows nothing about billing
type DB struct{ pool *pgxpool.Pool }

func (db *DB) SaveInvoice(ctx context.Context, inv billing.Invoice) error { /* ... */ }
func (db *DB) SaveUser(ctx context.Context, u user.User) error          { /* ... */ }

// cmd/server/main.go — wiring
svc := billing.NewService(postgresDB) // *postgres.DB satisfies InvoiceStore implicitly

// billing_test.go — a 5-line fake, no mocking framework
type fakeStore struct{ saved []Invoice }

func (f *fakeStore) SaveInvoice(_ context.Context, inv Invoice) error {
	f.saved = append(f.saved, inv)
	return nil
}
```

`billing` depends on a one-method interface, not on Postgres. The storage package returns a concrete `*DB` with many methods; each consumer picks the slice it needs.

### 4. internal/ enforced by the compiler

```text
proj/
├── go.mod                       # module example.com/proj
├── a/internal/secret/s.go
└── b/b.go                       # imports example.com/proj/a/internal/secret
```

```bash
go build ./...
```

```text
package example.com/proj/b
	b/b.go:2:8: use of internal package example.com/proj/a/internal/secret not allowed
```

Only code under `proj/a/` may import `a/internal/...`. Put `internal/` at the module root to share across the whole module while still hiding it from the world.

### 5. Releasing a v2

```bash
# go.mod: module github.com/you/lib  ->  module github.com/you/lib/v2
sed -i '' 's#^module github.com/you/lib$#module github.com/you/lib/v2#' go.mod
# update internal self-imports to .../lib/v2/...
git commit -am "v2: rename Parse to Decode, return *Doc"
git tag v2.0.0 && git push --tags
```

Consumers opt in explicitly:

```go
import (
	lib "github.com/you/lib"      // v1.x, still works
	libv2 "github.com/you/lib/v2" // v2.x, side by side during migration
)
```

---

## Pitfalls

- **`utils`/`common`/`models` packages.** They grow without bound, attract import cycles, and say nothing at call sites.
- **Stutter.** `user.UserService` reads as `user.User...`; prefer `user.Service`.
- **Premature interfaces.** Defining `type UserRepository interface` next to its only implementation adds indirection with no benefit. Define interfaces at the consumer, when a second implementation or a test needs one.
- **Returning interfaces from constructors.** Prevents adding methods and hides useful concrete functionality.
- **Exported struct fields you need to validate.** Once exported, callers can set any value forever. Unexport and provide methods or options.
- **Adding a method to an exported interface.** Breaks every external implementation — it's a major-version change.
- **Tagging `v2.0.0` without changing the module path.** The go command treats it as `+incompatible` or refuses it; the `/v2` suffix is mandatory.
- **Global state in libraries.** Package-level loggers, HTTP clients, or registries make testing and concurrent use painful; accept dependencies via options.

---

## See also

- [Functions, structs & interfaces](../basics/04-functions-structs-and-interfaces) — implicit interfaces and method sets
- [Error handling at scale](./11-error-handling-at-scale) — errors as API surface
- [Build tooling](./10-build-tooling-tags-embed-and-generate) — modules, workspaces, and the `go` directive

## Official reference

- [Organizing a Go module](https://go.dev/doc/modules/layout)
- [Keeping your modules compatible](https://go.dev/blog/module-compatibility)
- [Go Modules: v2 and beyond](https://go.dev/blog/v2-go-modules)

**Next:** [Back to the Advanced Go overview](./index)
