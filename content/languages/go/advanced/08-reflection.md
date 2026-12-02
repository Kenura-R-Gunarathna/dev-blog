---
title: "Reflection"
date: 2026-12-02
description: "Inspecting and modifying values at runtime with reflect.Type and reflect.Value, parsing struct tags, settability rules, costs, and when to avoid reflection."
tags: [go, advanced, reflection]
lang: go
topic: advanced
---

# Reflection

The `reflect` package lets a program examine types and manipulate values whose types aren't known at compile time. It powers `encoding/json`, `fmt`, `database/sql` scanners, and config loaders. It's also slow, verbose, and turns compile errors into runtime panics — so use it at the edges of a program, never in the middle of business logic.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>reflect.TypeOf(<i>x</i>) reflect.Type</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>reflect.ValueOf(<i>x</i>) reflect.Value</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>reflect.TypeFor[<i>T</i>]() reflect.Type</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.22</span>
  </div>
  <div class="syntax-row">
    <code>reflect.ValueOf(&amp;<i>x</i>).Elem().Field(<i>i</i>).Set<i>Kind</i>(...)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code><i>field</i>.Tag.Get("<i>key</i>") / <i>field</i>.Tag.Lookup("<i>key</i>")</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. The dynamic **type** of an interface value: name, kind, fields, methods, element type.
2. The dynamic **value**: read it, call methods, and (if settable) modify it.
3. Type of `T` without needing a value — works for interface types like `error`.
4. Modify a field: reflect through a **pointer** and call `Elem()` to get an addressable value.
5. Read struct tags. `Lookup` distinguishes "absent" from "empty".

---

## Explanation

**Laws of reflection:**

1. Reflection goes from an interface value to a reflection object (`TypeOf`, `ValueOf` take `any`).
2. Reflection goes from a reflection object back to an interface value (`v.Interface()`).
3. To modify a reflection object, the value must be **settable**.

**Type vs Kind.** `Type` is the exact type (`main.UserID`); `Kind` is the underlying category (`reflect.Int64`). Switch on `Kind` to handle all integer-like types at once; compare `Type` to match a specific one.

**Settability.** `reflect.ValueOf(x)` holds a **copy** of `x`; setting it would be pointless, so it panics. `reflect.ValueOf(&x).Elem()` refers to `x` itself — `CanSet()` is true for its exported fields. Unexported fields are readable via `Field(i)` but never settable (without `unsafe`).

**Struct tags** are raw strings with the conventional format `` `key:"value" key2:"value2"` ``. `Tag.Get` parses that format; anything after a comma (`json:"name,omitempty"`) is the library's own convention to split.

**Cost.** Every reflective operation goes through runtime type descriptors and dynamic checks; `FieldByName` does a linear name search. Values often escape to the heap via `any`. Expect 5–50× slower than direct code. Libraries mitigate this by caching per-type metadata (field index, parsed tags) in a `sync.Map` keyed by `reflect.Type`.

**When to avoid it:**

- When an interface with methods would do (`Validate() error` instead of reflecting over tags).
- When generics can express it (`func Max[T cmp.Ordered]`).
- When code generation (`go generate`, see [build tooling](./10-build-tooling-tags-embed-and-generate)) can produce the boilerplate at build time — e.g. `easyjson`, `sqlc`, `stringer`.

---

## Examples

### 1. Inspecting types and values

```go
package main

import (
	"fmt"
	"reflect"
)

type User struct {
	Name  string
	Age   int
	email string // unexported
}

func (u User) Greet() string { return "hi " + u.Name }

func main() {
	u := User{"Ada", 36, "ada@example.com"}
	t := reflect.TypeOf(u)
	v := reflect.ValueOf(u)

	fmt.Println("type:", t, "kind:", t.Kind(), "fields:", t.NumField(), "methods:", t.NumMethod())
	for i := range t.NumField() {
		f := t.Field(i)
		fmt.Printf("  %-5s %-6s exported=%-5v value=%v\n",
			f.Name, f.Type, f.IsExported(), v.Field(i))
	}

	var x any = []int{1, 2}
	fmt.Println(reflect.TypeOf(x).Kind(), reflect.TypeOf(x).Elem())
	fmt.Println(reflect.TypeOf(&u).Kind(), reflect.TypeOf(&u).Elem().Name())
	fmt.Println(reflect.TypeFor[error]().Kind())
}
```

Output:

```text
type: main.User kind: struct fields: 3 methods: 1
  Name  string exported=true  value=Ada
  Age   int    exported=true  value=36
  email string exported=false value=ada@example.com
slice int
ptr User
interface
```

### 2. A tag-driven config loader

```go
type Config struct {
	Host    string `env:"HOST" default:"localhost"`
	Port    int    `env:"PORT" default:"8080"`
	Debug   bool   `env:"DEBUG"`
	Ignored string `env:"-"`
}

func Load(dst any) error {
	rv := reflect.ValueOf(dst)
	if rv.Kind() != reflect.Pointer || rv.Elem().Kind() != reflect.Struct {
		return fmt.Errorf("Load: want pointer to struct, got %T", dst)
	}
	sv := rv.Elem() // addressable, so exported fields are settable
	st := sv.Type()

	for i := range st.NumField() {
		field := st.Field(i)
		key, ok := field.Tag.Lookup("env")
		if !ok || key == "-" || !field.IsExported() {
			continue
		}
		raw, set := os.LookupEnv(key)
		if !set {
			raw = field.Tag.Get("default")
		}
		if raw == "" {
			continue
		}
		fv := sv.Field(i)
		switch fv.Kind() {
		case reflect.String:
			fv.SetString(raw)
		case reflect.Int, reflect.Int64:
			n, err := strconv.ParseInt(raw, 10, 64)
			if err != nil {
				return fmt.Errorf("%s: %w", key, err)
			}
			fv.SetInt(n)
		case reflect.Bool:
			b, err := strconv.ParseBool(raw)
			if err != nil {
				return fmt.Errorf("%s: %w", key, err)
			}
			fv.SetBool(b)
		default:
			return fmt.Errorf("%s: unsupported kind %s", key, fv.Kind())
		}
	}
	return nil
}

func main() {
	os.Setenv("PORT", "9090")
	os.Setenv("DEBUG", "true")

	var cfg Config
	if err := Load(&cfg); err != nil {
		fmt.Println("error:", err)
		return
	}
	fmt.Printf("%+v\n", cfg)

	fmt.Println("error:", Load(cfg)) // not a pointer

	os.Setenv("PORT", "eighty")
	fmt.Println("error:", Load(&cfg))
}
```

Output:

```text
{Host:localhost Port:9090 Debug:true Ignored:}
error: Load: want pointer to struct, got main.Config
error: PORT: strconv.ParseInt: parsing "eighty": invalid syntax
```

Switching on `Kind` means a `type Port int` field works too, without listing it.

### 3. Settability

```go
type point struct{ X, Y int }

func main() {
	p := point{1, 2}

	v := reflect.ValueOf(p)
	fmt.Println("CanSet on copy:", v.Field(0).CanSet())

	v = reflect.ValueOf(&p).Elem()
	fmt.Println("CanSet via pointer:", v.Field(0).CanSet())
	v.Field(0).SetInt(42)
	fmt.Println(p)

	defer func() { fmt.Println("panic:", recover()) }()
	reflect.ValueOf(p).Field(1).SetInt(7)
}
```

Output:

```text
CanSet on copy: false
CanSet via pointer: true
{42 2}
panic: reflect: reflect.Value.SetInt using unaddressable value
```

### 4. What reflection costs

```go
func BenchmarkDirect(b *testing.B) {
	for b.Loop() {
		sink = r.A + r.B + r.C
	}
}

func BenchmarkReflect(b *testing.B) {
	for b.Loop() {
		v := reflect.ValueOf(&r).Elem()
		sink = int(v.Field(0).Int() + v.Field(1).Int() + v.Field(2).Int())
	}
}

func BenchmarkReflectByName(b *testing.B) {
	for b.Loop() {
		v := reflect.ValueOf(&r).Elem()
		sink = int(v.FieldByName("A").Int() + v.FieldByName("B").Int() + v.FieldByName("C").Int())
	}
}
```

```text
BenchmarkDirect-8          	507362301	         2.196 ns/op	       0 B/op	       0 allocs/op
BenchmarkReflect-8         	137510395	         8.707 ns/op	       0 B/op	       0 allocs/op
BenchmarkReflectByName-8   	13064962	        92.80 ns/op	       0 B/op	       0 allocs/op
```

Index access is ~4× slower than direct code; name lookup is ~40×. Resolve names to indexes once per type and cache them.

---

## Pitfalls

- **Passing a value instead of a pointer** to something that sets fields — the classic `json.Unmarshal(data, v)` bug. Check `Kind() == reflect.Pointer` and return a clear error.
- **Calling `Elem()` on a nil pointer** gives a zero `Value`; any method on it panics. Check `IsNil()` first.
- **Assuming `Type` equality across named types.** `reflect.TypeOf(UserID(1)) != reflect.TypeOf(int64(1))`; compare `Kind` when you mean "any int64-like".
- **Malformed tags fail silently.** `` `env: "HOST"` `` (space after the colon) makes `Get` return `""`. `go vet`'s `structtag` check catches this.
- **Interface-typed fields.** `Field(i)` on an `any` field returns a `Value` of kind `Interface`; call `.Elem()` to reach the concrete value.
- **Reflection in hot paths.** Cache per-type metadata or generate code instead.

---

## See also

- [Functions, structs & interfaces](../basics/04-functions-structs-and-interfaces) — interfaces, type assertions, and type switches
- [Advanced generics](./06-advanced-generics) — compile-time alternative for many reflection use cases
- [unsafe & cgo](./09-unsafe-and-cgo) — the even sharper tool beneath `reflect`

## Official reference

- [The Laws of Reflection](https://go.dev/blog/laws-of-reflection)
- [`reflect` package](https://pkg.go.dev/reflect)

**Next:** [unsafe & cgo](./09-unsafe-and-cgo)
