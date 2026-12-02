---
title: "Context and cancellation"
date: 2026-12-02
description: "Cancelling goroutines and enforcing deadlines with context.WithCancel and WithTimeout, propagating a context through calls, and running groups of tasks with errgroup."
tags: [go, basics, concurrency]
lang: go
topic: fundamentals
---

# Context and cancellation

A `context.Context` carries a **cancellation signal** and an optional **deadline** across API boundaries and goroutines. When a user disconnects, a request times out, or one of several parallel tasks fails, cancelling the context tells every function holding it to stop work and return. By convention it is the **first parameter**, named `ctx`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>ctx, cancel := context.WithCancel(<i>parent</i>); defer cancel()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>ctx, cancel := context.WithTimeout(<i>parent</i>, <i>d</i>); defer cancel()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>select { case &lt;-ctx.Done(): return ctx.Err() case … }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>g, ctx := errgroup.WithContext(<i>ctx</i>); g.Go(func() error { … }); err := g.Wait()</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — derives a child context that is cancelled when `cancel()` is called **or** the parent is cancelled.
- **(2)** — same, plus automatic cancellation after duration `d` (`WithDeadline` takes an absolute time).
- **(3)** — `ctx.Done()` is a channel closed on cancellation; `ctx.Err()` then returns `context.Canceled` or `context.DeadlineExceeded`.
- **(4)** — `golang.org/x/sync/errgroup`: runs goroutines, returns the **first** error from `Wait`, and cancels `ctx` as soon as any task fails.

---

## Explanation

- Contexts form a **tree**. Cancelling a parent cancels all its descendants; cancelling a child never affects the parent.
- Start from `context.Background()` in `main`, tests (or `t.Context()` in Go 1.24+), and top-level jobs. HTTP handlers use `r.Context()`, which is cancelled when the client goes away.
- **Always call `cancel`** (usually via `defer`), even if the operation finished — otherwise the context's resources leak until the parent is cancelled. `go vet` warns about a lost `cancel`.
- Cancellation is **cooperative**: nothing is killed. Your code must check `ctx.Done()` in loops and pass `ctx` to blocking calls (`http.NewRequestWithContext`, `db.QueryContext`, …).
- `context.WithValue` carries request-scoped data (trace IDs) — not optional function parameters.

---

## Examples

### 1. Cancelling a worker

```go
package main

import (
	"context"
	"fmt"
	"time"
)

func worker(ctx context.Context, ticks chan<- int) {
	for i := 1; ; i++ {
		select {
		case <-ctx.Done():
			fmt.Println("worker stopping:", ctx.Err())
			close(ticks)
			return
		case ticks <- i:
			time.Sleep(10 * time.Millisecond)
		}
	}
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	ticks := make(chan int)
	go worker(ctx, ticks)

	for v := range ticks {
		if v == 3 {
			cancel() // tell the worker to stop
			break
		}
	}
	for range ticks { // drain until the worker closes the channel
	}
	fmt.Println("main done")
}
```

Output:

```text
worker stopping: context canceled
main done
```

### 2. A timeout propagated through calls

`fetch` doesn't know about the timeout — it just respects whatever `ctx` it was given.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func fetch(ctx context.Context, name string, cost time.Duration) (string, error) {
	select {
	case <-time.After(cost): // simulated slow I/O
		return name + " ok", nil
	case <-ctx.Done():
		return "", fmt.Errorf("fetch %s: %w", name, ctx.Err())
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()

	for _, job := range []struct {
		name string
		cost time.Duration
	}{{"fast", 20 * time.Millisecond}, {"slow", 500 * time.Millisecond}} {
		res, err := fetch(ctx, job.name, job.cost)
		if errors.Is(err, context.DeadlineExceeded) {
			fmt.Println("timeout:", err)
			continue
		}
		fmt.Println(res)
	}
}
```

Output:

```text
fast ok
timeout: fetch slow: context deadline exceeded
```

### 3. `errgroup`: parallel tasks, first error cancels the rest

Requires `go get golang.org/x/sync/errgroup`.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"

	"golang.org/x/sync/errgroup"
)

func task(ctx context.Context, id int) error {
	if id == 2 {
		return errors.New("task 2 failed")
	}
	select {
	case <-time.After(time.Duration(id) * 100 * time.Millisecond):
		fmt.Println("task", id, "finished")
		return nil
	case <-ctx.Done():
		fmt.Println("task", id, "cancelled")
		return ctx.Err()
	}
}

func main() {
	g, ctx := errgroup.WithContext(context.Background())
	g.SetLimit(4) // at most 4 tasks at once

	for id := 1; id <= 3; id++ {
		g.Go(func() error { return task(ctx, id) })
	}
	if err := g.Wait(); err != nil {
		fmt.Println("group error:", err)
	}
}
```

Output (the order of the two `cancelled` lines can vary):

```text
task 3 cancelled
task 1 cancelled
group error: task 2 failed
```

Task 2 fails immediately, which cancels `ctx`, so tasks 1 and 3 stop early instead of finishing their work.

---

## Notes / Pitfalls

- **Don't store a context in a struct.** Pass it explicitly to each call so its lifetime matches the operation.
- **Never pass `nil`** as a context; use `context.TODO()` if you don't have one yet.
- **`context.WithoutCancel`** (Go 1.21+) lets background work (e.g. writing an audit log) outlive the request that started it.
- **`context.WithCancelCause` / `context.Cause`** (Go 1.20+) record *why* a context was cancelled.
- **Check `ctx.Err()` in long CPU loops** — a `select` only helps where the code waits.

---

## See also

- [Channels and select](./02-channels-and-select)
- [Goroutines and WaitGroups](./01-goroutines-and-waitgroups)
- [Error handling](../06-error-handling) — wrapping `ctx.Err()` with `%w`

Next: [Error handling](../06-error-handling)
