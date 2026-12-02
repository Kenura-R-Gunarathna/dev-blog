---
title: "Pointers"
date: 2026-12-02
description: "Taking addresses with &, dereferencing with *, new, nil pointers, automatic dereferencing for struct fields and methods, and when a pointer is the right choice."
tags: [go, basics, pointers]
lang: go
topic: fundamentals
---

# Pointers

A pointer holds the **address** of a value. Go passes everything **by value** (copies), so pointers are how a function modifies its caller's data or avoids copying large structs. Unlike C, Go pointers are memory-safe: there is **no pointer arithmetic**, and the garbage collector keeps the pointee alive as long as any pointer refers to it — returning the address of a local variable is perfectly fine.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>var p *<i>T</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>p := &amp;<i>x</i></code> &nbsp; <code>p := &amp;<i>T</i>{…}</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>*p</code> &nbsp; <code>*p = <i>v</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>p := new(<i>T</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>p.<i>Field</i></code> &nbsp; <code>p.<i>Method</i>()</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** A pointer type. Its zero value is **`nil`**.
- **(2)** `&` takes the address of an addressable value (variable, struct field, slice element) or a composite literal.
- **(3)** `*` dereferences — reads or writes the value the pointer points to. Dereferencing `nil` panics.
- **(4)** `new(T)` allocates a zeroed `T` and returns `*T`. Equivalent to `var v T; p := &v`.
- **(5)** For struct pointers, `p.Field` is shorthand for `(*p).Field`, and methods are called the same way on values and pointers.

---

## Explanation

**When to use a pointer:**

- A function or method must **modify** its argument (pointer receivers: `func (c *Counter) Inc()`).
- The struct is **large** and copying it on every call would be wasteful.
- You need to express **"no value"** (`nil`) distinctly from the zero value — e.g. an optional field in a JSON config.
- The type contains something that **must not be copied** (`sync.Mutex`, `strings.Builder`).

**When not to:** small structs, ints, strings — and **slices, maps, channels and functions**, which already contain internal references. Passing a map lets the callee modify entries without a pointer.

**What `&` can't take:** constants, map elements (`&m["k"]` is illegal because maps move their storage), and the results of function calls (`&f()`).

---

## Examples

### 1. Address, dereference and modify

```go
package main

import "fmt"

func double(n *int) { *n *= 2 }

func main() {
	x := 21
	p := &x
	fmt.Println(*p, p == &x)

	double(&x)
	fmt.Println(x)

	*p = 100
	fmt.Println(x)

	var q *int
	fmt.Println(q == nil, q)
}
```

Output:

```text
21 true
42
100
true <nil>
```

### 2. Value vs pointer parameters

```go
package main

import "fmt"

type Player struct {
	Name  string
	Score int
}

func bonusCopy(p Player) { p.Score += 10 } // modifies a copy
func bonusPtr(p *Player) { p.Score += 10 } // auto-deref: (*p).Score

func main() {
	pl := Player{Name: "Ada"}
	bonusCopy(pl)
	fmt.Println(pl.Score)
	bonusPtr(&pl)
	fmt.Println(pl.Score)
}
```

Output:

```text
0
10
```

### 3. `new`, composite literals and returning local addresses

```go
package main

import "fmt"

type Config struct {
	Port    int
	Verbose bool
}

func defaultConfig() *Config {
	c := Config{Port: 8080} // local variable...
	return &c               // ...safely escapes to the heap
}

func main() {
	n := new(int)
	*n = 7
	fmt.Println(*n)

	c := defaultConfig()
	c.Verbose = true
	fmt.Printf("%+v\n", *c)

	d := &Config{Port: 9000}
	fmt.Printf("%+v %T\n", d, d)
}
```

Output:

```text
7
{Port:8080 Verbose:true}
&{Port:9000 Verbose:false} *main.Config
```

### 4. Optional values with `nil`

```go
package main

import "fmt"

type Options struct {
	Retries *int // nil = "not set", distinct from 0
}

func retries(o Options) int {
	if o.Retries == nil {
		return 3 // default
	}
	return *o.Retries
}

func main() {
	zero := 0
	fmt.Println(retries(Options{}), retries(Options{Retries: &zero}))
}
```

Output:

```text
3 0
```

### 5. Nil dereference and no pointer arithmetic

```go
package main

import "fmt"

type Node struct{ Val int }

func main() {
	var n *Node
	fmt.Println(n == nil)
	fmt.Println(n.Val)
}
```

Output:

```text
true
panic: runtime error: invalid memory address or nil pointer dereference
[signal SIGSEGV: segmentation violation code=0x2 addr=0x0 pc=0x…]
...
```

Pointer arithmetic is rejected at compile time:

```go
package main

func main() {
	a := [3]int{1, 2, 3}
	p := &a[0]
	p++
}
```

Output:

```text
./main.go:6:2: invalid operation: p++ (non-numeric type *int)
```

---

## Notes / Pitfalls

- **Check for `nil`** before dereferencing pointers that may be unset — especially pointers returned alongside an `error`.
- **Pointer to a loop variable:** since Go 1.22 each iteration has a fresh variable, so `&v` inside `for _, v := range` is safe. Before 1.22 every pointer referred to the same variable — see [Loop pitfalls](../loops/04-loop-pitfalls).
- **Don't use `*[]T` or `*map[K]V`** just to modify elements; only use them when the callee must replace the slice header itself (and even then, returning the new slice is more idiomatic).
- **Be consistent with receivers:** if any method on a type needs a pointer receiver, give all its methods pointer receivers.
- The `unsafe` package allows pointer arithmetic, but it opts out of Go's safety guarantees — avoid it in ordinary code.

---

## See also

- [Variables & zero values](./01-variables-and-zero-values) — `nil` as a zero value
- [Functions, structs & interfaces quick reference](../04-functions-structs-and-interfaces) — value vs pointer receivers
- [Loop pitfalls](../loops/04-loop-pitfalls)

Next: [Strings, bytes & runes](../strings/01-strings-bytes-and-runes)
