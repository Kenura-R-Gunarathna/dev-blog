---
title: "Methods and receivers"
date: 2026-12-02
description: "Attaching methods to types, choosing between value and pointer receivers, how method sets decide interface satisfaction, and methods on non-struct types."
tags: [go, basics, functions]
lang: go
topic: fundamentals
---

# Methods and receivers

A **method** is a function with a special first parameter, the **receiver**, written before the method name. Methods can be declared on any named type defined in the same package — structs, but also `int`, slice, map, and function types. Go has no classes; methods plus [interfaces](../types/02-interfaces) give you the same expressiveness.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func (<i>r</i> <i>T</i>) <i>Name</i>(<i>params</i>) <i>R</i> { … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>func (<i>r</i> *<i>T</i>) <i>Name</i>(<i>params</i>) <i>R</i> { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>type <i>Celsius</i> float64; func (<i>c</i> <i>Celsius</i>) String() string { … }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** — **value receiver**: the method gets a **copy** of the value. Changes to `r` are invisible to the caller.
- **(2)** — **pointer receiver**: the method gets a pointer and can modify the original. No copy of the struct is made.
- **(3)** — methods on a **non-struct** named type. The type must be declared in the same package (you can't add methods to `int` or `time.Time` directly).

---

## Explanation

- **Automatic address-taking:** if `v` is an *addressable* variable of type `T`, `v.PtrMethod()` is shorthand for `(&v).PtrMethod()`. Likewise `p.ValueMethod()` on a `*T` dereferences automatically.
- **Method sets** decide which interfaces a type satisfies:
  - the method set of `T` contains only **value-receiver** methods;
  - the method set of `*T` contains **both** value- and pointer-receiver methods.

  So if any interface method has a pointer receiver, only `*T` implements the interface.
- **Choosing a receiver:** use a pointer when the method mutates the receiver, when the struct is large, or when it contains a `sync.Mutex` (which must not be copied). Otherwise a value receiver is fine. **Be consistent** — if one method needs a pointer, give them all pointer receivers.

---

## Examples

### 1. Value vs pointer receivers

```go
package main

import "fmt"

type Counter struct{ n int }

func (c Counter) IncValue()    { c.n++ } // modifies a copy
func (c *Counter) IncPointer() { c.n++ } // modifies the original
func (c Counter) Get() int     { return c.n }

func main() {
	var c Counter
	c.IncValue()
	fmt.Println("after IncValue:", c.Get())

	c.IncPointer() // Go rewrites this as (&c).IncPointer()
	fmt.Println("after IncPointer:", c.Get())

	p := &c
	fmt.Println("via pointer:", p.Get()) // (*p).Get()
}
```

Output:

```text
after IncValue: 0
after IncPointer: 1
via pointer: 1
```

### 2. Methods on non-struct types

A `String() string` method makes the type implement `fmt.Stringer`, so `fmt` prints it nicely.

```go
package main

import (
	"fmt"
	"strings"
)

type Celsius float64

func (c Celsius) Fahrenheit() float64 { return float64(c)*9/5 + 32 }
func (c Celsius) String() string      { return fmt.Sprintf("%.1f°C", float64(c)) }

type Tags []string

func (t Tags) Has(s string) bool { return strings.Contains(strings.Join(t, ","), s) }

func main() {
	temp := Celsius(21.5)
	fmt.Println(temp, "=", temp.Fahrenheit(), "°F")

	tags := Tags{"go", "basics"}
	fmt.Println(tags.Has("go"), tags.Has("rust"))
}
```

Output:

```text
21.5°C = 70.7 °F
true false
```

### 3. Method sets and interfaces

`*Dog` has a pointer-receiver `Speak`, so a plain `Dog` value doesn't satisfy `Speaker`:

```go
package main

import "fmt"

type Speaker interface{ Speak() string }

type Dog struct{ name string }

func (d *Dog) Speak() string { return d.name + " says woof" }

func main() {
	var s Speaker = Dog{"Rex"}
	fmt.Println(s.Speak())
}
```

Compiler error:

```text
./main.go:12:18: cannot use Dog{…} (value of struct type Dog) as Speaker value in variable declaration: Dog does not implement Speaker (method Speak has pointer receiver)
```

The fix is to store a pointer: `var s Speaker = &Dog{"Rex"}`.

### 4. Method values and method expressions

```go
package main

import "fmt"

type Point struct{ X, Y int }

func (p Point) Add(q Point) Point { return Point{p.X + q.X, p.Y + q.Y} }

func main() {
	a := Point{1, 2}

	addToA := a.Add // method value: receiver bound now
	fmt.Println(addToA(Point{10, 10}))

	add := Point.Add // method expression: receiver is the first param
	fmt.Println(add(Point{5, 5}, Point{1, 1}))
}
```

Output:

```text
{11 12}
{6 6}
```

---

## Notes / Pitfalls

- **Map elements aren't addressable:** `m["k"].IncPointer()` fails to compile. Store pointers in the map (`map[string]*Counter`) or read-modify-write.
- **Copying a value with a mutex** (`go vet` reports "passes lock by value") is a bug — use pointer receivers on such types.
- **Nil pointer receivers are legal.** A pointer-receiver method can be called on a `nil` `*T` and may handle it (`if t == nil { return 0 }`), which is useful for linked lists and trees.
- **No methods on types from other packages.** Wrap them: `type MyTime time.Time` or embed in a struct.

---

## See also

- [Structs and embedding](../types/01-structs-and-embedding) — promoted methods via embedding
- [Interfaces](../types/02-interfaces) — implicit satisfaction and method sets in practice
- [Functions and multiple returns](./01-functions-and-multiple-returns)

Next: [Arrays and slices](../collections/01-arrays-and-slices)
