---
title: "Mutexes and sync"
date: 2026-12-02
description: "Protecting shared state with sync.Mutex and RWMutex, one-time initialization with sync.Once, lock-free counters with sync/atomic, when sync.Map fits, and catching races with -race."
tags: [go, basics, concurrency]
lang: go
topic: fundamentals
---

# Mutexes and `sync`

When several goroutines read and write the same variable, you need **synchronization** or you have a **data race** — undefined behavior that produces wrong results, corrupted maps, or crashes. The `sync` and `sync/atomic` packages provide the low-level tools: mutual-exclusion locks, one-time initialization, and atomic integers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>var mu sync.Mutex; mu.Lock(); defer mu.Unlock()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>var rw sync.RWMutex; rw.RLock(); … rw.RUnlock()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>var once sync.Once; once.Do(<i>f</i>)  ·  sync.OnceValue(<i>f</i>)</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">OnceValue since Go 1.21</span>
  </div>
  <div class="syntax-row">
    <code>var n atomic.Int64; n.Add(1); n.Load()</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">since Go 1.19</span>
  </div>
</div>

- **(1)** — only one goroutine at a time can hold a `Mutex`. Pair every `Lock` with an `Unlock`; `defer` makes that hard to forget.
- **(2)** — an `RWMutex` allows **many concurrent readers** (`RLock`) *or* **one writer** (`Lock`).
- **(3)** — `Once.Do` runs `f` exactly once even if called from many goroutines; `OnceValue` wraps a function returning a value and caches it.
- **(4)** — typed atomics (`atomic.Int32`, `Int64`, `Bool`, `Pointer[T]`) for single values without a lock.

---

## Explanation

- The zero value of every `sync` type is ready to use — no constructor needed.
- **Never copy** a `Mutex`, `WaitGroup` or `Once` after first use. Embed them in structs used via pointers; `go vet` reports copies.
- Keep critical sections **small**: lock, touch the shared data, unlock. Don't hold a lock during I/O or while sending on a channel.
- Go's mutexes are **not reentrant** — locking a `Mutex` you already hold deadlocks.
- **Which tool?** One counter or flag → atomic. A struct or map with invariants → `Mutex`. Read-heavy data with rare writes → `RWMutex` (measure first; it's slower than `Mutex` under low contention).

---

## Examples

### 1. A race, and the fix

```go
package main

import (
	"fmt"
	"sync"
)

type Counter struct {
	mu sync.Mutex
	n  map[string]int
}

func (c *Counter) Inc(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.n[key]++
}

func main() {
	c := Counter{n: make(map[string]int)}
	var wg sync.WaitGroup
	for range 1000 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			c.Inc("hits")
		}()
	}
	wg.Wait()
	fmt.Println(c.n["hits"])
}
```

Output:

```text
1000
```

Remove the `Lock`/`Unlock` and the program either prints a smaller number or crashes with `fatal error: concurrent map writes`. Run with `go run -race .` to get a precise report of the two conflicting accesses.

### 2. `RWMutex` for a read-mostly cache

```go
package main

import (
	"fmt"
	"sync"
)

type Cache struct {
	mu   sync.RWMutex
	data map[string]string
}

func (c *Cache) Get(k string) (string, bool) {
	c.mu.RLock() // many readers at once
	defer c.mu.RUnlock()
	v, ok := c.data[k]
	return v, ok
}

func (c *Cache) Set(k, v string) {
	c.mu.Lock() // exclusive
	defer c.mu.Unlock()
	c.data[k] = v
}

func main() {
	c := &Cache{data: map[string]string{}}
	c.Set("lang", "go")

	var wg sync.WaitGroup
	for range 5 {
		wg.Go(func() { c.Get("lang") }) // Go 1.25+
	}
	wg.Wait()
	fmt.Println(c.Get("lang"))
}
```

Output:

```text
go true
```

### 3. `sync.Once` and `sync.OnceValue`

```go
package main

import (
	"fmt"
	"sync"
)

var loadConfig = sync.OnceValue(func() map[string]string {
	fmt.Println("loading config (once)")
	return map[string]string{"env": "prod"}
})

func main() {
	var wg sync.WaitGroup
	for range 3 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = loadConfig()
		}()
	}
	wg.Wait()
	fmt.Println(loadConfig()["env"])

	var once sync.Once
	for range 3 {
		once.Do(func() { fmt.Println("init ran") })
	}
}
```

Output:

```text
loading config (once)
prod
init ran
```

### 4. Atomic counter

```go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
)

func main() {
	var requests atomic.Int64
	var ready atomic.Bool

	var wg sync.WaitGroup
	for range 500 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			requests.Add(1)
		}()
	}
	wg.Wait()
	ready.Store(true)

	fmt.Println(requests.Load(), ready.Load())
}
```

Output:

```text
500 true
```

---

## Notes / Pitfalls

- **`sync.Map`** is specialized: it wins when keys are written once and read many times, or when goroutines touch disjoint keys. For everything else a plain map plus `Mutex` is faster and type-safe.
- **Lock ordering:** if code ever holds two locks, always acquire them in the same order everywhere, or you'll deadlock.
- **Don't mix atomic and non-atomic access** to the same variable — every access must go through the atomic type.
- **Run tests with `-race`** in CI. The detector only finds races that actually happen during the run, but it has no false positives.
- **Return copies, not internals.** A getter that returns the map guarded by the mutex lets callers mutate it unlocked.

---

## See also

- [Goroutines and WaitGroups](./01-goroutines-and-waitgroups)
- [go test basics](../testing/01-go-test-basics) — the race detector in action
- [Maps](../collections/03-maps) — why concurrent map writes crash

Next: [Context and cancellation](./04-context-and-cancellation)
