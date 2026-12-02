---
title: "Memory Model & GC"
date: 2026-12-02
description: "The Go memory model's happens-before rules, the concurrent tri-color garbage collector, and tuning it with GOGC, GOMEMLIMIT, MemStats, and cleanups."
tags: [go, advanced, memory]
lang: go
topic: advanced
---

# Memory Model & Garbage Collector

Two separate but related topics: the **memory model** says when a write in one goroutine is guaranteed to be visible to a read in another, and the **garbage collector** decides when memory nobody can reach is reclaimed. Get the first wrong and you have data races; misunderstand the second and you'll fight latency or OOM kills.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>go run -race . / go test -race ./...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>GOGC=<i>percent</i> | off</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>GOMEMLIMIT=<i>bytes</i>[KiB|MiB|GiB]</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.19</span>
  </div>
  <div class="syntax-row">
    <code>runtime.ReadMemStats(&amp;m) / debug.SetGCPercent(<i>p</i>) / debug.SetMemoryLimit(<i>n</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>runtime.AddCleanup(<i>ptr</i>, <i>func(arg)</i>, <i>arg</i>) Cleanup</code>
    <span class="syntax-num">(5)</span>
    <span class="std-badge">since Go 1.24</span>
  </div>
</div>

1. Builds with the race detector, which reports unsynchronized concurrent accesses at runtime.
2. Heap growth target: start a cycle when the heap reaches `live × (1 + GOGC/100)`. Default `100`.
3. Soft memory limit for the whole Go runtime; the GC works harder as total memory approaches it.
4. Runtime equivalents of the env vars, plus a full memory snapshot.
5. Runs a function after `ptr` becomes unreachable — the modern replacement for `runtime.SetFinalizer`.

---

## Explanation

### Happens-before

The Go memory model (revised in Go 1.19 to match C/C++/Java's "DRF-SC") boils down to: **if your program is data-race-free, it behaves as if goroutines interleave sequentially.** A data race is two accesses to the same location, at least one a write, not ordered by happens-before. Racy programs may observe torn values or stale reads — and racy multiword values (interfaces, slices, strings) can even crash.

Synchronization edges that create happens-before:

| Event A | happens before Event B |
|---|---|
| `go f()` statement | start of `f` |
| send on a channel | the corresponding receive completes |
| close of a channel | a receive that returns because it's closed |
| receive from **unbuffered** channel | the corresponding send completes |
| k-th receive on a channel with capacity C | (k+C)-th send completes |
| `mu.Unlock()` (n-th) | `mu.Lock()` (n+1-th) returns |
| `once.Do(f)`: return of `f` | any `once.Do` returns |
| `sync/atomic` op observed by another atomic op | that op (atomics are sequentially consistent) |
| `wg.Done()` | `wg.Wait()` returns |

Note that goroutine **exit** synchronizes with nothing — you must use a channel or `WaitGroup` to observe its effects.

### The garbage collector

Go's GC is a **non-generational, non-moving, concurrent tri-color mark-and-sweep** collector tuned for low latency:

1. **Sweep termination** — brief stop-the-world (STW), enable the write barrier.
2. **Concurrent mark** — starting from roots (stacks, globals), objects move white → grey → black. Mutator goroutines keep running; the **write barrier** shades pointers they overwrite so nothing reachable is missed. Goroutines that allocate heavily are drafted into **mark assist**, which throttles them in proportion to their allocation.
3. **Mark termination** — second brief STW.
4. **Concurrent sweep** — white objects are freed lazily as spans are reused.

The GC targets 25% of `GOMAXPROCS` CPU during mark. STW pauses are typically well under a millisecond. The cost you pay is **CPU and memory headroom**, not pauses: fewer cycles need more memory (`GOGC` higher), less memory needs more cycles.

**`GOMEMLIMIT`** adds a second trigger: when total runtime memory nears the limit, the GC runs regardless of `GOGC`. The classic container recipe is `GOGC=off GOMEMLIMIT=<~90% of container limit>` for batch jobs, or keeping `GOGC=100` plus a limit as a safety net. A limit set below the live heap causes **GC thrashing**; the runtime caps GC CPU at ~50% to stay alive.

**Finalizers vs cleanups.** `runtime.SetFinalizer` resurrects the object, can't handle cycles, and only allows one per object. `runtime.AddCleanup` (1.24) runs a function with a separate argument, permits many per object, works with cycles, and never resurrects. Both are **not guaranteed to run** (e.g. at program exit), so they are a safety net for leaked resources — never a replacement for `Close`.

---

## Examples

### 1. Catching a data race

```go
package main

import "fmt"

var counter int

func main() {
	done := make(chan bool)
	go func() {
		counter++
		done <- true
	}()
	counter++ // concurrent with the goroutine's write
	<-done
	fmt.Println(counter)
}
```

`go run -race .` output (paths trimmed):

```text
==================
WARNING: DATA RACE
Read at 0x000102823670 by goroutine 7:
  main.main.func1()
      main.go:10 +0x30

Previous write at 0x000102823670 by main goroutine:
  main.main()
      main.go:13 +0xb4
==================
2
Found 1 data race(s)
exit status 66
```

Printing `2` doesn't make it correct. Fix it by moving the main goroutine's increment after `<-done` (the send happens before the receive completes), or use `sync.Mutex` / `atomic.Int64`.

### 2. GOGC trades memory for CPU

Allocate 128 MiB of short-lived garbage under different `GOGC` values:

```go
package main

import (
	"fmt"
	"os"
	"runtime"
	"runtime/debug"
)

var sink [][]byte

func churn() {
	for i := 0; i < 2000; i++ {
		b := make([]byte, 64<<10) // 64 KiB garbage
		if i%100 == 0 {
			sink = append(sink, b) // keep a little live data
		}
	}
}

func main() {
	if len(os.Args) > 1 {
		var pct int
		fmt.Sscan(os.Args[1], &pct)
		debug.SetGCPercent(pct)
	}
	churn()
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	// SetGCPercent returns the previous value: a handy way to print it.
	fmt.Printf("GOGC=%-4d NumGC=%-3d HeapAlloc=%5d KiB TotalAlloc=%6d KiB\n",
		debug.SetGCPercent(-1), m.NumGC, m.HeapAlloc/1024, m.TotalAlloc/1024)
}
```

Output for `go run . 50`, `100`, `400`:

```text
GOGC=50   NumGC=92  HeapAlloc= 2096 KiB TotalAlloc=128183 KiB
GOGC=100  NumGC=35  HeapAlloc=10609 KiB TotalAlloc=128184 KiB
GOGC=400  NumGC=9   HeapAlloc=15014 KiB TotalAlloc=128173 KiB
```

Same total allocation; 10× fewer collections at `GOGC=400`, at the cost of a bigger heap.

### 3. A memory limit instead of a percentage

```go
package main

import (
	"fmt"
	"runtime"
	"runtime/debug"
)

func main() {
	debug.SetGCPercent(-1)         // GOGC=off: no proportional trigger...
	debug.SetMemoryLimit(64 << 20) // ...collect only as we approach 64 MiB

	var keep [][]byte
	for i := 0; i < 400; i++ {
		b := make([]byte, 1<<20) // 1 MiB
		if i%10 == 0 {
			keep = append(keep, b)
		}
	}
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	fmt.Printf("allocated %d MiB total, NumGC=%d, HeapInuse=%d MiB, live kept=%d MiB\n",
		m.TotalAlloc>>20, m.NumGC, m.HeapInuse>>20, len(keep))
}
```

Output:

```text
allocated 400 MiB total, NumGC=14, HeapInuse=54 MiB, live kept=40 MiB
```

The heap stayed under the limit with only 14 cycles. Without the limit and with `GOGC=off`, it would have grown to 400 MiB.

### 4. Cleanups for leaked resources

```go
package main

import (
	"fmt"
	"runtime"
	"time"
)

type File struct {
	name string
	fd   int
}

func Open(name string) *File {
	f := &File{name: name, fd: 42}
	// The cleanup receives fd by value — it must NOT capture f itself,
	// or f would stay reachable forever.
	runtime.AddCleanup(f, func(fd int) {
		fmt.Println("cleanup: closing fd", fd)
	}, f.fd)
	return f
}

func main() {
	f := Open("data.txt")
	fmt.Println("using", f.name, "fd", f.fd)
	f = nil      // drop the last reference
	runtime.GC() // f is unreachable; its cleanup is queued
	time.Sleep(10 * time.Millisecond) // cleanups run on a separate goroutine
	fmt.Println("done")
}
```

Output:

```text
using data.txt fd 42
cleanup: closing fd 42
done
```

### 5. Seeing the GC in production

```bash
GODEBUG=gctrace=1 ./server
```

```text
gc 12 @4.105s 1%: 0.031+1.2+0.019 ms clock, 0.25+0.40/2.1/0+0.15 ms cpu, 8->9->4 MB, 9 MB goal, 0 MB stacks, 0 MB globals, 8 P
```

Read it as: cycle 12, 1% of CPU spent in GC so far, STW sweep-termination + concurrent mark + STW mark-termination wall times, heap before → after mark → live, and the next goal. In services, export `runtime/metrics` (e.g. `/gc/cycles/total:gc-cycles`, `/memory/classes/heap/objects:bytes`) instead of polling `ReadMemStats`, which briefly stops the world.

---

## Pitfalls

- **"Benign" races.** There are none in Go. A racy `bool` flag can be hoisted out of a loop by the compiler; use `atomic.Bool`.
- **Double-checked locking by hand.** Use `sync.Once`, `sync.OnceValue` (1.21), or `sync.OnceFunc` instead.
- **Cleanup/finalizer capturing its own object.** The closure keeps the object alive, so it never runs. `AddCleanup` may panic if `arg` is the pointer itself, but can't detect closures.
- **Tiny objects.** Objects under 16 bytes without pointers are batched by the tiny allocator; a cleanup attached to one may run late or never.
- **`GOMEMLIMIT` below the live heap.** The GC will spin trying to meet an impossible goal. Leave headroom and monitor `/gc/limiter/last-enabled:gc-cycle`.
- **Calling `runtime.GC()` in production code.** It blocks the caller until a full cycle completes; it's for tests and demos.

---

## See also

- [Runtime & scheduler](./01-runtime-and-scheduler) — where GC workers and `sysmon` live
- [Escape analysis & allocations](./03-escape-analysis-and-allocations) — reduce GC work by allocating less
- [Testing & benchmarks](../basics/05-testing-and-benchmarks) — running tests with `-race`

## Official reference

- [The Go Memory Model](https://go.dev/ref/mem)
- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide)
- [`runtime.AddCleanup`](https://pkg.go.dev/runtime#AddCleanup)

**Next:** [Escape Analysis & Allocations](./03-escape-analysis-and-allocations)
