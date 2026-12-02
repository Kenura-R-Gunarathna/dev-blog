---
title: "Channels and select"
date: 2026-12-02
description: "Sending values between goroutines with unbuffered and buffered channels, closing and ranging over channels, and multiplexing with select, timeouts, default, and nil channels."
tags: [go, basics, concurrency]
lang: go
topic: fundamentals
---

# Channels and `select`

A **channel** is a typed pipe that goroutines use to send values to each other — and to synchronize, because a send or receive can block until the other side is ready. **`select`** waits on several channel operations at once and runs whichever is ready first, which is how Go expresses timeouts, cancellation and fan-in.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ch</i> := make(chan <i>T</i>)  ·  make(chan <i>T</i>, <i>n</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ch</i> &lt;- <i>v</i>  ·  <i>v</i> := &lt;-<i>ch</i>  ·  <i>v</i>, <i>ok</i> := &lt;-<i>ch</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>close(<i>ch</i>)  ·  for <i>v</i> := range <i>ch</i> { … }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>select { case <i>v</i> := &lt;-<i>a</i>: … case <i>b</i> &lt;- <i>x</i>: … case &lt;-time.After(<i>d</i>): … default: … }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>func <i>f</i>(in &lt;-chan <i>T</i>, out chan&lt;- <i>T</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — an **unbuffered** channel (send blocks until a receiver takes it) or a **buffered** one with capacity `n` (send blocks only when the buffer is full).
- **(2)** — send, receive, and the comma-ok receive: `ok` is `false` once the channel is closed **and** drained.
- **(3)** — the sender closes to say "no more values"; `range` receives until the channel is closed and empty.
- **(4)** — `select` blocks until one case can proceed (picking randomly if several can). With `default`, it never blocks.
- **(5)** — **directional** channel types: receive-only and send-only. The compiler enforces correct use.

---

## Explanation

| Operation | `nil` channel | open channel | closed channel |
|---|---|---|---|
| send | blocks forever | blocks until received / buffer space | **panic** |
| receive | blocks forever | blocks until a value arrives | zero value, `ok == false` |
| `close` | **panic** | closes | **panic** |

- **Only the sender closes**, and only when receivers need to know the stream ended. Channels don't need closing to be garbage collected.
- A `nil` channel in a `select` case is never ready — set a channel variable to `nil` to **disable** that case.

---

## Examples

### 1. Unbuffered vs buffered

```go
package main

import "fmt"

func main() {
	done := make(chan string) // unbuffered: a hand-off
	go func() { done <- "work finished" }()
	fmt.Println(<-done) // blocks until the goroutine sends

	queue := make(chan int, 3) // buffered: no receiver needed yet
	queue <- 1
	queue <- 2
	fmt.Println("len", len(queue), "cap", cap(queue))
	fmt.Println(<-queue, <-queue)
}
```

Output:

```text
work finished
len 2 cap 3
1 2
```

### 2. Pipeline with `close` and `range`

```go
package main

import "fmt"

func generate(n int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out) // signal "no more values"
		for i := 1; i <= n; i++ {
			out <- i
		}
	}()
	return out
}

func square(in <-chan int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for v := range in { // ends when in is closed
			out <- v * v
		}
	}()
	return out
}

func main() {
	for v := range square(generate(5)) {
		fmt.Print(v, " ")
	}
	fmt.Println()

	ch := make(chan int, 1)
	close(ch)
	v, ok := <-ch
	fmt.Println(v, ok)
}
```

Output:

```text
1 4 9 16 25 
0 false
```

### 3. Timeouts and non-blocking operations

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	slow := make(chan string)
	go func() {
		time.Sleep(200 * time.Millisecond)
		slow <- "slow result"
	}()

	select {
	case r := <-slow:
		fmt.Println(r)
	case <-time.After(50 * time.Millisecond):
		fmt.Println("timed out")
	}

	msgs := make(chan string, 1)
	select {
	case m := <-msgs:
		fmt.Println("got", m)
	default:
		fmt.Println("no message ready") // doesn't block
	}
}
```

Output:

```text
timed out
no message ready
```

### 4. Merging two channels, disabling finished ones with `nil`

```go
package main

import (
	"fmt"
	"slices"
)

func produce(vals ...string) <-chan string {
	ch := make(chan string)
	go func() {
		defer close(ch)
		for _, v := range vals {
			ch <- v
		}
	}()
	return ch
}

func main() {
	a, b := produce("a1", "a2"), produce("b1", "b2", "b3")
	var got []string
	for a != nil || b != nil {
		select {
		case v, ok := <-a:
			if !ok {
				a = nil // closed: never select this case again
				continue
			}
			got = append(got, v)
		case v, ok := <-b:
			if !ok {
				b = nil
				continue
			}
			got = append(got, v)
		}
	}
	slices.Sort(got) // arrival order varies between runs
	fmt.Println(got)
}
```

Output:

```text
[a1 a2 b1 b2 b3]
```

### 5. Deadlock

```go
package main

func main() {
	ch := make(chan int)
	ch <- 1 // no receiver will ever come
}
```

Output (trimmed):

```text
fatal error: all goroutines are asleep - deadlock!

goroutine 1 [chan send]:
main.main()
	...
```

---

## Notes / Pitfalls

- **Sending on a closed channel panics.** With several senders, coordinate with a `WaitGroup` and close from one place after all senders finish.
- **`time.After` in a hot loop** creates a timer every iteration. Since Go 1.23, unreferenced timers are garbage collected promptly, but a reusable `time.NewTimer` or a context deadline is still clearer.
- **Buffered channels aren't queues for correctness.** Don't size a buffer to "avoid deadlock" — fix the design.
- **Prefer a mutex for shared state** and channels for passing ownership or signalling. "Share memory by communicating" isn't "never use a lock".

---

## See also

- [Goroutines and WaitGroups](./01-goroutines-and-waitgroups)
- [Context and cancellation](./04-context-and-cancellation) — `ctx.Done()` in `select`
- [Mutexes and sync](./03-mutexes-and-sync)

Next: [Mutexes and sync](./03-mutexes-and-sync)
