---
title: "Variadic and first-class functions"
date: 2026-12-02
description: "Accepting any number of arguments with ...T, spreading slices into variadic calls, and treating functions as values you can store, pass, and return."
tags: [go, basics, functions]
lang: go
topic: fundamentals
---

# Variadic and first-class functions

A **variadic** function accepts zero or more trailing arguments of one type — `fmt.Println` and `append` are the ones you use every day. Go functions are also **first-class values**: they have types, can be stored in variables, struct fields and maps, passed as arguments, and returned from other functions.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func <i>name</i>(<i>fixed</i> <i>T1</i>, <i>rest</i> ...<i>T</i>) { … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>name</i>(<i>x</i>, <i>s</i>...)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>type <i>Op</i> func(<i>T1</i>, <i>T2</i>) <i>R</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>f</i> := func(<i>params</i>) <i>R</i> { … }</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — `...T` on the **last** parameter makes it variadic. Inside the function, `rest` has type `[]T`.
- **(2)** — the spread form: `s...` passes an existing slice `s` as the variadic argument instead of individual values.
- **(3)** — a named **function type**. Any function with exactly that parameter and result list is assignable to it.
- **(4)** — a **function literal** (anonymous function) assigned to a variable.

---

## Explanation

- With no variadic arguments, `rest` is `nil` (length 0) — safe to `range` over.
- When you **spread** a slice with `s...`, no copy is made: the function receives `s` itself, so writes to `rest[i]` are visible to the caller.
- You cannot mix the two forms: `sum(1, 2, nums...)` does not compile. Build one slice first.
- The zero value of a function type is `nil`. Calling a `nil` function panics. Functions are **not comparable** except against `nil`.

---

## Examples

### 1. A variadic sum, called three ways

```go
package main

import "fmt"

func sum(label string, nums ...int) int {
	total := 0
	for _, n := range nums {
		total += n
	}
	fmt.Printf("%s: %d values, nil=%t\n", label, len(nums), nums == nil)
	return total
}

func main() {
	fmt.Println(sum("none"))
	fmt.Println(sum("listed", 1, 2, 3))

	nums := []int{10, 20, 30, 40}
	fmt.Println(sum("spread", nums...))
}
```

Output:

```text
none: 0 values, nil=true
0
listed: 3 values, nil=false
6
spread: 4 values, nil=false
100
```

### 2. Spreading shares the slice

```go
package main

import "fmt"

func zeroFirst(xs ...int) {
	if len(xs) > 0 {
		xs[0] = 0
	}
}

func main() {
	nums := []int{7, 8, 9}
	zeroFirst(nums...) // passes nums itself, not a copy
	fmt.Println(nums)

	zeroFirst(nums[1], nums[2]) // builds a fresh slice
	fmt.Println(nums)
}
```

Output:

```text
[0 8 9]
[0 8 9]
```

### 3. Functions as values: a map of operations

```go
package main

import "fmt"

type BinOp func(a, b int) int

func apply(op BinOp, a, b int) int { return op(a, b) }

func main() {
	ops := map[string]BinOp{
		"add": func(a, b int) int { return a + b },
		"mul": func(a, b int) int { return a * b },
	}

	for _, name := range []string{"add", "mul", "pow"} {
		op, ok := ops[name]
		if !ok {
			fmt.Println(name, "-> unknown op")
			continue
		}
		fmt.Println(name, "->", apply(op, 6, 7))
	}
}
```

Output:

```text
add -> 13
mul -> 42
pow -> unknown op
```

### 4. Returning functions: a tiny middleware chain

A function that takes a function and returns a new one is the basis of HTTP middleware and decorators.

```go
package main

import (
	"fmt"
	"strings"
)

type Handler func(string) string

func shout(next Handler) Handler {
	return func(s string) string { return strings.ToUpper(next(s)) }
}

func exclaim(next Handler) Handler {
	return func(s string) string { return next(s) + "!" }
}

func main() {
	greet := func(name string) string { return "hello, " + name }
	h := exclaim(shout(greet))
	fmt.Println(h("gopher"))
}
```

Output:

```text
HELLO, GOPHER!
```

---

## Notes / Pitfalls

- **`[]string` is not `[]any`.** You can't spread a `[]string` into `fmt.Println(args ...any)`; convert element by element into a `[]any` first.
- **Variadic ≠ optional parameters.** Use `...T` for "any number of the same thing". For optional settings, use an options struct or the *functional options* pattern (`func(*Config)` values).
- **Method values are functions too:** `f := buf.WriteString` binds the receiver, and `f("x")` calls it later.
- **Don't compare functions.** `f == g` is a compile error; only `f == nil` is allowed.

---

## See also

- [Functions and multiple returns](./01-functions-and-multiple-returns)
- [Closures](./03-closures) — function literals that capture surrounding variables
- [Generics](../types/03-generics) — functions like `Map` and `Filter` that work over any element type

Next: [Closures](./03-closures)
