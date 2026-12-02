---
title: "Concurrency Patterns"
date: 2026-12-02
description: "Production concurrency patterns in Go: pipelines, fan-out/fan-in, worker pools, semaphores, errgroup with SetLimit, rate limiting, and graceful shutdown."
tags: [go, advanced, concurrency]
lang: go
topic: advanced
---

# Concurrency Patterns

Goroutines and channels are primitives; real programs need **structure** around them — who closes which channel, how many goroutines run at once, how errors and cancellation propagate, and how everything stops cleanly. These patterns cover almost every concurrent service you'll write.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func stage(ctx context.Context, in &lt;-chan T) &lt;-chan U</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>sem := make(chan struct{}, <i>n</i>); sem &lt;- struct{}{}; defer func() { &lt;-sem }()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>g, ctx := errgroup.WithContext(ctx); g.SetLimit(<i>n</i>); g.Go(func() error {...}); g.Wait()</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>rate.NewLimiter(rate.Limit(<i>perSec</i>), <i>burst</i>).Wait(ctx)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. A **pipeline stage**: receives from an input channel, returns an output channel it owns and closes.
2. **Semaphore** from a buffered channel: capacity bounds concurrency.
3. `golang.org/x/sync/errgroup`: run goroutines, collect the first error, cancel the rest, optionally bound concurrency.
4. `golang.org/x/time/rate`: token-bucket limiter.
5. A context cancelled on SIGINT/SIGTERM — the root of graceful shutdown.

---

## Explanation

The rules that keep these patterns leak-free:

- **The sender closes.** Only the goroutine that writes to a channel closes it, and only when no more writes can happen. Receivers detect completion with `for v := range ch`.
- **Every blocking send or receive has an exit.** Pair it with `<-ctx.Done()` in a `select`, or the goroutine leaks when the consumer stops early.
- **Someone waits for every goroutine.** A `sync.WaitGroup` or `errgroup` ensures nothing outlives its owner. <span class="std-badge">since Go 1.25</span> `wg.Go(f)` wraps `Add(1)` + `go` + `Done()`.
- **Bound everything.** Unbounded `go f()` per request turns a traffic spike into memory exhaustion.

| Pattern | Use when |
|---|---|
| Pipeline | Data flows through distinct stages (read → parse → transform → write) |
| Fan-out / fan-in | One stage is slow and parallelizable; merge results afterwards |
| Worker pool | Long-lived fixed set of workers pulling from a job queue |
| Semaphore / `SetLimit` | Spawn per-item goroutines but cap how many run at once |
| `errgroup` | Parallel tasks where one failure should cancel the others |
| Rate limiter | Respect an external quota (API calls/sec), not just CPU |

Go 1.22 made `for` loop variables per-iteration, so closures like `go func() { use(id) }()` inside a loop are safe without the old `id := id` copy.

---

## Examples

### 1. Pipeline with fan-out and fan-in

```go
package main

import (
	"context"
	"fmt"
	"sync"
)

func generate(ctx context.Context, nums ...int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for _, n := range nums {
			select {
			case out <- n:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

func square(ctx context.Context, in <-chan int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for n := range in {
			select {
			case out <- n * n:
			case <-ctx.Done():
				return
			}
		}
	}()
	return out
}

func merge(ctx context.Context, cs ...<-chan int) <-chan int {
	var wg sync.WaitGroup
	out := make(chan int)
	for _, c := range cs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for v := range c {
				select {
				case out <- v:
				case <-ctx.Done():
					return
				}
			}
		}()
	}
	go func() { wg.Wait(); close(out) }() // close after all inputs drain
	return out
}

func main() {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel() // stops every stage if we return early

	src := generate(ctx, 1, 2, 3, 4, 5, 6)
	w1, w2, w3 := square(ctx, src), square(ctx, src), square(ctx, src) // fan-out

	sum := 0
	for v := range merge(ctx, w1, w2, w3) { // fan-in
		sum += v
	}
	fmt.Println("sum of squares:", sum)
}
```

Output:

```text
sum of squares: 91
```

Results arrive in nondeterministic order; if order matters, carry an index and reorder at the sink.

### 2. Worker pool

```go
jobs := make(chan job)
results := make(chan result)

const workers = 3
var wg sync.WaitGroup
for w := 1; w <= workers; w++ {
	wg.Add(1)
	go func() {
		defer wg.Done()
		for j := range jobs { // exits when jobs is closed
			time.Sleep(10 * time.Millisecond) // simulated work
			results <- result{id: j.id, worker: w}
		}
	}()
}
go func() { wg.Wait(); close(results) }() // results closes after the last worker

go func() { // producer
	for i := 1; i <= 9; i++ {
		jobs <- job{id: i}
	}
	close(jobs)
}()

start := time.Now()
used := map[int]int{}
for r := range results {
	used[r.worker]++
}
fmt.Printf("9 jobs, %d workers, took ~%dms, workers used=%d\n",
	workers, time.Since(start).Round(10*time.Millisecond).Milliseconds(), len(used))
```

Output:

```text
9 jobs, 3 workers, took ~30ms, workers used=3
```

### 3. Bounded parallelism with a channel semaphore

```go
sem := make(chan struct{}, 3) // capacity = max concurrency
var wg sync.WaitGroup
var active, peak atomic.Int32

for range 10 {
	wg.Add(1)
	go func() {
		defer wg.Done()
		sem <- struct{}{}        // acquire (blocks while 3 are held)
		defer func() { <-sem }() // release

		n := active.Add(1)
		for p := peak.Load(); n > p && !peak.CompareAndSwap(p, n); p = peak.Load() {
		}
		time.Sleep(10 * time.Millisecond)
		active.Add(-1)
	}()
}
wg.Wait()
fmt.Println("tasks: 10, peak concurrency:", peak.Load())
```

Output:

```text
tasks: 10, peak concurrency: 3
```

This still creates 10 goroutines (cheap); it limits how many do work. For weighted limits (e.g. by bytes), use `golang.org/x/sync/semaphore`.

### 4. errgroup with SetLimit and cancellation

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"time"

	"golang.org/x/sync/errgroup"
)

func fetch(ctx context.Context, id int) error {
	select {
	case <-time.After(20 * time.Millisecond):
	case <-ctx.Done():
		return ctx.Err()
	}
	if id == 7 {
		return fmt.Errorf("fetch %d: %w", id, errors.New("upstream 503"))
	}
	return nil
}

func main() {
	g, ctx := errgroup.WithContext(context.Background())
	g.SetLimit(4) // at most 4 goroutines in flight

	var inFlight, peak, cancelled atomic.Int32
	for id := range 20 {
		g.Go(func() error { // g.Go blocks while 4 are running
			n := inFlight.Add(1)
			defer inFlight.Add(-1)
			for p := peak.Load(); n > p && !peak.CompareAndSwap(p, n); p = peak.Load() {
			}
			err := fetch(ctx, id)
			if errors.Is(err, context.Canceled) {
				cancelled.Add(1)
			}
			return err
		})
	}
	err := g.Wait() // first non-nil error; ctx was cancelled when it happened
	fmt.Println("error:", err)
	fmt.Println("peak concurrency:", peak.Load())
	fmt.Println("cancelled after failure:", cancelled.Load() > 0)
}
```

Output:

```text
error: fetch 7: upstream 503
peak concurrency: 4
cancelled after failure: true
```

### 5. Rate limiting: ticker vs token bucket

```go
tick := time.NewTicker(100 * time.Millisecond)
defer tick.Stop()
start := time.Now()
for i := range 3 {
	<-tick.C
	fmt.Printf("ticker   req %d at %3dms\n", i, time.Since(start).Milliseconds()/10*10)
}

lim := rate.NewLimiter(rate.Limit(10), 3) // 10/s sustained, burst of 3
start = time.Now()
for i := range 6 {
	if err := lim.Wait(ctx); err != nil { // blocks until a token is free
		return err
	}
	fmt.Printf("limiter  req %d at %3dms\n", i, time.Since(start).Milliseconds()/10*10)
}
fmt.Println("Allow() right now:", lim.Allow()) // non-blocking check
```

Output:

```text
ticker   req 0 at 100ms
ticker   req 1 at 200ms
ticker   req 2 at 300ms
limiter  req 0 at   0ms
limiter  req 1 at   0ms
limiter  req 2 at   0ms
limiter  req 3 at 100ms
limiter  req 4 at 200ms
limiter  req 5 at 300ms
Allow() right now: false
```

The limiter spends its burst of 3 immediately, then settles at one per 100 ms. Use `Allow()` in HTTP middleware to return `429` instead of queueing.

### 6. Graceful HTTP shutdown

```go
func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	srv := &http.Server{
		Addr: ":8080",
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			time.Sleep(2 * time.Second) // slow request
			w.Write([]byte("done\n"))
		}),
	}

	go func() {
		if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("listen: %v", err)
		}
	}()
	log.Println("listening on :8080")

	<-ctx.Done() // SIGINT or SIGTERM
	stop()       // a second Ctrl+C now kills the process immediately
	log.Println("shutting down, draining in-flight requests...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("forced shutdown: %v", err)
	}
	log.Println("bye")
}
```

Output with a request in flight when `SIGTERM` arrives (the client still receives `done`):

```text
2026/12/02 08:56:36 listening on :8080
2026/12/02 08:56:38 shutting down, draining in-flight requests...
2026/12/02 08:56:39 bye
```

`Shutdown` stops accepting connections, waits for active requests, then returns. Stop background workers the same way: cancel their context, then wait on their `WaitGroup` or `errgroup`.

---

## Pitfalls

- **Goroutine leaks from abandoned channels.** A stage blocked on `out <- v` after the consumer quit lives forever. Always `select` on `ctx.Done()`.
- **Closing from the receiver or closing twice.** Both panic or race. Close once, from the sending side, after a `WaitGroup` confirms all senders finished.
- **`wg.Add` inside the goroutine.** `Wait` may run before `Add`; call `Add` before `go`.
- **`time.Tick` in long-lived code.** Before Go 1.23, unstopped tickers were never collected; now they are, but `NewTicker` + `Stop` stays clearer.
- **Using `errgroup.Group` without `WithContext`.** The first error is returned, but other goroutines keep running to completion.
- **Ignoring `ctx` in `g.Go` functions.** Cancellation is cooperative; tasks that don't check `ctx` won't stop.
- **Shutdown timeouts longer than the orchestrator's.** Kubernetes sends `SIGKILL` after `terminationGracePeriodSeconds` (30 s default); keep your drain shorter.

---

## See also

- [Runtime & scheduler](./01-runtime-and-scheduler) — what goroutines cost and how they're scheduled
- [Memory model & GC](./02-memory-model-and-garbage-collector) — channel and mutex happens-before rules
- [Error handling at scale](./11-error-handling-at-scale) — combining errors from many goroutines

## Official reference

- [Go Concurrency Patterns: Pipelines and cancellation](https://go.dev/blog/pipelines)
- [`golang.org/x/sync/errgroup`](https://pkg.go.dev/golang.org/x/sync/errgroup)
- [`golang.org/x/time/rate`](https://pkg.go.dev/golang.org/x/time/rate)

**Next:** [Advanced Generics](./06-advanced-generics)
