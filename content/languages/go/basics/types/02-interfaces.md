---
title: "Interfaces"
date: 2026-12-02
description: "Implicit interface satisfaction in Go, any, type assertions and type switches, the nil-interface gotcha, and why small interfaces like io.Reader win."
tags: [go, basics, types]
lang: go
topic: fundamentals
---

# Interfaces

An **interface** is a set of method signatures. Any type that has those methods **automatically** satisfies the interface — there is no `implements` keyword. This lets you define interfaces where they're *used*, decoupling packages without them knowing about each other.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>type <i>Shape</i> interface { Area() float64 }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>var <i>x</i> any  <span style="opacity:.6">// = interface{}</span></code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since Go 1.18</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>, <i>ok</i> := <i>x</i>.(<i>T</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>switch <i>v</i> := <i>x</i>.(type) { case <i>T1</i>: … case <i>T2</i>, <i>T3</i>: … default: … }</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — an interface type with one method. Interfaces can also embed other interfaces (`io.ReadWriter` = `Reader` + `Writer`).
- **(2)** — `any` is an alias for the empty interface `interface{}`, satisfied by every type.
- **(3)** — a **type assertion**: extracts the concrete `T` (or checks for another interface). Without `, ok`, a failed assertion panics.
- **(4)** — a **type switch**: branches on the dynamic type. In a single-type `case`, `v` has that type; in a multi-type `case`, `v` stays the interface type.

---

## Explanation

- An interface value is a pair: **(dynamic type, dynamic value)**. Calling a method dispatches to the dynamic type's implementation.
- An interface value is `nil` only when **both** parts are nil. Storing a `nil` `*T` in an interface gives a **non-nil** interface — the most famous Go gotcha (example 4).
- **Accept interfaces, return concrete types.** Functions should take the smallest interface they need (`io.Reader`, not `*os.File`), and return structs so callers get the full API.
- Keep interfaces **small** — one or two methods. `io.Reader`, `io.Writer`, `fmt.Stringer` and `error` are each a single method, which is why so many types implement them.

---

## Examples

### 1. Implicit satisfaction and polymorphism

```go
package main

import (
	"fmt"
	"math"
)

type Shape interface {
	Area() float64
}

type Circle struct{ R float64 }
type Square struct{ S float64 }

func (c Circle) Area() float64 { return math.Pi * c.R * c.R }
func (s Square) Area() float64 { return s.S * s.S }

func total(shapes ...Shape) float64 {
	sum := 0.0
	for _, s := range shapes {
		sum += s.Area()
	}
	return sum
}

func main() {
	fmt.Printf("%.2f\n", total(Circle{1}, Square{2}))
}
```

Output:

```text
7.14
```

### 2. Type assertions and type switches

```go
package main

import "fmt"

func describe(x any) string {
	switch v := x.(type) {
	case nil:
		return "nil"
	case int:
		return fmt.Sprintf("int doubled = %d", v*2)
	case string:
		return fmt.Sprintf("string of length %d", len(v))
	case fmt.Stringer:
		return "Stringer: " + v.String()
	default:
		return fmt.Sprintf("other %T", v)
	}
}

type ID int

func (i ID) String() string { return fmt.Sprintf("ID-%03d", int(i)) }

func main() {
	for _, x := range []any{21, "gopher", ID(7), 3.5, nil} {
		fmt.Println(describe(x))
	}

	var x any = "hello"
	if n, ok := x.(int); !ok {
		fmt.Println("not an int; n =", n)
	}
}
```

Output:

```text
int doubled = 42
string of length 6
Stringer: ID-007
other float64
nil
not an int; n = 0
```

### 3. Small interfaces: `io.Reader` and `io.Writer`

Anything that reads bytes can feed anything that writes bytes. Here a `strings.Reader` is copied into a custom writer that counts bytes.

```go
package main

import (
	"fmt"
	"io"
	"os"
	"strings"
)

type CountingWriter struct {
	W io.Writer
	N int
}

func (c *CountingWriter) Write(p []byte) (int, error) {
	n, err := c.W.Write(p)
	c.N += n
	return n, err
}

func main() {
	src := strings.NewReader("interfaces compose nicely\n")
	cw := &CountingWriter{W: os.Stdout}

	if _, err := io.Copy(cw, src); err != nil {
		fmt.Println("error:", err)
	}
	fmt.Println("bytes written:", cw.N)
}
```

Output:

```text
interfaces compose nicely
bytes written: 26
```

### 4. The nil interface gotcha

```go
package main

import "fmt"

type MyErr struct{}

func (*MyErr) Error() string { return "my error" }

func mayFail(fail bool) error {
	var p *MyErr // nil pointer
	if fail {
		p = &MyErr{}
	}
	return p // WRONG: wraps a nil *MyErr in a non-nil error
}

func main() {
	err := mayFail(false)
	fmt.Println(err == nil) // surprise!
	fmt.Printf("%T %v\n", err, err == (*MyErr)(nil))
}
```

Output:

```text
false
*main.MyErr true
```

The fix: return a literal `nil` on the success path (`if !fail { return nil }`), never a typed nil pointer.

### 5. Compile-time interface check

A blank assignment makes the compiler verify a type implements an interface:

```go
package main

import "io"

type Sink struct{}

var _ io.Writer = Sink{} // fails: Sink has no Write method

func main() {}
```

Compiler error:

```text
./main.go:7:19: cannot use Sink{} (value of struct type Sink) as io.Writer value in variable declaration: Sink does not implement io.Writer (missing method Write)
```

---

## Notes / Pitfalls

- **Don't define interfaces "just in case".** Write the concrete type first; extract an interface when a second implementation (or a test fake) actually needs it.
- **Define interfaces in the consumer package**, not next to the implementation. That keeps them small and avoids import cycles.
- **Interface values holding pointers vs values:** method sets matter — see [methods and receivers](../functions/05-methods-and-receivers).
- **`any` gives up type safety.** Prefer [generics](./03-generics) when the function works over many types but should keep them consistent.
- **Comparing interfaces** with `==` panics at runtime if the dynamic types are equal but not comparable (e.g. two slices).

---

## See also

- [Structs and embedding](./01-structs-and-embedding)
- [Generics](./03-generics)
- [Mocks, fakes and httptest](../testing/04-mocks-fakes-and-httptest) — interfaces as test seams
- [Error handling](../06-error-handling) — the `error` interface

Next: [Generics](./03-generics)
