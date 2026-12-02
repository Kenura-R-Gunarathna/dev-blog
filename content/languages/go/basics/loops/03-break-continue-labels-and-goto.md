---
title: "break, continue, labels & goto"
date: 2026-12-02
description: "Controlling loops with break and continue, using labels to exit nested loops or a loop from inside switch/select, and the rare legitimate use of goto."
tags: [go, basics, loops]
lang: go
topic: fundamentals
---

# `break`, `continue`, labels & `goto`

`break` leaves the **innermost** `for`, `switch` or `select`; `continue` skips to the next iteration of the innermost `for`. When you need to target an **outer** statement — escaping nested loops, or leaving a loop from inside a `switch` or `select` — attach a **label** to it.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>break</code> &nbsp; <code>continue</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>Label</i>: for … { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>break <i>Label</i></code> &nbsp; <code>continue <i>Label</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>goto <i>Label</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** Unlabelled forms act on the innermost enclosing statement. `break` applies to `for`, `switch` and `select`; `continue` only to `for`.
- **(2)** A label is an identifier followed by `:` placed before a statement. Labels have **function scope** and don't clash with variable names. An **unused label is a compile error**.
- **(3)** `break L` terminates the statement labelled `L` (a `for`, `switch` or `select`); `continue L` starts the next iteration of the `for` labelled `L`.
- **(4)** `goto L` jumps to label `L` in the same function. It may not jump into a block or over variable declarations.

---

## Explanation

The surprise for newcomers coming from C: a plain `break` inside a `switch` or `select` **only leaves the `switch`/`select`**, not the surrounding loop. Go's `switch` cases don't fall through, so `break` is rarely needed there at all — when you see one inside a loop, it's often a bug.

Rules of thumb:

- Labelled `break`/`continue` are idiomatic in Go — use them freely for nested loops and `for { select { … } }` event loops.
- An alternative to labels is moving the nested loops into a function and using `return`.
- `goto` exists mainly for generated code and a few low-level retry or cleanup patterns. In normal code, a loop or a function is clearer.

---

## Examples

### 1. `break` and `continue`

```go
package main

import "fmt"

func main() {
	for i := 1; i <= 10; i++ {
		if i%2 == 0 {
			continue // skip evens
		}
		if i > 7 {
			break // stop entirely
		}
		fmt.Print(i, " ")
	}
	fmt.Println()
}
```

Output:

```text
1 3 5 7 
```

### 2. Breaking out of nested loops

```go
package main

import "fmt"

func main() {
	grid := [][]int{
		{1, 2, 3},
		{4, 42, 6},
		{7, 8, 9},
	}

Search:
	for r, row := range grid {
		for c, v := range row {
			if v == 42 {
				fmt.Printf("found 42 at (%d,%d)\n", r, c)
				break Search
			}
		}
	}

	// continue Outer: skip the rest of the current row
Outer:
	for r, row := range grid {
		for _, v := range row {
			if v%2 == 0 {
				fmt.Printf("row %d: first even is %d\n", r, v)
				continue Outer
			}
		}
		fmt.Printf("row %d: no even number\n", r)
	}
}
```

Output:

```text
found 42 at (1,1)
row 0: first even is 2
row 1: first even is 4
row 2: first even is 8
```

### 3. `break` inside `switch` only leaves the `switch`

```go
package main

import "fmt"

func main() {
	cmds := []string{"a", "b", "quit", "c"}

	fmt.Println("unlabelled:")
	for _, c := range cmds {
		switch c {
		case "quit":
			break // leaves the switch, NOT the loop!
		default:
			fmt.Println(" ", c)
		}
	}

	fmt.Println("labelled:")
Loop:
	for _, c := range cmds {
		switch c {
		case "quit":
			break Loop
		default:
			fmt.Println(" ", c)
		}
	}
}
```

Output:

```text
unlabelled:
  a
  b
  c
labelled:
  a
  b
```

### 4. Leaving a `for`/`select` event loop

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	ticks := time.NewTicker(10 * time.Millisecond)
	defer ticks.Stop()
	timeout := time.After(35 * time.Millisecond)
	n := 0

Events:
	for {
		select {
		case <-ticks.C:
			n++
		case <-timeout:
			break Events
		}
	}
	fmt.Println("ticks seen:", n)
}
```

Output (timing-dependent, usually):

```text
ticks seen: 3
```

### 5. `goto` and the unused-label error

```go
package main

import "fmt"

func main() {
	attempts := 0
retry:
	attempts++
	if attempts < 3 {
		fmt.Println("attempt", attempts, "failed")
		goto retry
	}
	fmt.Println("succeeded after", attempts, "attempts")
}
```

Output:

```text
attempt 1 failed
attempt 2 failed
succeeded after 3 attempts
```

A label that's never used doesn't compile:

```go
package main

func main() {
Unused:
	for {
		break
	}
}
```

Output:

```text
./main.go:4:1: label Unused defined and not used
```

---

## Notes / Pitfalls

- **`break` in `switch`/`select` inside a loop** is the classic bug — reach for a label.
- **`continue` in a `switch` is fine**: it always refers to the enclosing `for` (a `switch` isn't a loop).
- **Labels must be on the loop statement itself**, not on a block above it, for `continue L` to work.
- **`goto` can't skip declarations:** `goto L` followed by `x := 1` and then `L:` gives `goto L jumps over variable declaration at line N`.
- `return` from inside nested loops is often the cleanest exit — consider extracting a function.

---

## See also

- [The three forms of for](./01-the-three-forms-of-for)
- [`range`](./02-range)
- [Loop pitfalls](./04-loop-pitfalls)
- [Control flow & loops quick reference](../03-control-flow-and-loops) — `switch` and `if`

Next: [Loop pitfalls](./04-loop-pitfalls)
