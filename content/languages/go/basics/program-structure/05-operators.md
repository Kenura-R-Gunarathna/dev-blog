---
title: "Operators"
date: 2026-12-02
description: "Go's arithmetic, comparison, logical, bitwise and shift operators, integer division and remainder with negatives, overflow, precedence, and what Go deliberately leaves out."
tags: [go, basics, operators]
lang: go
topic: fundamentals
---

# Operators

Go's operator set looks like C's, with a few deliberate differences: `++`/`--` are **statements**, there is **no ternary `?:`**, there is an extra **AND NOT** operator `&^`, and both operands of a binary operator must have the **same type** (no implicit conversions).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>+ &nbsp;- &nbsp;* &nbsp;/ &nbsp;%</code>
    <span class="syntax-num">(1) arithmetic</span>
  </div>
  <div class="syntax-row">
    <code>== &nbsp;!= &nbsp;&lt; &nbsp;&lt;= &nbsp;&gt; &nbsp;&gt;=</code>
    <span class="syntax-num">(2) comparison</span>
  </div>
  <div class="syntax-row">
    <code>&amp;&amp; &nbsp;|| &nbsp;!</code>
    <span class="syntax-num">(3) logical</span>
  </div>
  <div class="syntax-row">
    <code>&amp; &nbsp;| &nbsp;^ &nbsp;&amp;^ &nbsp;&lt;&lt; &nbsp;&gt;&gt;</code>
    <span class="syntax-num">(4) bitwise &amp; shifts</span>
  </div>
  <div class="syntax-row">
    <code>x++ &nbsp;x-- &nbsp;x += y &nbsp;x &amp;^= y …</code>
    <span class="syntax-num">(5) statements</span>
  </div>
</div>

- **(1)** `+` also concatenates strings. `/` on integers **truncates toward zero**; `%` is the remainder and takes the **sign of the left operand**.
- **(2)** Produce an untyped `bool`. Structs and arrays are comparable with `==` if all their fields/elements are; slices, maps and funcs only compare to `nil`.
- **(3)** `&&` and `||` **short-circuit**: the right side is evaluated only if needed.
- **(4)** `^x` (unary) is bitwise NOT; `a &^ b` clears in `a` the bits set in `b`. Shift counts must be non-negative integers.
- **(5)** `x++` is a statement: `y := x++` and `f(x++)` do not compile. There is no prefix `++x`.

---

## Explanation

### Precedence (highest first)

| Level | Operators |
|---|---|
| 5 | `*` `/` `%` `<<` `>>` `&` `&^` |
| 4 | `+` `-` `\|` `^` |
| 3 | `==` `!=` `<` `<=` `>` `>=` |
| 2 | `&&` |
| 1 | `\|\|` |

Unary operators (`!`, `-`, `^`, `&`, `*`, `<-`) bind tightest. Binary operators of the same level associate left to right. Note that Go has only five levels — `a & b == c` parses as `(a & b) == c`, unlike C.

### Overflow

Integer arithmetic **wraps around silently** at run time (two's complement). Constant expressions, however, are checked at **compile time**: `var b int8 = 128` is an error. Division by a constant zero is a compile error; division by a runtime zero integer panics. Float division by zero yields `+Inf`, `-Inf` or `NaN`.

---

## Examples

### 1. Integer division and remainder with negatives

```go
package main

import "fmt"

func main() {
	fmt.Println(7/2, -7/2, 7/-2) // truncates toward zero
	fmt.Println(7%3, -7%3, 7%-3) // sign follows the dividend
	fmt.Println(7.0/2, float64(7)/2)

	// A modulo that is always non-negative:
	mod := func(a, b int) int { return (a%b + b) % b }
	fmt.Println(mod(-7, 3))
}
```

Output:

```text
3 -3 -3
1 -1 1
3.5 3.5
2
```

### 2. Overflow wraps at run time

```go
package main

import (
	"fmt"
	"math"
)

func main() {
	var u uint8 = 255
	u++
	var i int8 = 127
	i++
	big := int64(math.MaxInt64)
	big++
	fmt.Println(u, i, big)
}
```

Output:

```text
0 -128 -9223372036854775808
```

But a constant that doesn't fit is caught by the compiler:

```go
package main

func main() {
	var b int8 = 128
	_ = b
}
```

Output:

```text
./main.go:4:15: cannot use 128 (untyped int constant) as int8 value in variable declaration (overflows)
```

### 3. Short-circuit evaluation

```go
package main

import "fmt"

func check(name string, v bool) bool {
	fmt.Println("  evaluated", name)
	return v
}

func main() {
	fmt.Println(check("A", false) && check("B", true))
	fmt.Println(check("C", true) || check("D", true))

	var m map[string]int
	if m != nil && m["x"] > 0 { // safe nil guard
		fmt.Println("never")
	}
}
```

Output:

```text
  evaluated A
false
  evaluated C
true
```

### 4. Bitwise operators and shifts

```go
package main

import "fmt"

func main() {
	a, b := 0b1100, 0b1010
	fmt.Printf("a&b  = %04b\n", a&b)
	fmt.Printf("a|b  = %04b\n", a|b)
	fmt.Printf("a^b  = %04b\n", a^b)
	fmt.Printf("a&^b = %04b\n", a&^b) // bits of a that are not in b
	fmt.Printf("^a   = %d\n", ^a)     // bitwise NOT (on a signed int)

	fmt.Println(1<<10, 1024>>3, -16>>2) // >> on signed is arithmetic
	var flags uint8 = 0b0111
	flags &^= 0b0010 // clear bit 1
	fmt.Printf("%04b\n", flags)
}
```

Output:

```text
a&b  = 1000
a|b  = 1110
a^b  = 0110
a&^b = 0100
^a   = -13
1024 128 -4
0101
```

### 5. `++` is a statement, and there's no ternary

```go
package main

import "fmt"

func main() {
	x := 1
	y := x++
	fmt.Println(x, y)
}
```

Output:

```text
./main.go:7:8: syntax error: unexpected ++ at end of statement
```

Instead of `cond ? a : b`, write an `if`:

```go
package main

import "fmt"

func main() {
	score := 72
	grade := "fail"
	if score >= 50 {
		grade = "pass"
	}
	fmt.Println(grade, max(score, 90), min(3, 1, 2))
}
```

Output:

```text
pass 90 1
```

---

## Notes / Pitfalls

- **Mixed types don't compile:** `var a int32 = 1; var b int64 = 2; a + b` → `invalid operation: a + b (mismatched types int32 and int64)`. Convert explicitly.
- **`^` is XOR, not power.** Use `math.Pow` for floats or `1 << n` for powers of two.
- **`x / 0` with a runtime zero panics** with `integer divide by zero`.
- **Comparing floats** with `==` is risky — see [Numbers & conversions](../variables-and-types/03-numbers-and-conversions).
- Built-in `min` and `max` <span class="std-badge">since Go 1.21</span> cover the most common "ternary" use.

---

## See also

- [Numbers & conversions](../variables-and-types/03-numbers-and-conversions) — integer sizes, overflow, `math`
- [Constants & iota](../variables-and-types/02-constants-and-iota) — bit flags with shifts
- [Pointers](../variables-and-types/04-pointers) — the `&` and `*` unary operators

Next: [Variables & zero values](../variables-and-types/01-variables-and-zero-values)
