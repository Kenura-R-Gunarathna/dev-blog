---
title: "Runtime & Scheduler"
date: 2026-12-02
description: "How the Go runtime multiplexes goroutines onto OS threads: the G/M/P model, preemption, GOMAXPROCS, blocking syscalls, and growable goroutine stacks."
tags: [go, advanced, runtime]
lang: go
topic: advanced
---

# Runtime & Scheduler

Every Go binary ships with a runtime that schedules goroutines onto OS threads, grows their stacks, and runs the garbage collector. You never call the scheduler directly, but knowing how it works explains why a million goroutines are cheap, why `GOMAXPROCS` matters in containers, and why a blocking syscall doesn't freeze your program.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>runtime.GOMAXPROCS(<i>n</i>) int</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>runtime.NumGoroutine() int</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>runtime.Gosched()</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>runtime.LockOSThread() / runtime.UnlockOSThread()</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>GOMAXPROCS=<i>n</i> GODEBUG=schedtrace=<i>ms</i> ./app</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Sets the number of **P**s (logical processors) and returns the previous value. `n < 1` only queries.
2. Number of goroutines that currently exist (running, runnable, or blocked).
3. Yields the current P so other runnable goroutines can run. Rarely needed since async preemption.
4. Wires the calling goroutine to its current OS thread — needed for thread-local C libraries, OpenGL, or `setns` on Linux.
5. Environment overrides: fix the P count, or print a scheduler summary every `ms` milliseconds.

---

## Explanation

The scheduler juggles three kinds of objects:

| Object | What it is | Count |
|---|---|---|
| **G** (goroutine) | A function plus its stack, program counter, and status | Thousands to millions |
| **M** (machine) | An OS thread that executes code | Grows as needed (limit 10 000, `debug.SetMaxThreads`) |
| **P** (processor) | A scheduling context with a **local run queue** of Gs and an mcache for allocation | Exactly `GOMAXPROCS` |

An M must hold a P to run Go code. So `GOMAXPROCS` caps **parallelism** of Go code, not the number of threads.

```mermaid
flowchart LR
  GRQ["Global run queue"] --> P1
  subgraph P1["P0"]
    LRQ1["local queue: G3 G4"]
  end
  subgraph P2["P1"]
    LRQ2["local queue: G5"]
  end
  P1 --> M1["M0 running G1"]
  P2 --> M2["M1 running G2"]
  M3["M2 blocked in syscall, no P"]
```

**Scheduling loop.** When a G blocks or finishes, its M picks the next G: from the P's local queue (with a one-slot `runnext` fast path for freshly spawned goroutines), occasionally from the global queue (every 61st tick, for fairness), from the network poller, or by **stealing** half the queue of another P. Idle Ms "spin" briefly looking for work before parking.

**Preemption.** Since Go 1.14 the runtime uses **asynchronous preemption**: the `sysmon` background thread notices a G running for more than ~10 ms and sends the thread a signal (`SIGURG` on Unix), forcing a switch at the next safe point. Before that, tight loops without function calls could starve other goroutines and stall GC.

**Blocking syscalls.** Network I/O goes through the **netpoller** (epoll/kqueue/IOCP), so the G parks and the M stays free. A truly blocking syscall (file read, cgo call, raw `syscall.Read`) instead takes the M into the kernel. `sysmon` notices and **hands the P off** to another M (spawning one if needed), so other goroutines keep running. When the syscall returns, the G tries to reacquire a P or goes back on a run queue.

**Goroutine stacks.** A new goroutine starts with a small stack (2 KiB minimum; since Go 1.19 the runtime picks a starting size from the average observed usage). Each function prologue checks the stack bound; on overflow the runtime allocates a stack **twice as large and copies** the old one, adjusting pointers. Stacks shrink during GC when less than a quarter is used. The maximum is 1 GB on 64-bit (`debug.SetMaxStack`).

**GOMAXPROCS in containers.** It defaults to the number of usable CPUs. Before Go 1.25 that meant the **host's** CPU count, ignoring a cgroup CPU limit — a pod limited to 2 CPUs on a 64-core node got `GOMAXPROCS=64` and suffered CFS throttling. <span class="std-badge">since Go 1.25</span> the runtime reads the cgroup CPU limit on Linux and periodically updates `GOMAXPROCS` if it changes. On older versions, set it explicitly or use `go.uber.org/automaxprocs`.

---

## Examples

### 1. Inspecting and changing GOMAXPROCS

```go
package main

import (
	"fmt"
	"runtime"
)

func main() {
	fmt.Println("NumCPU:     ", runtime.NumCPU())
	fmt.Println("GOMAXPROCS: ", runtime.GOMAXPROCS(0)) // 0 = query only
	prev := runtime.GOMAXPROCS(2)
	fmt.Println("previous:   ", prev, "now:", runtime.GOMAXPROCS(0))
	fmt.Println("goroutines: ", runtime.NumGoroutine())
}
```

Output (8-core laptop):

```text
NumCPU:      8
GOMAXPROCS:  8
previous:    8 now: 2
goroutines:  1
```

### 2. Asynchronous preemption rescues a spinning goroutine

With a single P, a goroutine stuck in `for {}` would have blocked `main` forever before Go 1.14.

```go
package main

import (
	"fmt"
	"runtime"
	"time"
)

func main() {
	runtime.GOMAXPROCS(1) // only one goroutine runs Go code at a time

	go func() {
		for { // tight loop with no function calls
		}
	}()

	time.Sleep(50 * time.Millisecond)
	fmt.Println("main still gets scheduled")
}
```

Output:

```text
main still gets scheduled
```

### 3. Cheap goroutines and growable stacks

```go
package main

import (
	"fmt"
	"runtime"
	"sync"
)

func depth(n int) int {
	var pad [128]byte // make each frame bigger
	_ = pad
	if n == 0 {
		return 0
	}
	return depth(n-1) + 1
}

func main() {
	var before, after runtime.MemStats
	runtime.ReadMemStats(&before)

	const n = 100_000
	var wg sync.WaitGroup
	release := make(chan struct{})
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-release
		}()
	}
	runtime.ReadMemStats(&after)
	used := after.StackInuse - before.StackInuse
	fmt.Printf("%d parked goroutines use ~%d KiB of stack (~%d bytes each)\n",
		n, used/1024, used/n)
	close(release)
	wg.Wait()

	// One goroutine can recurse deeply: its stack grows by copying.
	fmt.Println("recursion depth reached:", depth(1_000_000))
}
```

Output:

```text
100000 parked goroutines use ~200224 KiB of stack (~2050 bytes each)
recursion depth reached: 1000000
```

About 2 KiB per goroutine, versus the 1–8 MiB default for an OS thread. The million-deep recursion needed hundreds of MiB of stack, which the runtime grew transparently.

### 4. Blocking syscalls create extra threads

Raw `syscall.Read` on a pipe bypasses the netpoller, so each blocked goroutine pins an M. The scheduler spawns more Ms so the Ps stay busy.

```go
package main

import (
	"fmt"
	"runtime/pprof"
	"sync"
	"syscall"
	"time"
)

func main() {
	threads := pprof.Lookup("threadcreate")
	fmt.Println("threads at start:", threads.Count())

	var wg sync.WaitGroup
	var writers []int
	for range 20 {
		var p [2]int
		if err := syscall.Pipe(p[:]); err != nil {
			panic(err)
		}
		writers = append(writers, p[1])
		wg.Add(1)
		go func(fd int) {
			defer wg.Done()
			buf := make([]byte, 1)
			syscall.Read(fd, buf) // blocks the thread, not just the goroutine
		}(p[0])
	}

	time.Sleep(100 * time.Millisecond)
	fmt.Println("threads while blocked:", threads.Count())

	for _, fd := range writers {
		syscall.Write(fd, []byte{1})
	}
	wg.Wait()
}
```

Output (macOS):

```text
threads at start: 5
threads while blocked: 23
```

Swap the pipes for TCP connections and the thread count stays flat — the netpoller parks goroutines without holding a thread.

### 5. Watching the scheduler with `schedtrace`

```bash
GODEBUG=schedtrace=1000 ./server
```

```text
SCHED 1004ms: gomaxprocs=8 idleprocs=5 threads=13 spinningthreads=1 needspinning=0 idlethreads=7 runqueue=0 [1 0 0 0 0 0 0 0] ...
```

`runqueue` is the global queue; the bracketed list is each P's local queue length. Persistently long queues mean you are CPU-bound; many `threads` with idle Ps suggests blocking syscalls or cgo. For deeper analysis use the [execution tracer](./04-profiling-pprof-and-trace).

---

## Pitfalls

- **Old Go in containers.** Before 1.25, `GOMAXPROCS` ignores cgroup CPU quotas, causing throttling and tail-latency spikes. Set it from the limit, or upgrade.
- **Raising `GOMAXPROCS` doesn't add I/O capacity.** Goroutines blocked on network I/O don't hold a P. More Ps only help CPU-bound work.
- **Thread explosion.** Thousands of goroutines in blocking cgo calls or file syscalls each hold an M. The program crashes at 10 000 threads — bound concurrency with a [semaphore](./05-concurrency-patterns).
- **`LockOSThread` without unlock.** If a goroutine exits while locked, its thread is terminated rather than reused. That's intentional for tainted thread state, but costly if accidental.
- **Relying on scheduling order.** There is no fairness guarantee between goroutines; use channels or [sync primitives](./02-memory-model-and-garbage-collector) for ordering.
- **Leaked goroutines.** A goroutine blocked forever on a channel holds its stack and everything it references. Watch `runtime.NumGoroutine()` or the goroutine profile.

---

## See also

- [Functions, structs & interfaces](../basics/04-functions-structs-and-interfaces) — goroutine and closure basics
- [Memory model & GC](./02-memory-model-and-garbage-collector) — what synchronization guarantees across goroutines
- [Profiling with pprof & trace](./04-profiling-pprof-and-trace) — observing the scheduler in real programs

## Official reference

- [`runtime` package](https://pkg.go.dev/runtime)
- [Go 1.14 release notes: asynchronous preemption](https://go.dev/doc/go1.14#runtime)
- [Go 1.25 release notes: container-aware GOMAXPROCS](https://go.dev/doc/go1.25#container-aware-gomaxprocs)

**Next:** [Memory Model & Garbage Collector](./02-memory-model-and-garbage-collector)
