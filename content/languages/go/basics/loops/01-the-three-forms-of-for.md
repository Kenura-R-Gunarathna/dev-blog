---
title: "The three forms of for"
date: 2026-12-02
description: "Go's only loop keyword: the C-style three-clause for, the condition-only 'while' form, and the infinite loop, with break and continue."
tags: [go, basics, loops]
lang: go
topic: fundamentals
---

# The three forms of `for`

Go has exactly **one** loop keyword: `for`. By dropping clauses it covers everything `while`, `do-while` and `for(;;)` do in other languages. A fourth form, `for … range`, iterates over collections and is covered on the [next page](./02-range).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for <i>init</i>; <i>condition</i>; <i>post</i> { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for <i>condition</i> { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for { <i>body</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1) Three-clause** — `init` is a simple statement run once (usually `i := 0`); `condition` is checked before each iteration; `post` runs after each iteration (usually `i++`). Any clause may be empty, but the semicolons stay: `for ; i < n; { }` — though `gofmt` rewrites that to form (2).
- **(2) Condition-only** — Go's `while` loop.
- **(3) Infinite** — runs until `break`, `return`, `os.Exit` or a panic.
- No parentheses around the clauses; the **braces are mandatory** and `{` must be on the same line.

---

## Explanation

For the three-clause form:

1. Run `init` once. Variables declared here are scoped to the loop.
2. Evaluate `condition`; if `false`, leave the loop.
3. Run the body.
4. Run `post`, then go back to step 2.

`continue` jumps to step 4 (so the `post` statement still runs); `break` exits immediately.

<span class="std-badge">since Go 1.22</span> each iteration of a three-clause loop gets a **fresh copy** of the variables declared in `init`; the copy is initialised from the previous iteration's value before `post` runs. This only matters if you capture the variable in a closure or take its address — see [Loop pitfalls](./04-loop-pitfalls).

There is no `do-while`: use an infinite loop with the exit check at the bottom (example 4).

---

## Examples

### 1. Counting with the three-clause form

```go
package main

import "fmt"

func main() {
	for i := 0; i < 5; i++ {
		fmt.Print(i, " ")
	}
	fmt.Println()

	for i := 10; i > 0; i -= 3 {
		fmt.Print(i, " ")
	}
	fmt.Println()

	// Two variables: use parallel assignment in init and post
	for lo, hi := 0, 5; lo < hi; lo, hi = lo+1, hi-1 {
		fmt.Printf("(%d,%d) ", lo, hi)
	}
	fmt.Println()
}
```

Output:

```text
0 1 2 3 4 
10 7 4 1 
(0,5) (1,4) (2,3) 
```

### 2. The `while` form

```go
package main

import "fmt"

func main() {
	n := 27
	steps := 0
	for n != 1 { // Collatz sequence
		if n%2 == 0 {
			n /= 2
		} else {
			n = 3*n + 1
		}
		steps++
	}
	fmt.Println("steps:", steps)
}
```

Output:

```text
steps: 111
```

### 3. Infinite loop with `break`

```go
package main

import (
	"fmt"
	"math/rand/v2"
)

func main() {
	r := rand.New(rand.NewPCG(1, 2)) // fixed seed: same output every run
	tries := 0
	for {
		tries++
		if r.IntN(6)+1 == 6 {
			break
		}
	}
	fmt.Println("rolled a six after", tries, "tries")
}
```

Output:

```text
rolled a six after 13 tries
```

### 4. `do-while` style and `continue`

```go
package main

import "fmt"

func main() {
	// Body runs at least once; the check is at the bottom.
	x := 100
	for {
		fmt.Println("x =", x)
		x *= 2
		if x > 50 {
			break
		}
	}

	// continue still runs the post statement (i++)
	for i := 0; i < 10; i++ {
		if i%3 != 0 {
			continue
		}
		fmt.Print(i, " ")
	}
	fmt.Println()
}
```

Output:

```text
x = 100
0 3 6 9 
```

### 5. `while` and `do` don't exist

```go
package main

func main() {
	i := 0
	while i < 3 {
		i++
	}
}
```

Output:

```text
./main.go:5:8: syntax error: unexpected name i at end of statement
./main.go:8:1: syntax error: non-declaration statement outside function body
```

---

## Notes / Pitfalls

- **No comma operator.** `for i := 0, j := 10; …` is invalid; write `i, j := 0, 10` and `i, j = i+1, j-1`.
- **`i++` is a statement**, which is why it fits in the `post` slot — but `i = i++` is a syntax error.
- **Unsigned countdowns:** `for i := uint(n - 1); i >= 0; i--` never ends, because `i >= 0` is always true for unsigned values. Use `int`.
- **Prefer `range`** when you're iterating over a collection or over `0..n-1` — `for i := range n` <span class="std-badge">since Go 1.22</span> is shorter and can't get the bounds wrong.
- A tight `for {}` with no blocking call burns 100% of a CPU core; in servers, loops usually block on a channel or `select`.

---

## See also

- [`range`](./02-range) — iterating over slices, maps, strings, channels and integers
- [break, continue, labels & goto](./03-break-continue-labels-and-goto)
- [Loop pitfalls](./04-loop-pitfalls)
- [Control flow & loops quick reference](../03-control-flow-and-loops)

Next: [range](./02-range)
