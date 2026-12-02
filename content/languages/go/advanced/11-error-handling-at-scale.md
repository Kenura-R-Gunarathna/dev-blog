---
title: "Error Handling at Scale"
date: 2026-12-02
description: "A consistent error strategy for large Go codebases: wrapping, sentinel vs typed errors, errors.Join, panics in libraries, and structured logging with log/slog."
tags: [go, advanced, errors]
lang: go
topic: advanced
---

# Error Handling at Scale

The [error-handling basics](../basics/06-error-handling) — return `error`, check it, wrap with `%w` — work in any program. At scale the hard questions are about **policy**: which errors are part of your API, how much context to add, how to report many failures at once, where panics are acceptable, and how to log each failure exactly once with enough structure to search for it.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fmt.Errorf("<i>context</i>: %w", err)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>errors.Is(err, <i>target</i>) / errors.As(err, &amp;<i>target</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>errors.Join(<i>errs</i>...) error</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.20</span>
  </div>
  <div class="syntax-row">
    <code>defer func() { if r := recover(); r != nil { ... } }()</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>slog.New(slog.NewJSONHandler(w, opts)).With(<i>key</i>, <i>value</i>, ...)</code>
    <span class="syntax-num">(5)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
</div>

1. Wrap: add context and keep the original in the chain. Multiple `%w` verbs are allowed since Go 1.20.
2. Walk the chain: `Is` compares against a value, `As` finds the first error of a type.
3. Combine several errors into one; `Is`/`As` search all of them. Returns `nil` if all inputs are `nil`.
4. Turn a panic back into an ordinary value at a boundary.
5. A structured logger with request-scoped attributes.

---

## Explanation

### Choosing an error kind

| Kind | Example | Callers use | Trade-off |
|---|---|---|---|
| **Opaque** | `fmt.Errorf("parse header: %v", err)` | Only `err != nil` | Most freedom to change; least information |
| **Sentinel** | `var ErrNotFound = errors.New("not found")` | `errors.Is` | Simple; carries no data; becomes permanent API |
| **Typed** | `type ValidationError struct{ Field string }` | `errors.As` | Carries data; more API surface; couples callers to your type |
| **Behavioral** | `interface{ Timeout() bool }` | `errors.As` on an interface | Decoupled; good across package boundaries |

Default to opaque. Export a sentinel or type only when callers genuinely need to **branch** on the condition — and then it's a compatibility promise.

### Wrapping strategy

- **Wrap with `%w` when the cause is part of your contract** (callers may `errors.Is(err, sql.ErrNoRows)`). Use `%v` to deliberately **hide** an implementation detail you may change (e.g. which database driver you use).
- **Add context the caller doesn't have**: the operation and key identifiers (`"load user 42: ..."`), not `"error: failed: ..."`. Don't repeat what the wrapped error already says.
- **Translate at layer boundaries.** A repository returning `ErrNotFound` lets the HTTP layer map it to `404` without importing `database/sql`.

### Aggregating errors

`errors.Join` fits validation (report all problems at once), cleanup (`Close` failures shouldn't hide the original error), and concurrent work (collect every goroutine's failure, unlike `errgroup` which keeps the first). The joined error prints one error per line and exposes `Unwrap() []error`.

### Panics in libraries

Panics are for **bugs** (impossible states, violated invariants) and **initialization** of constants (`regexp.MustCompile` with a literal). A library should never panic on bad input it could have reported as an `error`. Recover only at **boundaries** you own — an HTTP handler (net/http already does this per request), a worker loop, a plugin call — convert to an error, log the stack, and keep serving. A panic in a goroutine you didn't recover crashes the whole process.

### Log once, with structure

Logging and returning the same error produces duplicate, context-less log lines. The rule: **either handle an error (log it, retry, map to a response) or return it — never both.** At the handling boundary, `log/slog` emits key/value records that log pipelines can index: request IDs, user IDs, `errors.Is` results.

---

## Examples

### 1. Sentinel, typed, and opaque errors

```go
var ErrNotFound = errors.New("not found")

type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason)
}

type Store struct{ users map[int]string }

func (s *Store) Get(id int) (string, error) {
	name, ok := s.users[id]
	if !ok {
		return "", fmt.Errorf("store.Get(%d): %w", id, ErrNotFound)
	}
	return name, nil
}

func Rename(s *Store, id int, name string) error {
	if name == "" {
		return &ValidationError{Field: "name", Reason: "must not be empty"}
	}
	if _, err := s.Get(id); err != nil {
		return fmt.Errorf("rename user: %w", err)
	}
	s.users[id] = name
	return nil
}

func main() {
	s := &Store{users: map[int]string{1: "ada"}}

	err := Rename(s, 42, "bob")
	fmt.Println(err)
	fmt.Println("is ErrNotFound:", errors.Is(err, ErrNotFound))

	err = Rename(s, 1, "")
	var ve *ValidationError
	if errors.As(err, &ve) {
		fmt.Println("validation failed on field:", ve.Field)
	}

	_, err = os.Open("/no/such/file")
	fmt.Println("fs.ErrNotExist:", errors.Is(err, fs.ErrNotExist))
	var pe *fs.PathError
	fmt.Println("as PathError:", errors.As(err, &pe), pe.Op)

	opaque := fmt.Errorf("rename user: %v", ErrNotFound) // %v breaks the chain
	fmt.Println("opaque is ErrNotFound:", errors.Is(opaque, ErrNotFound))
}
```

Output:

```text
rename user: store.Get(42): not found
is ErrNotFound: true
validation failed on field: name
fs.ErrNotExist: true
as PathError: true open
opaque is ErrNotFound: false
```

### 2. Joining errors for validation and cleanup

```go
type Config struct {
	Port int
	Host string
	TLS  bool
	Cert string
}

func (c Config) Validate() error {
	var errs []error
	if c.Port <= 0 || c.Port > 65535 {
		errs = append(errs, fmt.Errorf("port %d out of range", c.Port))
	}
	if c.Host == "" {
		errs = append(errs, errors.New("host is required"))
	}
	if c.TLS && c.Cert == "" {
		errs = append(errs, fmt.Errorf("tls enabled but cert missing: %w", os.ErrNotExist))
	}
	return errors.Join(errs...) // nil when errs is empty
}

func cleanup() (err error) {
	f, err := os.CreateTemp("", "demo")
	if err != nil {
		return err
	}
	defer func() {
		err = errors.Join(err, f.Close(), os.Remove(f.Name())) // keep every failure
	}()
	_, err = f.WriteString("data")
	return err
}

func main() {
	err := Config{Port: 70000, TLS: true}.Validate()
	fmt.Println(err)
	fmt.Println("---")
	fmt.Println("contains ErrNotExist:", errors.Is(err, os.ErrNotExist))
	if u, ok := err.(interface{ Unwrap() []error }); ok {
		fmt.Println("joined errors:", len(u.Unwrap()))
	}
	fmt.Println("valid config:", Config{Port: 80, Host: "x"}.Validate())
	fmt.Println("cleanup:", cleanup())

	multi := fmt.Errorf("batch failed: %w; %w", errors.New("a"), errors.New("b"))
	fmt.Println(multi)
}
```

Output:

```text
port 70000 out of range
host is required
tls enabled but cert missing: file does not exist
---
contains ErrNotExist: true
joined errors: 3
valid config: <nil>
cleanup: <nil>
batch failed: a; b
```

### 3. Recovering panics at a boundary

```go
func runPlugin(name string, f func()) (err error) {
	defer func() {
		if r := recover(); r != nil {
			slog.Error("plugin panic", "plugin", name, "stack", string(debug.Stack()))
			err = fmt.Errorf("plugin %q panicked: %v", name, r)
		}
	}()
	f()
	return nil
}

func main() {
	err := runPlugin("resizer", func() {
		var m map[string]int
		m["x"] = 1 // nil map write
	})
	fmt.Println(err)
	fmt.Println(runPlugin("ok", func() {}))
}
```

Output (stderr log line omitted):

```text
plugin "resizer" panicked: assignment to entry in nil map
<nil>
```

### 4. Structured error logging with slog

```go
var ErrPaymentDeclined = errors.New("payment declined")

func charge(ctx context.Context, orderID string, cents int) error {
	if cents > 10_000 {
		return fmt.Errorf("charge order %s: %w", orderID, ErrPaymentDeclined)
	}
	return nil
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
		ReplaceAttr: func(groups []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey && len(groups) == 0 {
				return slog.Attr{} // drop time so output is reproducible
			}
			return a
		},
	}))
	slog.SetDefault(logger)

	reqLog := logger.With("request_id", "req-7f3a", slog.Group("user", "id", 42))

	ctx := context.Background()
	if err := charge(ctx, "ord-1", 25_000); err != nil {
		reqLog.ErrorContext(ctx, "checkout failed", // log ONCE, where it's handled
			"err", err,
			"declined", errors.Is(err, ErrPaymentDeclined),
		)
	}
	reqLog.Debug("not printed: below Info level")
	reqLog.Info("checkout complete", "order_id", "ord-2", "cents", 1999)
}
```

Output:

```text
{"level":"ERROR","msg":"checkout failed","request_id":"req-7f3a","user":{"id":42},"err":"charge order ord-1: payment declined","declined":true}
{"level":"INFO","msg":"checkout complete","request_id":"req-7f3a","user":{"id":42},"order_id":"ord-2","cents":1999}
```

For hot paths, use `logger.LogAttrs(ctx, level, msg, slog.String(...), slog.Int(...))` to avoid `any` boxing. A custom `slog.Handler` can pull trace IDs out of `ctx` automatically.

---

## Pitfalls

- **Log-and-return.** The same failure appears three times in logs with less context each time. Handle or return, not both.
- **Comparing with `==`.** `err == ErrNotFound` fails once anyone wraps it. Always use `errors.Is`.
- **Typed nil errors.** Returning a nil `*ValidationError` as `error` produces a non-nil interface. Return a literal `nil` on success.
- **`errors.As` with a non-pointer target.** The second argument must be a pointer to a variable of the error type (`&ve` where `ve` is `*ValidationError`); `go vet` checks this.
- **Exporting every sentinel.** Each one is a permanent API promise; keep internal conditions unexported.
- **Wrapping with `%w` across a boundary you want to keep private.** Callers start depending on `*pq.Error` and you can never switch drivers.
- **Recovering everywhere.** Swallowing panics hides real bugs; recover only at process boundaries and always log the stack.

---

## See also

- [Error handling basics](../basics/06-error-handling) — `error`, `%w`, `errors.Is`/`As`
- [Concurrency patterns](./05-concurrency-patterns) — `errgroup` and errors from many goroutines
- [Designing packages & APIs](./12-designing-packages-and-apis) — errors as part of your public API

## Official reference

- [Working with Errors in Go 1.13](https://go.dev/blog/go1.13-errors)
- [`errors` package](https://pkg.go.dev/errors)
- [Structured Logging with slog](https://go.dev/blog/slog)

**Next:** [Designing Packages & APIs](./12-designing-packages-and-apis)
