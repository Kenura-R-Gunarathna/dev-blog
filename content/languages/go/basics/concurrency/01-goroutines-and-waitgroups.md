---
title: "Goroutines and WaitGroups"
date: 2026-12-02
description: "Starting concurrent work with the go keyword, waiting for it with sync.WaitGroup, collecting results safely, and limiting how many goroutines run at once."
tags: [go, basics, concurrency]
lang: go
topic: fundamentals
---

# Goroutines and WaitGroups

A **goroutine** is a function running concurrently with the rest of the program, started by putting `go` in front of a call. Goroutines are cheap — a few KB of stack that grows as needed — so running thousands is normal. But `go` returns immediately and gives you no handle; to wait for goroutines to finish you use a **`sync.WaitGroup`** (or a channel).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>go <i>f</i>(<i>args</i>)  ·  go func() { … }()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>var wg sync.WaitGroup; wg.Add(<i>n</i>); … defer wg.Done(); … wg.Wait()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>wg.Go(func() { … })</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.25</span>
  </div>
</div>

- **(1)** — starts a goroutine. Arguments are evaluated **in the calling goroutine** at the `go` statement; the call itself runs concurrently.
- **(2)** — the classic pattern: `Add` before starting each goroutine, `Done` (decrement) when it finishes, `Wait` blocks until the counter hits zero.
- **(3)** — `WaitGroup.Go` does the `Add(1)` / `defer Done()` bookkeeping for you.

---

## Explanation

- When `main` returns, the program exits — **running goroutines are killed** without finishing. Always wait for the work you care about.
- Call `wg.Add` **before** the `go` statement, not inside the goroutine; otherwise `Wait` might run before `Add` and return early.
- Pass the `WaitGroup` by **pointer** (or capture it in a closure). Copying it breaks it; `go vet` warns.
- Goroutines communicate results by writing to **separate** memory locations (e.g. distinct slice indexes), by sending on [channels](./02-channels-and-select), or under a [mutex](./03-mutexes-and-sync). Two goroutines writing the same variable without synchronization is a data race.

---

## Examples

### 1. Main doesn't wait by default

```go
package main

import "fmt"

func main() {
	go fmt.Println("from goroutine") // may never print
	fmt.Println("main exits")
}
```

Output (non-deterministic — the goroutine's line may or may not appear, depending on scheduling):

```text
main exits
```

### 2. Waiting with a WaitGroup, results by index

Each goroutine writes only its own slot, so no lock is needed and output order is deterministic.

```go
package main

import (
	"fmt"
	"strings"
	"sync"
)

func main() {
	words := []string{"go", "is", "fun"}
	upper := make([]string, len(words))

	var wg sync.WaitGroup
	for i, w := range words {
		wg.Add(1)
		go func() {
			defer wg.Done()
			upper[i] = strings.ToUpper(w)
		}()
	}
	wg.Wait()
	fmt.Println(strings.Join(upper, " "))
}
```

Output:

```text
GO IS FUN
```

### 3. `WaitGroup.Go` (Go 1.25+)

```go
package main

import (
	"fmt"
	"sync"
)

func square(n int) int { return n * n }

func main() {
	nums := []int{1, 2, 3, 4, 5}
	results := make([]int, len(nums))

	var wg sync.WaitGroup
	for i, n := range nums {
		wg.Go(func() { results[i] = square(n) })
	}
	wg.Wait()
	fmt.Println(results)
}
```

Output:

```text
[1 4 9 16 25]
```

### 4. Limiting concurrency with a semaphore channel

A buffered channel of capacity 2 acts as a semaphore: at most 2 jobs run at once.

```go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

func main() {
	sem := make(chan struct{}, 2)
	var running, peak atomic.Int32
	var wg sync.WaitGroup

	for range 6 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			sem <- struct{}{}        // acquire
			defer func() { <-sem }() // release

			n := running.Add(1)
			for {
				p := peak.Load()
				if n <= p || peak.CompareAndSwap(p, n) {
					break
				}
			}
			time.Sleep(20 * time.Millisecond)
			running.Add(-1)
		}()
	}
	wg.Wait()
	fmt.Println("peak concurrency:", peak.Load())
}
```

Output:

```text
peak concurrency: 2
```

For real code, `errgroup.Group.SetLimit` does the same thing more simply — see [context and cancellation](./04-context-and-cancellation).

---

## Notes / Pitfalls

- **Never `time.Sleep` to "wait for goroutines".** It's a race that passes on your laptop and fails in CI.
- **Goroutine leaks:** a goroutine blocked forever on a channel nobody reads is never collected. Give every goroutine a way to exit (close a channel, cancel a context).
- **Panics in goroutines crash the program**, and `recover` in `main` can't catch them.
- **Loop variables** are per-iteration since Go 1.22, so capturing `i` and `w` in the closure is safe — see [closures](../functions/03-closures).
- **`Add` with a negative counter** panics: `sync: negative WaitGroup counter` — usually a doubled `Done`.

---

## See also

- [Channels and select](./02-channels-and-select)
- [Mutexes and sync](./03-mutexes-and-sync)
- [Closures](../functions/03-closures)

Next: [Channels and select](./02-channels-and-select)
