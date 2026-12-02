---
title: "Variables, Types & Zero Values"
date: 2026-12-02
description: "Declaring variables with var and :=, Go's zero values, constants with iota, explicit type conversions, and pointers."
tags: [go, basics]
lang: go
topic: basics
---

# Variables, Types & Zero Values

Go is statically typed, has **no implicit numeric conversions**, and guarantees every declared variable starts at a well-defined **zero value** (never uninitialized garbage).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>name := "kenura"</code>
    <span class="syntax-num">(1) Short declaration (inside functions)</span>
  </div>
  <div class="syntax-row">
    <code>var count int = 42</code>
    <span class="syntax-num">(2) Explicit type (works at package level)</span>
  </div>
  <div class="syntax-row">
    <code>const MaxRetries = 3</code>
    <span class="syntax-num">(3) Compile-time constant</span>
  </div>
</div>

---

## Zero Values

Every type has a safe default when declared with `var`:

| Type | Zero Value |
|---|---|
| `int`, `int64`, `uint8`, `float64` | `0` |
| `bool` | `false` |
| `string` | `""` |
| Pointer, slice, map, channel, func, interface | `nil` |
| `struct` | Every field set to its own zero value |

---

## Examples

### 1. Declarations, Conversions & `iota`

```go
package main

import "fmt"

type Role int

const (
	RoleGuest Role = iota // 0
	RoleUser              // 1
	RoleAdmin             // 2
)

func main() {
	var host string         // "" (zero value)
	port := 8080            // inferred as int
	ratio := float64(port) / 100.0 // explicit conversion required!

	// Swap without a temp variable
	a, b := 1, 2
	a, b = b, a

	fmt.Println(host, port, ratio, a, b, RoleAdmin)
}
```

### 2. Pointers (No Pointer Arithmetic)

```go
func increment(n *int) {
	*n++ // dereference and mutate caller's value
}

func main() {
	x := 10
	increment(&x) // x is now 11
}
```

---

## Pitfalls

- **Unused local variables are compile errors.** Use `_` to explicitly discard an unwanted return value (`_, err := f()`).
- **Variable shadowing with `:=`:** Writing `x, err := ...` inside an `if` block creates a **new** `x` scoped to that `if`, hiding the outer `x`.
