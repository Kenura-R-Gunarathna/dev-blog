---
title: "Variables & zero values"
date: 2026-12-02
description: "Declaring variables with var and :=, multiple assignment, the zero value of every type, block scope, the := shadowing trap, and the blank identifier."
tags: [go, basics, variables]
lang: go
topic: fundamentals
---

# Variables & zero values

Go has two ways to declare a variable: the explicit `var` form and the short `:=` form. Either way, a variable is **never uninitialised** — if you don't give it a value, it holds its type's **zero value**. Unused local variables are a compile error.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>var <i>name</i> <i>Type</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>var <i>name</i> <i>Type</i> = <i>expr</i></code> &nbsp; <code>var <i>name</i> = <i>expr</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>name</i> := <i>expr</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>a, b := 1, "x"</code> &nbsp; <code>a, b = b, a</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>_ = <i>expr</i></code> &nbsp; <code>_, err := f()</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Declares with the zero value. Works at package level and inside functions.
- **(2)** With an initialiser; the type may be omitted and is inferred from `expr`.
- **(3)** **Short declaration** — only inside functions. Type is always inferred.
- **(4)** Multiple declaration / **parallel assignment**: all right-hand values are evaluated before any assignment, so swapping needs no temp.
- **(5)** The **blank identifier** `_` discards a value you must receive but don't need.

---

## Explanation

### Zero values

| Type | Zero value |
|---|---|
| `int`, `uint8`, `float64`, `complex128`, … | `0` |
| `bool` | `false` |
| `string` | `""` |
| pointer, slice, map, channel, function, interface | `nil` |
| array | every element is the element type's zero value |
| struct | every field is its own zero value |

Good Go types are designed so their zero value is **useful**: an empty `strings.Builder`, `bytes.Buffer` or `sync.Mutex` is ready to use, a `nil` slice can be appended to and ranged over.

### `:=` rules

- At least **one new variable** must appear on the left; the others are simply assigned. That's why `x, err := f()` followed by `y, err := g()` compiles.
- `:=` always declares in the **current scope**. If a variable with the same name exists in an outer scope, you get a **new** variable that *shadows* it.

### Scope

Each `{ }` block, plus the implicit blocks of `if`, `for` and `switch` (including their init statements), opens a new scope. A variable is visible from its declaration to the end of its block.

---

## Examples

### 1. Declaration forms and zero values

```go
package main

import "fmt"

type Point struct {
	X, Y int
	Tag  string
}

var version = "1.0" // package level: var only, no :=

func main() {
	var count int
	var ratio float64
	var ok bool
	var name string
	var p *int
	var s []int
	var m map[string]int
	var pt Point

	fmt.Println(count, ratio, ok, p, s, m, s == nil, m == nil)
	fmt.Printf("%q %+v %s\n", name, pt, version)

	var (
		host = "localhost"
		port = 8080
	)
	city, temp := "Kandy", 27.5
	fmt.Println(host, port, city, temp)
}
```

Output:

```text
0 0 false <nil> [] map[] true true
"" {X:0 Y:0 Tag:} 1.0
localhost 8080 Kandy 27.5
```

### 2. Swapping and multiple assignment

```go
package main

import "fmt"

func divmod(a, b int) (int, int) { return a / b, a % b }

func main() {
	a, b := 1, 2
	a, b = b, a
	fmt.Println(a, b)

	q, r := divmod(17, 5)
	_, onlyR := divmod(9, 4) // ignore the quotient
	fmt.Println(q, r, onlyR)
}
```

Output:

```text
2 1
3 2 1
```

### 3. The shadowing trap with `:=`

The `err` inside the `if` block is a **new** variable; the outer `err` never changes.

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	var err error
	n := 0
	if true {
		n, err := strconv.Atoi("oops") // new n and err!
		_ = n
		fmt.Println("inner err:", err)
	}
	fmt.Println("outer n:", n, "outer err:", err)

	// Fix: assign with = so the outer variables are updated.
	if true {
		n, err = strconv.Atoi("42")
	}
	fmt.Println("fixed:", n, err)
}
```

Output:

```text
inner err: strconv.Atoi: parsing "oops": invalid syntax
outer n: 0 outer err: <nil>
fixed: 42 <nil>
```

### 4. Unused variables and `:=` with nothing new

```go
package main

func main() {
	x := 1
	x := 2
	_ = x
}
```

Output:

```text
./main.go:5:4: no new variables on left side of :=
```

```go
package main

func main() {
	x := 1
}
```

Output:

```text
./main.go:4:2: declared and not used: x
```

---

## Notes / Pitfalls

- **Shadowing is legal**, so the compiler won't save you. `go vet` doesn't flag it by default; the `shadow` analyzer (`golang.org/x/tools/go/analysis/passes/shadow`) or `golangci-lint` can.
- **Unused package-level variables are allowed**; only unused *locals* (and imports) are errors.
- **`var x = 5` vs `x := 5`** are equivalent inside functions. Prefer `:=` for local values, `var x T` when you want the zero value explicitly.
- **Shadowing built-ins** (`len := 3`, `new := …`, `string := …`) compiles but breaks later uses of the built-in in that scope.
- **Writing to a `nil` map panics** (`assignment to entry in nil map`) — reading is fine. Initialise with `make` or a literal.

---

## See also

- [Variables & types quick reference](../01-variables-and-types)
- [Constants & iota](./02-constants-and-iota)
- [Pointers](./04-pointers) — `nil` and `new`
- [Loop pitfalls](../loops/04-loop-pitfalls) — scope of loop variables

Next: [Constants & iota](./02-constants-and-iota)
