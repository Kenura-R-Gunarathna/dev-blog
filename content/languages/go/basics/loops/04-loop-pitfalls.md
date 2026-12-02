---
title: "Loop pitfalls"
date: 2026-12-02
description: "The classic Go loop bugs: loop variable capture before and after Go 1.22, range value copies, modifying a map while ranging, appending to the slice being ranged, and defer inside loops."
tags: [go, basics, loops]
lang: go
topic: fundamentals
---

# Loop pitfalls

Go's loops are simple, but a handful of behaviours trip up nearly everyone at least once. Most of them come from two facts: **`range` gives you copies**, and **the range expression is evaluated once**. The most notorious one — loop variable capture — was fixed by a language change in Go 1.22.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for i := …; …; … { go func() { use(i) }() }</code>
    <span class="syntax-num">(1) <span class="std-badge">fixed in Go 1.22</span></span>
  </div>
  <div class="syntax-row">
    <code>for _, v := range s { v.X = 1 }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for k := range m { delete(m, k); m[new] = … }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>for _, v := range s { s = append(s, v) }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>for … { f := open(); defer f.Close() }</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1) Capture** — closures, goroutines and `&v` used to share **one** variable across all iterations.
- **(2) Copies** — `v` is a copy; changing it doesn't change the slice.
- **(3) Map mutation** — deleting is safe; *adding* keys during a range may or may not visit them.
- **(4) Appending** — the range length is fixed up front, so the loop doesn't see appended elements (and doesn't loop forever).
- **(5) `defer`** — runs when the **function** returns, not at the end of each iteration.

---

## Explanation

**Loop variables.** <span class="std-badge">since Go 1.22</span> each iteration of `for i := …` and `for k, v := range …` creates **new** variables. Before Go 1.22, there was one variable per loop, updated in place, so every closure saw its *final* value. Which semantics you get depends on the `go` line in your **`go.mod`** (or a `//go:build go1.N` line in the file), not on the toolchain you install. Code written for older versions often contains the workaround `v := v` — it's harmless but no longer needed.

**Range copies.** The value variable is assigned with `v = s[i]` each iteration. For structs that means a full copy — modifications vanish, and large structs cost a copy each time. Index the slice (`s[i].X = 1`) or store pointers.

**Maps.** The spec guarantees that a deleted entry not yet reached won't be produced, and that an entry added during iteration *may* be produced or skipped. Concurrent map writes from another goroutine during iteration crash the program.

---

## Examples

### 1. Loop variable capture: before and after Go 1.22

The `//go:build go1.21` line forces this file to use the old language semantics, even on a new toolchain.

```go
//go:build go1.21

package main

import "fmt"

func main() {
	var prints []func()
	var ptrs []*int
	for i := 0; i < 3; i++ {
		prints = append(prints, func() { fmt.Print(i, " ") })
		ptrs = append(ptrs, &i)
	}
	for _, p := range prints {
		p()
	}
	fmt.Println()
	for _, p := range ptrs {
		fmt.Print(*p, " ")
	}
	fmt.Println()
}
```

Output:

```text
3 3 3 
3 3 3 
```

Remove the build line (with `go 1.22` or later in `go.mod`) and the same code prints what you'd expect:

```text
0 1 2 
0 1 2 
```

### 2. Range gives copies

```go
package main

import "fmt"

type Item struct {
	Name  string
	Price int
}

func main() {
	items := []Item{{"pen", 2}, {"book", 10}}

	for _, it := range items {
		it.Price *= 2 // modifies the copy only
	}
	fmt.Println(items)

	for i := range items {
		items[i].Price *= 2 // modifies the slice element
	}
	fmt.Println(items)
}
```

Output:

```text
[{pen 2} {book 10}]
[{pen 4} {book 20}]
```

### 3. Modifying a map while ranging

Deleting during iteration is safe and a common way to filter in place:

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	ages := map[string]int{"ada": 36, "bob": 17, "cy": 15, "dee": 41}
	for name, age := range ages {
		if age < 18 {
			delete(ages, name)
		}
	}
	fmt.Println(slices.Sorted(maps.Keys(ages)))

	// Even simpler since Go 1.21:
	scores := map[string]int{"a": 1, "b": 5, "c": 9}
	maps.DeleteFunc(scores, func(_ string, v int) bool { return v < 5 })
	fmt.Println(scores)
}
```

Output:

```text
[ada dee]
map[b:5 c:9]
```

Adding keys while ranging is **non-deterministic** — the new keys may or may not be visited. Collect them in a separate map and merge afterwards.

### 4. Appending to the slice being ranged

```go
package main

import "fmt"

func main() {
	s := []int{1, 2, 3}
	for _, v := range s { // len(s) evaluated once: 3 iterations
		s = append(s, v*10)
	}
	fmt.Println(s)

	// A three-clause loop re-checks len(s) every time:
	q := []int{1}
	for i := 0; i < len(q) && len(q) < 5; i++ {
		q = append(q, q[i]+1)
	}
	fmt.Println(q)
}
```

Output:

```text
[1 2 3 10 20 30]
[1 2 3 4 5]
```

### 5. `defer` inside a loop

```go
package main

import "fmt"

func main() {
	for i := range 3 {
		defer fmt.Println("deferred", i) // all run when main returns
		fmt.Println("iteration", i)
	}

	// Fix: wrap the body in a function so defer runs per iteration.
	for i := range 2 {
		func() {
			defer fmt.Println("  cleanup", i)
			fmt.Println("  work", i)
		}()
	}
}
```

Output:

```text
iteration 0
iteration 1
iteration 2
  work 0
  cleanup 0
  work 1
  cleanup 1
deferred 2
deferred 1
deferred 0
```

With files or locks, the first form keeps every handle open until the function returns — easy to exhaust file descriptors in a long loop.

---

## Notes / Pitfalls

- **Check your `go.mod`:** a module declaring `go 1.21` or older still gets shared loop variables, even when built with Go 1.23+.
- **`for i, v := range arr`** over an *array* (not a slice) copies the whole array before looping; later writes to `arr` aren't seen by `v`.
- **Taking `&v` in a range** gives the address of the per-iteration copy, not of the slice element — use `&s[i]` to point into the slice.
- **Removing elements from a slice while ranging** skips elements. Use `slices.DeleteFunc` or build a new slice.
- **Goroutines in a loop** still need synchronisation (`sync.WaitGroup`, `errgroup`) — Go 1.22 only fixed *which* variable they see.

---

## See also

- [`range`](./02-range)
- [break, continue, labels & goto](./03-break-continue-labels-and-goto)
- [Pointers](../variables-and-types/04-pointers) — pointers to loop variables
- [Go 1.22 loop variable change](https://go.dev/blog/loopvar-preview)

Next: [Functions & multiple returns](../functions/01-functions-and-multiple-returns)
