---
title: "Functions and multiple returns"
date: 2026-12-02
description: "Declaring Go functions, grouping parameters of the same type, returning multiple values, and when named results and naked returns help or hurt."
tags: [go, basics, functions]
lang: go
topic: fundamentals
---

# Functions and multiple returns

A Go function is declared with `func`, a name, a parameter list, and an optional result list. Unlike C or Java, a function can return **several values at once** — which is how Go reports errors (`value, err`) without exceptions. Results can also be **named**, turning them into pre-declared local variables.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func <i>name</i>(<i>a</i> <i>T1</i>, <i>b</i> <i>T2</i>) <i>R</i> { … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>func <i>name</i>(<i>a</i>, <i>b</i> <i>T</i>) (<i>R1</i>, <i>R2</i>) { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>func <i>name</i>(<i>a</i> <i>T</i>) (<i>x</i> <i>R1</i>, <i>err</i> error) { … return }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** — the basic form: each parameter has a name followed by its type; a single result type follows the parameter list.
- **(2)** — consecutive parameters of the **same type** can share one type (`a, b int`). Multiple results go in parentheses.
- **(3)** — **named results**: `x` and `err` are declared at the top of the function, start at their zero values, and a bare `return` (a *naked return*) returns their current values.

---

## Explanation

- Arguments are always **passed by value** — the function receives a copy. Slices, maps, channels, pointers and functions are small headers that *refer* to shared data, so mutating through them is visible to the caller, but reassigning the parameter is not.
- A function with results **must** end in a terminating statement (`return`, `panic`, an infinite `for`, …) or the compiler reports `missing return`.
- The caller must receive **all** results or none. Use the blank identifier `_` to discard ones you don't need.
- Go has **no default arguments and no overloading**: each name maps to exactly one signature. Use separate names (`ParseInt`, `ParseUint`) or an options struct instead.

---

## Examples

### 1. Grouped parameters and multiple results

```go
package main

import "fmt"

// a and b share the type int; two int results are returned.
func divmod(a, b int) (int, int) {
	return a / b, a % b
}

func main() {
	q, r := divmod(17, 5)
	fmt.Println("quotient:", q, "remainder:", r)

	_, onlyR := divmod(9, 4) // discard the first result
	fmt.Println("remainder only:", onlyR)
}
```

Output:

```text
quotient: 3 remainder: 2
remainder only: 1
```

### 2. The `(value, error)` convention

The last result is conventionally an `error`. Callers check it immediately, before touching the value.

```go
package main

import (
	"errors"
	"fmt"
)

func safeDiv(a, b float64) (float64, error) {
	if b == 0 {
		return 0, errors.New("division by zero")
	}
	return a / b, nil
}

func main() {
	for _, d := range []float64{4, 0} {
		v, err := safeDiv(10, d)
		if err != nil {
			fmt.Println("error:", err)
			continue
		}
		fmt.Println("result:", v)
	}
}
```

Output:

```text
result: 2.5
error: division by zero
```

### 3. Named results as documentation (and the naked return)

Named results document what each value means, and `defer` can modify them (see [defer, panic and recover](./04-defer-panic-and-recover)). A naked `return` is fine in very short functions.

```go
package main

import "fmt"

func minMax(nums []int) (lo, hi int) {
	lo, hi = nums[0], nums[0]
	for _, n := range nums[1:] {
		lo = min(lo, n) // built-in min/max: Go 1.21+
		hi = max(hi, n)
	}
	return // naked return: returns lo, hi
}

func main() {
	lo, hi := minMax([]int{7, 2, 9, 4})
	fmt.Println(lo, hi)
}
```

Output:

```text
2 9
```

### 4. Shadowing a named result breaks a naked return

Declaring a variable with `:=` inside a nested scope creates a **new** variable that hides the named result. The compiler catches the naked-return case:

```go
package main

import (
	"fmt"
	"strconv"
)

func parse(s string) (n int, err error) {
	if s != "" {
		n, err := strconv.Atoi(s) // new n and err, shadowing the results
		fmt.Println(n, err)
		return
	}
	return
}

func main() { parse("42") }
```

Compiler error:

```text
./main.go:12:3: result parameter n not in scope at return
	./main.go:10:3: inner declaration of var n int
./main.go:12:3: result parameter err not in scope at return
	./main.go:10:6: inner declaration of var err error
```

---

## Notes / Pitfalls

- **Prefer explicit returns** in anything longer than a few lines. `return lo, hi` is clearer to a reader than a naked `return` 40 lines below the signature.
- **Name results for meaning, not convenience.** `func Coords() (lat, lon float64)` tells callers which is which; `(float64, float64)` doesn't.
- **Don't return more than ~3 values.** Beyond that, return a struct.
- **Multi-value calls can be passed directly** as all the arguments of another call: `fmt.Println(divmod(17, 5))` works, but `fmt.Println("x", divmod(17, 5))` does not compile.
- **`min` and `max`** are built-ins since Go 1.21 — no import needed.

---

## See also

- [Variadic and first-class functions](./02-variadic-and-first-class-functions) — `...T` parameters and functions as values
- [defer, panic and recover](./04-defer-panic-and-recover) — modifying named results from a deferred call
- [Error handling](../06-error-handling) — wrapping and inspecting the `error` result

Next: [Variadic and first-class functions](./02-variadic-and-first-class-functions)
