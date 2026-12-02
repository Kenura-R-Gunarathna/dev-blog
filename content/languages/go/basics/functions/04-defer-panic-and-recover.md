---
title: "defer, panic and recover"
date: 2026-12-02
description: "Scheduling cleanup with defer, how deferred calls are ordered and when their arguments are evaluated, and using panic and recover correctly."
tags: [go, basics, functions]
lang: go
topic: fundamentals
---

# `defer`, `panic` and `recover`

`defer` schedules a function call to run **when the surrounding function returns** — however it returns: normally, early, or by panicking. It is Go's tool for cleanup (closing files, unlocking mutexes). `panic` aborts normal execution and unwinds the stack, running deferred calls as it goes; `recover`, called inside a deferred function, stops the unwinding.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>defer <i>f</i>(<i>args</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>defer func() { … }()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>panic(<i>v</i> any)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>defer func() { if r := recover(); r != nil { … } }()</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — defers a call. The function value and its **arguments are evaluated immediately**; only the call is postponed.
- **(2)** — defers a closure. Variables it reads are looked up **when it runs**, so it sees their final values.
- **(3)** — starts panicking with any value (usually a string or an `error`).
- **(4)** — the recover idiom. `recover()` returns the panic value, or `nil` if the goroutine isn't panicking.

---

## Explanation

1. Each `defer` pushes a call onto the function's defer stack.
2. When the function returns, deferred calls run in **LIFO** order (last deferred, first run).
3. Deferred calls run **after** the result values are set, so a deferred closure can read and modify **named results**.
4. On `panic`, the current function stops, its deferred calls run, then its caller's, and so on up the goroutine's stack. If nothing recovers, the program crashes with the panic value and a stack trace.
5. `recover` only works when called **directly** by a deferred function. Called anywhere else, it returns `nil`.

---

## Examples

### 1. LIFO order and argument evaluation time

```go
package main

import "fmt"

func main() {
	for i := range 3 {
		defer fmt.Println("deferred", i)
	}

	x := 1
	defer fmt.Println("arg evaluated at defer time:", x)
	defer func() { fmt.Println("closure sees final value:", x) }()
	x = 2

	fmt.Println("end of main")
}
```

Output:

```text
end of main
closure sees final value: 2
arg evaluated at defer time: 1
deferred 2
deferred 1
deferred 0
```

### 2. `defer` for cleanup right after acquiring

Put the `defer` on the line after a successful acquire, so every return path releases the resource.

```go
package main

import (
	"fmt"
	"os"
	"path/filepath"
)

func writeNote(path, text string) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close() // runs on every return below

	if _, err := f.WriteString(text); err != nil {
		return err
	}
	fmt.Println("wrote", len(text), "bytes")
	return nil
}

func main() {
	path := filepath.Join(os.TempDir(), "note.txt")
	defer os.Remove(path)

	if err := writeNote(path, "hello defer\n"); err != nil {
		fmt.Println("error:", err)
	}
}
```

Output:

```text
wrote 12 bytes
```

### 3. Turning a panic into an error with `recover`

The deferred closure assigns to the **named result** `err`, so the caller gets an ordinary error instead of a crash.

```go
package main

import "fmt"

func safeIndex(xs []int, i int) (v int, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("recovered: %v", r)
		}
	}()
	return xs[i], nil
}

func main() {
	xs := []int{10, 20, 30}
	fmt.Println(safeIndex(xs, 1))
	fmt.Println(safeIndex(xs, 5))
}
```

Output:

```text
20 <nil>
0 recovered: runtime error: index out of range [5] with length 3
```

### 4. An unrecovered panic

Deferred calls still run before the program dies:

```go
package main

import "fmt"

func main() {
	defer fmt.Println("cleanup still runs")
	panic("something impossible happened")
}
```

Output (exit status 2, stack trace trimmed):

```text
cleanup still runs
panic: something impossible happened

goroutine 1 [running]:
main.main()
	...
```

---

## Notes / Pitfalls

- **When to panic:** only for programmer errors and truly impossible states (a broken invariant, a `Must…` helper during init like `regexp.MustCompile`). For anything a caller could reasonably handle — bad input, missing files, network failures — **return an `error`**.
- **Don't `defer` in a long loop.** Deferred calls run when the *function* returns, not at the end of each iteration. Move the loop body into its own function.
- **Ignored `Close` errors:** `defer f.Close()` discards the error. For files you *write*, check it: `defer func() { err = errors.Join(err, f.Close()) }()`.
- **`recover` doesn't cross goroutines.** A panic in a goroutine you started crashes the whole program unless *that goroutine* recovers it.
- **`os.Exit` skips deferred calls**, and so does `log.Fatal`.

---

## See also

- [Functions and multiple returns](./01-functions-and-multiple-returns) — named results
- [Closures](./03-closures) — why a deferred closure sees updated variables
- [Error handling](../06-error-handling) — errors vs panics in practice

Next: [Methods and receivers](./05-methods-and-receivers)
