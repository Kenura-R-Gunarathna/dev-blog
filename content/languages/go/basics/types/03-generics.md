---
title: "Generics"
date: 2026-12-02
description: "Writing generic Go functions and types with type parameters, constraints, comparable, the ~ approximation operator, and cmp.Ordered."
tags: [go, basics, types]
lang: go
topic: fundamentals
---

# Generics

Since **Go 1.18**, functions and types can take **type parameters**: placeholders for types, written in square brackets and restricted by a **constraint**. A constraint is just an interface — either a normal method set, or a **type set** listing which concrete types are allowed. Generics let you write `Map`, `Filter`, `Max`, or a `Stack[T]` once, with full type safety and no `any` casts.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func <i>Name</i>[<i>T</i> <i>Constraint</i>](<i>x</i> <i>T</i>) <i>T</i> { … }</code>
    <span class="syntax-num">(1)</span>
    <span class="std-badge">since Go 1.18</span>
  </div>
  <div class="syntax-row">
    <code>type <i>Number</i> interface { ~int | ~int64 | ~float64 }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>type <i>Stack</i>[<i>T</i> any] struct { items []<i>T</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>func (<i>s</i> *<i>Stack</i>[<i>T</i>]) Push(<i>v</i> <i>T</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — a generic function. Several parameters: `[K comparable, V any]`. Callers usually omit the type arguments; the compiler **infers** them from the arguments.
- **(2)** — a **type-set constraint**: `|` means "or", and `~int` means "any type whose *underlying* type is `int`" (so `type Celsius int` qualifies).
- **(3)** — a **generic type**. It must be instantiated (`Stack[int]`) before use.
- **(4)** — methods on a generic type repeat the type parameter in the receiver. Methods **cannot** declare their own extra type parameters.

---

## Explanation

Built-in and standard constraints:

| Constraint | Allows | Use for |
|---|---|---|
| `any` | every type | containers, plumbing |
| `comparable` | types supporting `==` and `!=` | map keys, `Index`, dedup |
| `cmp.Ordered` (Go 1.21+) | integers, floats, strings (with `~`) | `<`, `>`, sorting, `Max` |

- Inside the function you can only use operations **every type in the constraint** supports. With `any` you can't use `+` or `<`.
- Type parameters are resolved at compile time; there's no runtime reflection cost for the call itself.
- **Generic type aliases** (`type Set[T comparable] = map[T]struct{}`) are fully supported since Go 1.24.

---

## Examples

### 1. Generic `Map`, `Filter` and `Sum`

```go
package main

import "fmt"

type Number interface {
	~int | ~int64 | ~float64
}

func Map[T, U any](xs []T, f func(T) U) []U {
	out := make([]U, 0, len(xs))
	for _, x := range xs {
		out = append(out, f(x))
	}
	return out
}

func Filter[T any](xs []T, keep func(T) bool) []T {
	var out []T
	for _, x := range xs {
		if keep(x) {
			out = append(out, x)
		}
	}
	return out
}

func Sum[T Number](xs []T) T {
	var total T
	for _, x := range xs {
		total += x
	}
	return total
}

func main() {
	nums := []int{1, 2, 3, 4, 5, 6}
	evens := Filter(nums, func(n int) bool { return n%2 == 0 })
	labels := Map(evens, func(n int) string { return fmt.Sprintf("#%d", n) })

	fmt.Println(evens, labels, Sum(evens))
	fmt.Println(Sum([]float64{0.5, 1.25}))
}
```

Output:

```text
[2 4 6] [#2 #4 #6] 12
1.75
```

### 2. `~` approximation with a named type

Without the `~`, `Sum` wouldn't accept `[]Celsius`, because `Celsius` is a distinct type from `float64`.

```go
package main

import "fmt"

type Celsius float64

type Float interface{ ~float32 | ~float64 }
type ExactFloat interface{ float32 | float64 }

func Avg[T Float](xs []T) T {
	var s T
	for _, x := range xs {
		s += x
	}
	return s / T(len(xs))
}

func AvgExact[T ExactFloat](xs []T) T { return xs[0] }

func main() {
	temps := []Celsius{20, 22, 27}
	fmt.Println(Avg(temps))
	fmt.Println(AvgExact(temps))
}
```

Compiler error (from the last call):

```text
./main.go:23:22: Celsius does not satisfy ExactFloat (possibly missing ~ for float64 in ExactFloat)
```

### 3. `comparable` and `cmp.Ordered`

```go
package main

import (
	"cmp"
	"fmt"
)

func IndexOf[T comparable](xs []T, v T) int {
	for i, x := range xs {
		if x == v {
			return i
		}
	}
	return -1
}

func MaxOf[T cmp.Ordered](xs ...T) T {
	m := xs[0]
	for _, x := range xs[1:] {
		if x > m {
			m = x
		}
	}
	return m
}

func main() {
	fmt.Println(IndexOf([]string{"a", "b", "c"}, "c"))
	fmt.Println(MaxOf(3, 9, 4), MaxOf("pear", "apple", "zucchini"))
}
```

Output:

```text
2
9 zucchini
```

### 4. A generic `Stack[T]` type

```go
package main

import "fmt"

type Stack[T any] struct {
	items []T
}

func (s *Stack[T]) Push(v T) { s.items = append(s.items, v) }

func (s *Stack[T]) Pop() (T, bool) {
	var zero T
	if len(s.items) == 0 {
		return zero, false
	}
	v := s.items[len(s.items)-1]
	s.items = s.items[:len(s.items)-1]
	return v, true
}

func main() {
	var s Stack[string]
	s.Push("a")
	s.Push("b")
	for {
		v, ok := s.Pop()
		if !ok {
			break
		}
		fmt.Print(v, " ")
	}
	fmt.Println()
}
```

Output:

```text
b a 
```

---

## Notes / Pitfalls

- **Check the standard library first.** `slices`, `maps`, `cmp`, and `sync.OnceValue` already cover most generic helpers you'd write.
- **Don't genericize too early.** If a function is only ever called with one type, a plain function is simpler. Generics shine for containers and algorithms.
- **Return the zero value with `var zero T`** — you can't write `return nil` for an arbitrary `T`.
- **No generic methods:** `func (s *Stack[T]) Map[U any](…)` is illegal; write a top-level function instead.
- **Interfaces with type sets** (`~int | ~float64`) can only be used as constraints, not as ordinary variable types.

---

## See also

- [Interfaces](./02-interfaces) — method-set interfaces and `any`
- [The slices and maps packages](../collections/04-slices-and-maps-packages) — generics in the standard library
- [Variadic and first-class functions](../functions/02-variadic-and-first-class-functions)

Next: [go test basics](../testing/01-go-test-basics)
