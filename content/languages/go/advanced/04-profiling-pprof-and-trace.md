---
title: "Profiling: pprof & trace"
date: 2026-12-02
description: "Finding CPU, memory, blocking, and lock hotspots with pprof, understanding latency with the execution tracer, and feeding profiles back into the compiler with PGO."
tags: [go, advanced, profiling]
lang: go
topic: advanced
---

# Profiling: pprof & trace

Go ships production-grade profilers in the standard library. **pprof** answers "where is time or memory going?" by sampling stacks; the **execution tracer** answers "what was every goroutine doing, and when?" Since Go 1.21, CPU profiles also feed **profile-guided optimization (PGO)**, making the compiler optimize the code paths you actually run.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>import _ "net/http/pprof"</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>go test -bench=. -cpuprofile=cpu.out -memprofile=mem.out -blockprofile=block.out -mutexprofile=mutex.out</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>go tool pprof [-http=:8080 | -top | -list <i>regex</i>] [<i>binary</i>] <i>profile</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>go test -trace=trace.out / go tool trace trace.out</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>go build -pgo=auto</code>
    <span class="syntax-num">(5)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
</div>

1. Registers `/debug/pprof/*` handlers on `http.DefaultServeMux`.
2. Profile a benchmark (or test). Each flag writes one profile file.
3. Analyze a profile: interactive shell, web UI with flame graphs, or one-shot text reports. Accepts URLs too.
4. Record and view an execution trace.
5. The default: use `default.pgo` in the main package directory if present.

---

## Explanation

| Profile | What it samples | How to enable |
|---|---|---|
| **cpu** | Stacks every 10 ms of CPU time (100 Hz) | `pprof.StartCPUProfile`, `/debug/pprof/profile?seconds=30` |
| **heap** | Allocations, ~1 per 512 KiB allocated (`runtime.MemProfileRate`) | Always on; `/debug/pprof/heap` |
| **allocs** | Same data as heap, defaulting to `alloc_space` view | `/debug/pprof/allocs` |
| **goroutine** | Current stacks of all goroutines | `/debug/pprof/goroutine?debug=2` |
| **block** | Time goroutines spend blocked on channels, `select`, `sync.Cond`, mutexes | `runtime.SetBlockProfileRate(n)` — off by default |
| **mutex** | Contention: time waiters spent waiting, attributed to the **unlocker** | `runtime.SetMutexProfileFraction(n)` — off by default |
| **threadcreate** | Stacks that created OS threads | Always on |

**Heap sample indexes.** A heap profile carries four views: `inuse_space` / `inuse_objects` (live memory at the last GC — find leaks) and `alloc_space` / `alloc_objects` (everything allocated since start — find GC pressure). Switch with `-sample_index=alloc_space`.

**Reading pprof.** `flat` is time spent in the function itself; `cum` includes its callees. Start with `-top` sorted by flat for hot leaf functions, then `-list Func` for annotated source, and the web UI (`-http=:8080`) for flame graphs and the call graph.

**The execution tracer** records scheduler events (goroutine create/block/unblock, syscalls, GC phases, proc start/stop) with nanosecond timestamps. It reveals what profiles hide: latency from poor parallelism, goroutines waiting for a P, GC assist stealing time, or a single slow request. Since Go 1.21/1.22 overhead dropped to ~1–2%, making it usable in production; `runtime/trace.FlightRecorder` <span class="std-badge">since Go 1.25</span> keeps the last few seconds in memory so you can snapshot a trace **after** something goes wrong.

**PGO.** Collect a representative CPU profile from production, save it as `default.pgo` next to `main.go`, and commit it. The compiler then inlines hot calls more aggressively and devirtualizes hot interface calls — typically 2–14% CPU savings. Profiles stay valid across code changes; refresh them periodically.

---

## Examples

### 1. Profiling a live server

```go
package main

import (
	"log"
	"net/http"
	_ "net/http/pprof" // side effect: registers /debug/pprof/
	"runtime"
)

func main() {
	runtime.SetBlockProfileRate(1_000_000)  // sample blocking events ≥ 1 ms
	runtime.SetMutexProfileFraction(100)     // sample 1 in 100 contention events

	// Serve pprof on a private port, never on the public listener.
	go func() { log.Println(http.ListenAndServe("localhost:6060", nil)) }()

	appMux := http.NewServeMux()
	appMux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("ok"))
	})
	log.Fatal(http.ListenAndServe(":8080", appMux))
}
```

Then, from your machine:

```bash
go tool pprof -http=:9090 http://localhost:6060/debug/pprof/profile?seconds=30
go tool pprof http://localhost:6060/debug/pprof/heap
curl -s 'http://localhost:6060/debug/pprof/goroutine?debug=2' | less   # leak hunting
curl -o trace.out 'http://localhost:6060/debug/pprof/trace?seconds=5'
```

### 2. CPU and memory profiles from a benchmark

```go
// fib.go
func Fib(n int) int {
	if n < 2 {
		return n
	}
	return Fib(n-1) + Fib(n-2)
}

func Report(n int) string {
	var parts []string
	for i := range n {
		parts = append(parts, fmt.Sprintf("fib(%d)=%d", i, Fib(i)))
	}
	return strings.Join(parts, ",")
}

// fib_test.go
func BenchmarkReport(b *testing.B) {
	for b.Loop() {
		Report(25)
	}
}
```

```bash
go test -bench=Report -benchmem -cpuprofile=cpu.out -memprofile=mem.out
go tool pprof -top -nodecount=3 cpu.out
```

```text
Type: cpu
Duration: 1.41s, Total samples = 1.10s (77.77%)
Showing top 3 nodes out of 59
      flat  flat%   sum%        cum   cum%
     0.59s 53.64% 53.64%      0.59s 53.64%  example.com/adv/p04.Fib
     0.35s 31.82% 85.45%      0.35s 31.82%  runtime.madvise
     0.05s  4.55% 90.00%      0.05s  4.55%  runtime.pthread_cond_signal
```

`Fib` dominates CPU — the exponential recursion is the real problem, not `Sprintf`. Now the memory view, line by line:

```bash
go tool pprof -sample_index=alloc_space -list 'Report' mem.out
```

```text
ROUTINE ======================== example.com/adv/p04.Report in .../fib.go
       4MB     5.50MB (flat, cum) 51.52% of Total
         .          .     15:func Report(n int) string {
         .          .     16:	var parts []string
         .          .     17:	for i := range n {
       4MB     4.50MB     18:		parts = append(parts, fmt.Sprintf("fib(%d)=%d", i, Fib(i)))
         .          .     19:	}
         .        1MB     20:	return strings.Join(parts, ",")
         .          .     21:}
```

Line 18 is where allocation happens: the growing `parts` slice plus every `Sprintf`. Preallocating `parts` and using `strconv.AppendInt` into one buffer would remove most of it (see [escape analysis](./03-escape-analysis-and-allocations)).

### 3. Comparing before and after

```bash
go test -bench=Report -count=10 -cpuprofile=old.out > old.txt
# ...optimize...
go test -bench=Report -count=10 > new.txt
benchstat old.txt new.txt            # golang.org/x/perf/cmd/benchstat
go tool pprof -diff_base=old.out new_cpu.out
```

`benchstat` reports deltas with confidence intervals, so you don't ship noise as a win.

### 4. Finding contention with block and mutex profiles

```bash
go test -bench=Cache -blockprofile=block.out -mutexprofile=mutex.out
go tool pprof -top mutex.out
```

With `Cache.Set` doing a little work under a single `sync.Mutex`, hammered by `b.RunParallel`:

```text
      flat  flat%   sum%        cum   cum%
 3919.93ms 83.88% 83.88%  4159.09ms 89.00%  sync.(*Mutex).Unlock
  752.28ms 16.10%   100%   752.28ms 16.10%  runtime.unlock (inline)
         0     0%   100%  4374.98ms 93.61%  example.com/adv/cache.(*Cache).Set
         0     0%   100%  4374.98ms 93.61%  example.com/adv/cache.BenchmarkCache.func1
```

The mutex profile blames the code holding the lock (here `Cache.Set`), which is where to shorten the critical section or shard the lock.

### 5. Execution trace with annotated regions

```go
import "runtime/trace"

func handle(ctx context.Context, req Request) {
	ctx, task := trace.NewTask(ctx, "handleRequest")
	defer task.End()

	trace.WithRegion(ctx, "decode", func() { decode(req) })
	trace.WithRegion(ctx, "query", func() { query(ctx, req) })
	trace.Log(ctx, "userID", req.UserID)
}
```

```bash
go test -run=TestHandle -trace=trace.out
go tool trace trace.out   # opens a browser UI
```

The UI shows per-P timelines, goroutine analysis, and "User-defined tasks" with a latency histogram for each `NewTask` name — click a slow one to see exactly where it waited.

### 6. Enabling PGO

```bash
curl -o cmd/server/default.pgo 'http://prod-host:6060/debug/pprof/profile?seconds=60'
go build ./cmd/server          # -pgo=auto picks up default.pgo
go version -m server | grep pgo
```

```text
	build	-pgo=/src/app/cmd/server/default.pgo
```

---

## Pitfalls

- **Profiling a non-representative workload.** A CPU profile of an idle server shows `runtime.madvise` and the scheduler. Profile under real or replayed load.
- **Exposing pprof publicly.** `/debug/pprof` leaks source paths and lets anyone burn your CPU. Bind it to localhost or an admin port behind auth.
- **Benchmarks without `-count`.** One run is noise; use `-count=10` and `benchstat`.
- **Confusing `inuse` and `alloc`.** A leak shows in `inuse_space`; GC pressure shows in `alloc_space`. The default for `heap` is `inuse_space`.
- **Leaving block profiling at rate 1 in production.** It records every blocking event and is expensive; use a threshold like 1 ms.
- **Expecting profiles to show off-CPU time.** CPU profiles only see running code. Waiting on I/O or locks appears in block/mutex profiles or the tracer.
- **PGO from a benchmark.** A micro-benchmark profile optimizes the wrong paths; use production profiles.

---

## See also

- [Runtime & scheduler](./01-runtime-and-scheduler) — what the tracer's P and M lanes mean
- [Escape analysis & allocations](./03-escape-analysis-and-allocations) — fixing what the heap profile finds
- [Testing & benchmarks](../basics/05-testing-and-benchmarks) — writing the benchmarks you profile

## Official reference

- [Diagnostics](https://go.dev/doc/diagnostics)
- [`net/http/pprof`](https://pkg.go.dev/net/http/pprof) and [`runtime/trace`](https://pkg.go.dev/runtime/trace)
- [Profile-guided optimization](https://go.dev/doc/pgo)

**Next:** [Concurrency Patterns](./05-concurrency-patterns)
