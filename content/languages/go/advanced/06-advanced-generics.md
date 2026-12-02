---
title: "Advanced Generics"
date: 2026-12-02
description: "Designing constraints and type sets, building generic data structures, working around method limitations, and understanding GC-shape stenciling performance."
tags: [go, advanced, generics]
lang: go
topic: advanced
---

# Advanced Generics

Go generics (1.18+) are deliberately small: type parameters on functions and types, constraints expressed as interfaces, and inference at call sites. Using them well is mostly about **constraint design** and knowing **when not to use them** — plus understanding how the compiler implements them, because it affects performance in surprising ways.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func F[T <i>Constraint</i>](x T) T</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>type Number interface { ~int | ~int64 | ~float64 }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>func F[S ~[]E, E any](s S) S</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>type List[T any] struct { ... }; func (l *List[T]) Push(v T)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>type Set[T comparable] = map[T]struct{}</code>
    <span class="syntax-num">(5)</span>
    <span class="std-badge">since Go 1.24</span>
  </div>
</div>

1. A generic function. `T` is inferred from arguments where possible.
2. A **type set** constraint. `~int` means "any type whose underlying type is `int`".
3. Two related parameters: `S` keeps the caller's named slice type, `E` is its element.
4. A generic type. Methods use the type's parameters but **cannot declare new ones**.
5. A generic type alias (fully supported since 1.24).

---

## Explanation

### Constraints are interfaces with type sets

Every constraint is an interface. Ordinary interfaces have a type set of "all types implementing these methods". General interfaces can additionally list types with `|` and `~`, narrowing the set. Operations allowed on `T` are exactly those supported by **every** type in its set:

| Constraint | What you can do with `T` |
|---|---|
| `any` | Assign, pass, compare to nothing, store in `any` |
| `comparable` | `==`, `!=`, use as map key |
| `cmp.Ordered` | `<`, `<=`, `>`, `>=`, `+` for strings/numbers |
| `~int \| ~float64` | Arithmetic, conversions to/from numeric types |
| `interface{ String() string }` | Call `String()` |
| `interface{ ~int; String() string }` | Both arithmetic and `String()` |

General interfaces (those with type terms) can only be used as constraints, not as ordinary variable types.

**Design guidelines:**

- **Use `~`** unless you have a reason not to — otherwise `type UserID int64` can't use your function.
- **Prefer the smallest constraint.** `comparable` instead of `cmp.Ordered` if you only need `==`.
- **Take functions instead of methods** when you need behavior: `func SortBy[T any](s []T, less func(a, b T) bool)` works for any `T`, including types you don't own.
- **Use `S ~[]E`** so `Filter(myNamedSlice, ...)` returns `myNamedSlice`, not `[]E`. The `slices` package follows this pattern.

### Method limitations

- Methods can't have their own type parameters: `func (l *List[T]) Map[U any](...)` is illegal. Write a top-level function `Map[T, U any](l *List[T], f func(T) U)`.
- A generic type can't embed its type parameter (`struct { T }`) or switch on it directly — convert to `any` first: `switch any(v).(type)`.
- Type inference doesn't use return types: `Zero[int]()` needs explicit instantiation.

### Implementation: GC-shape stenciling

The compiler does **not** generate one copy per type argument (C++ templates) nor box everything (Java). It generates one copy per **GC shape** — the underlying memory layout — plus a hidden **dictionary** parameter carrying type info and method pointers.

- All **pointer types share one shape**. A function instantiated with `*Square`, `*Circle`, and `*User` is one compiled body; method calls on `T` go through the dictionary, much like an interface call, and usually **can't be inlined**.
- Value types with different layouts (`int`, `float64`, a struct) each get their own body, so `Sum[int]` is nearly as fast as handwritten code.

Rule of thumb: generics shine for containers and algorithms over **values**; for calling methods on pointer types they're no faster than interfaces.

### When not to use generics

- When an interface parameter works: `func Write(w io.Writer)` is simpler than `func Write[W io.Writer](w W)`.
- When there's only one type argument in practice.
- When behavior, not data shape, varies per type — that's what interfaces are for.
- To "avoid allocations" without measuring — see the benchmark below.

---

## Examples

### 1. Type sets, `~`, and preserving named types

```go
package main

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
)

type Number interface {
	~int | ~int32 | ~int64 | ~float32 | ~float64
}

func Sum[T Number](xs []T) T {
	var total T
	for _, x := range xs {
		total += x
	}
	return total
}

type Celsius float64 // satisfies ~float64

func Filter[S ~[]E, E any](s S, keep func(E) bool) S {
	out := s[:0:0] // empty, same type, no shared backing array
	for _, v := range s {
		if keep(v) {
			out = append(out, v)
		}
	}
	return out
}

type Temps []Celsius

func (t Temps) String() string {
	parts := make([]string, len(t))
	for i, v := range t {
		parts[i] = fmt.Sprintf("%.1f°C", float64(v))
	}
	return strings.Join(parts, " ")
}

// A constraint mixing a type set with a method.
type StringableInt interface {
	~int | ~int64
	String() string
}

type Status int

func (s Status) String() string { return [...]string{"todo", "doing", "done"}[s] }

func Describe[T StringableInt](vals []T) string {
	slices.SortFunc(vals, func(a, b T) int { return cmp.Compare(a, b) })
	var b strings.Builder
	for _, v := range vals {
		fmt.Fprintf(&b, "%d=%s ", int64(v), v.String())
	}
	return b.String()
}

func main() {
	fmt.Println(Sum([]int{1, 2, 3}))
	fmt.Println(Sum([]Celsius{20.5, 21.5}))

	hot := Filter(Temps{18, 25, 31}, func(c Celsius) bool { return c > 20 })
	fmt.Printf("%T: %v\n", hot, hot) // still Temps, so String() works

	fmt.Println(Describe([]Status{2, 0, 1}))
}
```

Output:

```text
6
42
main.Temps: 25.0°C 31.0°C
0=todo 1=doing 2=done
```

### 2. A generic priority queue

```go
type Heap[T any] struct {
	data []T
	less func(a, b T) bool
}

func NewHeap[T any](less func(a, b T) bool) *Heap[T] { return &Heap[T]{less: less} }

func NewMinHeap[T cmp.Ordered]() *Heap[T] {
	return NewHeap(func(a, b T) bool { return a < b })
}

func (h *Heap[T]) Len() int { return len(h.data) }

func (h *Heap[T]) Push(v T) {
	h.data = append(h.data, v)
	for i := len(h.data) - 1; i > 0; {
		p := (i - 1) / 2
		if !h.less(h.data[i], h.data[p]) {
			break
		}
		h.data[i], h.data[p] = h.data[p], h.data[i]
		i = p
	}
}

func (h *Heap[T]) Pop() (T, bool) {
	var zero T
	if len(h.data) == 0 {
		return zero, false
	}
	top, last := h.data[0], len(h.data)-1
	h.data[0] = h.data[last]
	h.data[last] = zero // drop the reference so the GC can collect it
	h.data = h.data[:last]
	for i := 0; ; {
		l, r, m := 2*i+1, 2*i+2, i
		if l < len(h.data) && h.less(h.data[l], h.data[m]) {
			m = l
		}
		if r < len(h.data) && h.less(h.data[r], h.data[m]) {
			m = r
		}
		if m == i {
			break
		}
		h.data[i], h.data[m] = h.data[m], h.data[i]
		i = m
	}
	return top, true
}

// Methods can't add type parameters, so this is a function.
func Drain[T, U any](h *Heap[T], f func(T) U) []U {
	var out []U
	for h.Len() > 0 {
		v, _ := h.Pop()
		out = append(out, f(v))
	}
	return out
}

type Task struct {
	Name     string
	Priority int
}

func main() {
	ints := NewMinHeap[int]()
	for _, v := range []int{5, 1, 4, 2, 3} {
		ints.Push(v)
	}
	fmt.Println(Drain(ints, func(v int) int { return v }))

	tasks := NewHeap(func(a, b Task) bool { return a.Priority > b.Priority }) // max-heap
	tasks.Push(Task{"write docs", 1})
	tasks.Push(Task{"fix prod", 9})
	tasks.Push(Task{"review PR", 5})
	fmt.Println(Drain(tasks, func(t Task) string { return t.Name }))
}
```

Output:

```text
[1 2 3 4 5]
[fix prod review PR write docs]
```

Compare with `container/heap`, which needs five interface methods and `any` conversions on every push and pop.

### 3. Measuring GC-shape stenciling

```go
func SumGeneric[T Number](xs []T) T { /* same loop as SumConcrete */ }

func TotalGeneric[T Shape](xs []T) float64 { // T = *Square: pointer shape
	t := 0.0
	for _, x := range xs {
		t += x.Area() // dispatched through the dictionary
	}
	return t
}

func TotalIface(xs []Shape) float64     { /* x.Area() via interface */ }
func TotalConcrete(xs []*Square) float64 { /* x.Area() direct, inlined */ }
```

`go test -bench=.` over 1000 elements (Apple M1, Go 1.26):

```text
BenchmarkSumConcrete-8     	 3402398	       460.4 ns/op
BenchmarkSumGeneric-8      	 2029833	       496.3 ns/op
BenchmarkAreaConcrete-8    	  832819	      1688 ns/op
BenchmarkAreaGeneric-8     	  329884	      4119 ns/op
BenchmarkAreaInterface-8   	  305764	      3675 ns/op
```

Generic arithmetic over `int` is within 8% of handwritten code. Calling a method on a pointer-shaped `T` is **2.4× slower** than concrete code and no better than a plain interface — because it effectively *is* an indirect call.

### 4. Generic type aliases (Go 1.24)

```go
package set

type Set[T comparable] = map[T]struct{} // alias: interchangeable with the map type

func Of[T comparable](vs ...T) Set[T] {
	s := make(Set[T], len(vs))
	for _, v := range vs {
		s[v] = struct{}{}
	}
	return s
}
```

Aliases are mainly for **migrating** types between packages without breaking callers. For a type with its own methods, declare a defined type (`type Set[T comparable] map[T]struct{}`) instead.

---

## Pitfalls

- **Forgetting `~`.** `[T int | float64]` rejects `type Score int`. This is the most common generic API bug.
- **Over-generalizing.** A function with three type parameters and a 20-line constraint is harder to read than two concrete versions.
- **Expecting zero-cost abstraction with pointer types.** Method calls through pointer-shaped type parameters aren't devirtualized; PGO can sometimes help.
- **Comparable interfaces panicking.** Since Go 1.20, interface types satisfy `comparable`, but `==` on interfaces holding slices or maps panics at runtime.
- **`var zero T` vs `nil`.** You can't write `return nil` for an arbitrary `T`; return `*new(T)` or a named zero variable.
- **Leaking references in containers.** When removing elements from a generic slice-backed structure, zero the vacated slot (as `Pop` does) so the GC can reclaim the value. `slices.Delete` does this since Go 1.22.

---

## See also

- [Functions, structs & interfaces](../basics/04-functions-structs-and-interfaces) — interfaces before generics
- [Iterators: range-over-func](./07-iterators-range-over-func) — generic `iter.Seq[V]` in practice
- [Profiling with pprof](./04-profiling-pprof-and-trace) — measuring before choosing generics for speed

## Official reference

- [Type parameters in the spec](https://go.dev/ref/spec#Type_parameter_declarations)
- [When to use generics](https://go.dev/blog/when-generics)
- [GC shape stenciling design](https://github.com/golang/proposal/blob/master/design/generics-implementation-gcshape.md)

**Next:** [Iterators: range-over-func](./07-iterators-range-over-func)
