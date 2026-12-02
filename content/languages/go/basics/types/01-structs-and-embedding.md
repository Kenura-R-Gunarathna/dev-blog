---
title: "Structs and embedding"
date: 2026-12-02
description: "Defining Go structs, composite literals, anonymous structs, field tags, embedding with field and method promotion, and struct comparison."
tags: [go, basics, types]
lang: go
topic: fundamentals
---

# Structs and embedding

A **struct** groups named fields into a single value. Go has no inheritance; instead you **embed** one type inside another, and the embedded type's fields and methods are *promoted* so they can be accessed as if declared on the outer type. This is composition, not subclassing.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>type <i>T</i> struct { <i>Name</i> string; <i>Age</i> int }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>{<i>Name</i>: "a", <i>Age</i>: 3}  ·  &amp;<i>T</i>{…}</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i> := struct{ <i>X</i>, <i>Y</i> int }{1, 2}</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>Field</i> <i>T</i> `json:"field,omitempty"`</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>type <i>Outer</i> struct { <i>Inner</i>; *<i>Other</i> }</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — a struct type. Capitalized fields are **exported** (visible outside the package); lowercase ones are private.
- **(2)** — a **composite literal** with named fields; omitted fields get zero values. `&T{…}` gives a pointer.
- **(3)** — an **anonymous struct**, handy for one-off data such as test tables or JSON payloads.
- **(4)** — a **tag**: a string of metadata read via reflection by packages such as `encoding/json`.
- **(5)** — **embedding**: a field with a type but no name. Its field name is the type name (`Inner`, `Other`).

---

## Explanation

- Prefer **named-field literals** (`T{Name: "a"}`). Positional literals (`T{"a", 3}`) must list every field and break when fields are added.
- Accessing `outer.X` looks for `X` on `Outer` first, then on embedded types (depth by depth). A field on the outer type **shadows** a promoted one; if two embedded types at the same depth both have `X`, `outer.X` is ambiguous and won't compile.
- **Promoted methods** make the outer type satisfy interfaces the embedded type satisfies — but the method's receiver is still the inner value; there is no virtual dispatch back to `Outer`.
- Structs are **comparable** with `==` when all fields are comparable; they compare field by field. A struct containing a slice, map or func is not comparable.

---

## Examples

### 1. Literals, pointers, and zero values

```go
package main

import "fmt"

type Point struct {
	X, Y int
}

type Rect struct {
	Min, Max Point
	Label    string
}

func main() {
	var zero Rect
	fmt.Printf("%+v\n", zero)

	r := Rect{Max: Point{X: 4, Y: 3}, Label: "box"}
	fmt.Printf("%+v\n", r)

	p := &Point{1, 2} // positional, pointer
	p.X = 10          // auto-dereference: same as (*p).X
	fmt.Println(*p, p.X)
}
```

Output:

```text
{Min:{X:0 Y:0} Max:{X:0 Y:0} Label:}
{Min:{X:0 Y:0} Max:{X:4 Y:3} Label:box}
{10 2} 10
```

### 2. Anonymous structs and JSON tags

```go
package main

import (
	"encoding/json"
	"fmt"
)

type User struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Email    string `json:"email,omitempty"`
	Password string `json:"-"` // never serialized
}

func main() {
	u := User{ID: 1, Name: "Ada", Password: "secret"}
	b, _ := json.Marshal(u)
	fmt.Println(string(b))

	resp := struct {
		OK    bool `json:"ok"`
		Count int  `json:"count"`
	}{true, 3}
	b, _ = json.Marshal(resp)
	fmt.Println(string(b))
}
```

Output:

```text
{"id":1,"name":"Ada"}
{"ok":true,"count":3}
```

### 3. Embedding and promotion

```go
package main

import "fmt"

type Logger struct{ prefix string }

func (l Logger) Log(msg string) { fmt.Println(l.prefix + msg) }

type Server struct {
	Logger // embedded: fields and methods promoted
	Addr   string
}

func main() {
	s := Server{Logger: Logger{prefix: "[srv] "}, Addr: ":8080"}
	s.Log("listening on " + s.Addr) // promoted method
	fmt.Println(s.prefix)           // promoted field
	s.Logger.Log("explicit access") // the embedded field by type name
}
```

Output:

```text
[srv] listening on :8080
[srv] 
[srv] explicit access
```

### 4. Shadowing and "no virtual dispatch"

```go
package main

import "fmt"

type Animal struct{}

func (Animal) Name() string    { return "animal" }
func (a Animal) Hello() string { return "I am an " + a.Name() }

type Dog struct{ Animal }

func (Dog) Name() string { return "dog" } // shadows Animal.Name

func main() {
	d := Dog{}
	fmt.Println(d.Name())  // Dog's own method
	fmt.Println(d.Hello()) // promoted; calls Animal.Name, not Dog.Name
}
```

Output:

```text
dog
I am an animal
```

### 5. Comparing structs

```go
package main

import "fmt"

type Key struct {
	Region string
	ID     int
}

func main() {
	a := Key{"eu", 7}
	b := Key{"eu", 7}
	fmt.Println(a == b)

	seen := map[Key]bool{a: true} // comparable structs work as map keys
	fmt.Println(seen[Key{"eu", 7}], seen[Key{"us", 7}])
}
```

Output:

```text
true
true false
```

---

## Notes / Pitfalls

- **Embedding a pointer** (`*Logger`) means the zero value has a `nil` embedded field; calling a promoted method that touches fields will panic.
- **Embedding exposes the whole API.** Embedding `sync.Mutex` in an exported struct makes `Lock`/`Unlock` part of your public API — use a named field (`mu sync.Mutex`) instead.
- **Tags must be exact.** `json: "id"` (with a space) is silently ignored; `go vet` catches malformed tags.
- **Empty struct** `struct{}` occupies zero bytes — useful for sets and signal channels.

---

## See also

- [Methods and receivers](../functions/05-methods-and-receivers)
- [Interfaces](./02-interfaces) — embedding interfaces in interfaces
- [Maps](../collections/03-maps) — struct keys and the map-of-structs gotcha

Next: [Interfaces](./02-interfaces)
