---
title: "Constants & iota"
date: 2026-12-02
description: "Compile-time constants in Go, typed vs untyped constants, and iota patterns for enums, bit flags, skipped values and size units."
tags: [go, basics, constants]
lang: go
topic: fundamentals
---

# Constants & `iota`

A `const` is a value fixed at **compile time**: numbers, strings, booleans and runes (and named types based on them). Go has no `enum` keyword — instead, the predeclared counter **`iota`** inside a `const ( … )` block generates sequences of related constants.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>const <i>Name</i> = <i>expr</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>const <i>Name</i> <i>Type</i> = <i>expr</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>const ( A = iota; B; C )</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1) Untyped constant** — has a *kind* (integer, float, rune, string, bool) but no fixed Go type yet. It adapts to the context where it's used.
- **(2) Typed constant** — has exactly type `Type`, with all the usual no-mixing rules.
- **(3) `iota`** — starts at `0` on the first line of each `const` block and increments by one **per line (ConstSpec)**. A line with no expression **repeats the previous expression** with the new `iota`.

---

## Explanation

**Untyped constants are arbitrary precision.** `const huge = 1 << 100` is fine as long as you only use it in expressions whose final result fits the target type. When an untyped constant needs a type (e.g. `x := 3`), it gets its **default type**: `int`, `float64`, `rune`, `complex128`, `string` or `bool`.

That flexibility is why `time.Sleep(2 * time.Second)` works: `2` is untyped and becomes a `time.Duration`. But a typed `var n int = 2` would need `time.Duration(n) * time.Second`.

`iota` rules in one place:

- It resets to `0` at every new `const (` block.
- It counts **lines**, not names: `A, B = iota, iota` gives both the same value.
- Use `_` to skip a value; use `iota + 1` to start at one.
- Constants can only be values computable at compile time — no function calls except a few built-ins (`len` of a constant string, `unsafe.Sizeof`, `min`, `max`, …).

---

## Examples

### 1. Typed vs untyped

```go
package main

import (
	"fmt"
	"time"
)

const Pi = 3.14159      // untyped float constant
const Timeout = 3       // untyped int constant
const Limit int32 = 100 // typed

func main() {
	var f32 float32 = Pi // OK: untyped adapts
	var f64 float64 = Pi
	d := Timeout * time.Second // OK: becomes time.Duration
	fmt.Println(f32, f64, d)

	x := Timeout // default type int
	fmt.Printf("%T %T\n", x, Limit)

	const huge = 1 << 100   // too big for any integer type...
	fmt.Println(huge >> 98) // ...but fine once the result fits
}
```

Output:

```text
3.14159 3.14159 3s
int int32
4
```

Typed constants don't adapt:

```go
package main

import "fmt"

const Limit int32 = 100

func main() {
	var n int64 = Limit
	fmt.Println(n)
}
```

Output:

```text
./main.go:8:16: cannot use Limit (constant 100 of type int32) as int64 value in variable declaration
```

### 2. An enum with `iota` and `String()`

```go
package main

import "fmt"

type Weekday int

const (
	Sunday Weekday = iota
	Monday
	Tuesday
	Wednesday
)

func (d Weekday) String() string {
	return [...]string{"Sun", "Mon", "Tue", "Wed"}[d]
}

func main() {
	fmt.Println(Sunday, Tuesday, int(Wednesday))
	fmt.Printf("%v %d %T\n", Monday, Monday, Monday)
}
```

Output:

```text
Sun Tue 3
Mon 1 main.Weekday
```

(For larger enums, `go generate` with `golang.org/x/tools/cmd/stringer` writes the `String` method for you.)

### 3. Skipping values and starting at one

```go
package main

import "fmt"

type Level int

const (
	_     Level = iota // skip 0 so the zero value means "unset"
	Debug              // 1
	Info               // 2
	_                  // 3 reserved
	Error              // 4
)

const (
	A, B = iota, iota * 10 // both on line 0
	C, D                   // line 1: 1, 10
)

func main() {
	fmt.Println(Debug, Info, Error)
	fmt.Println(A, B, C, D)
}
```

Output:

```text
1 2 4
0 0 1 10
```

### 4. Bit flags

```go
package main

import "fmt"

type Perm uint8

const (
	Read  Perm = 1 << iota // 1
	Write                  // 2
	Exec                   // 4
)

func main() {
	p := Read | Exec
	fmt.Printf("%03b\n", p)
	fmt.Println("can write?", p&Write != 0)
	p |= Write
	p &^= Exec
	fmt.Printf("%03b\n", p)
}
```

Output:

```text
101
can write? false
011
```

### 5. Size units

```go
package main

import "fmt"

const (
	_  = iota             // ignore 0
	KB = 1 << (10 * iota) // 1 << 10
	MB                    // 1 << 20
	GB                    // 1 << 30
	TB                    // 1 << 40
)

func main() {
	fmt.Println(KB, MB, GB, TB)
	fmt.Printf("%.1f MB\n", float64(5_500_000)/MB)
}
```

Output:

```text
1024 1048576 1073741824 1099511627776
5.2 MB
```

---

## Notes / Pitfalls

- **An enum type doesn't restrict values:** `Weekday(42)` compiles. Validate input, and give your `String()` a fallback for out-of-range values (the example above would panic on `Weekday(42).String()`).
- **Reordering lines changes values.** If constants are persisted (databases, wire formats), assign explicit numbers instead of `iota`.
- **Slices, maps and structs can't be constants.** Use a package-level `var` (and don't mutate it), or a function that returns a fresh value.
- **Constant overflow is a compile error**, e.g. `const x int8 = 200` → `cannot use 200 (untyped int constant) as int8 value in constant declaration (overflows)`.

---

## See also

- [Variables & zero values](./01-variables-and-zero-values)
- [Operators](../program-structure/05-operators) — shifts and `&^` for flags
- [Printing & formatting](../program-structure/02-printing-and-formatting) — the `Stringer` interface

Next: [Numbers & conversions](./03-numbers-and-conversions)
