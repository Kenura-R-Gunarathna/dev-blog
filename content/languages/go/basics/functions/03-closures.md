---
title: "Closures"
date: 2026-12-02
description: "How Go function literals capture variables by reference, building counters and generators, and safely using closures with goroutines."
tags: [go, basics, functions]
lang: go
topic: fundamentals
---

# Closures

A **closure** is a function literal that refers to variables declared outside its own body. Go closures capture those variables **by reference** — the closure and the enclosing scope share the same variable, and the variable lives as long as any closure still uses it (the compiler moves it to the heap if needed).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func(<i>params</i>) <i>R</i> { … <i>outerVar</i> … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>func <i>make</i>() func() <i>T</i> { <i>state</i> := …; return func() <i>T</i> { … } }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>go func(<i>v</i> <i>T</i>) { … }(<i>x</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** — any function literal that mentions a variable from an enclosing scope is a closure over it.
- **(2)** — a **factory**: each call creates a fresh `state` variable and returns a function bound to it.
- **(3)** — an immediately-invoked literal, commonly started as a goroutine. Passing `x` as an argument gives the goroutine its own copy.

---

## Explanation

- Capture is of the **variable**, not its value at creation time. If the outer code later changes the variable, the closure sees the new value (and vice versa).
- Each call to a factory function creates new local variables, so each returned closure has **independent state**.
- Since **Go 1.22**, every iteration of a `for` loop gets a **fresh loop variable**, so closures created inside a loop capture different variables per iteration. Before 1.22, all iterations shared one variable — the classic bug covered in [loop pitfalls](../loops/04-loop-pitfalls).

---

## Examples

### 1. Capture is by reference

```go
package main

import "fmt"

func main() {
	x := 1
	show := func() { fmt.Println("x =", x) }

	show()
	x = 99 // the closure sees this change
	show()

	inc := func() { x++ } // closures can write, too
	inc()
	fmt.Println("after inc:", x)
}
```

Output:

```text
x = 1
x = 99
after inc: 100
```

### 2. Counters with independent state

```go
package main

import "fmt"

func newCounter() func() int {
	count := 0
	return func() int {
		count++
		return count
	}
}

func main() {
	a := newCounter()
	b := newCounter()

	fmt.Println(a(), a(), a())
	fmt.Println(b())
}
```

Output:

```text
1 2 3
1
```

### 3. A generator: Fibonacci

```go
package main

import "fmt"

func fib() func() int {
	a, b := 0, 1
	return func() int {
		r := a
		a, b = b, a+b
		return r
	}
}

func main() {
	next := fib()
	for range 10 { // range over int: Go 1.22+
		fmt.Print(next(), " ")
	}
	fmt.Println()
}
```

Output:

```text
0 1 1 2 3 5 8 13 21 34 
```

### 4. Closures in goroutines

Each goroutine below writes to its own slot, so no locking is needed. The loop variable `i` is per-iteration (Go 1.22+), so capturing it directly is safe.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	words := []string{"go", "rust", "zig"}
	lengths := make([]int, len(words))

	var wg sync.WaitGroup
	for i, w := range words {
		wg.Add(1)
		go func() {
			defer wg.Done()
			lengths[i] = len(w) // i and w are fresh per iteration
		}()
	}
	wg.Wait()
	fmt.Println(lengths)
}
```

Output:

```text
[2 4 3]
```

---

## Notes / Pitfalls

- **Shared mutable state + goroutines = data race.** If several goroutines' closures write the *same* captured variable, protect it with a mutex or atomic — run with `go test -race` / `go run -race` to catch it.
- **Pre-1.22 modules:** loop-variable semantics follow the `go` line in `go.mod`. If it says `go 1.21` or older, closures in loops share one variable; pass it as an argument (`go func(i int){…}(i)`) or copy it (`i := i`).
- **Closures keep memory alive.** A long-lived closure that captures a large slice prevents it from being garbage collected.
- **`defer` with closures** reads variables when the deferred call *runs*, not when `defer` executes — see the next page.

---

## See also

- [Variadic and first-class functions](./02-variadic-and-first-class-functions)
- [Goroutines and WaitGroups](../concurrency/01-goroutines-and-waitgroups)
- [Loop pitfalls](../loops/04-loop-pitfalls) — the pre-1.22 loop-variable capture bug

Next: [defer, panic and recover](./04-defer-panic-and-recover)
