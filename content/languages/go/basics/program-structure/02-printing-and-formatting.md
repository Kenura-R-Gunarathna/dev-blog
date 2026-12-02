---
title: "Printing & formatting"
date: 2026-12-02
description: "The fmt package: Print vs Println vs Printf, Sprintf and Fprintf, the most useful verbs, width/precision/flags, and the Stringer interface."
tags: [go, basics, fmt]
lang: go
topic: fundamentals
---

# Printing & formatting

The `fmt` package handles all formatted I/O. Its functions come in families: **`Print*`** writes to stdout, **`Sprint*`** returns a string, **`Fprint*`** writes to any `io.Writer`, and **`Errorf`** builds an `error`. Each family has a plain, `ln` and `f` (format string) variant.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fmt.Print(<i>args…</i>)</code> &nbsp; <code>fmt.Println(<i>args…</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fmt.Printf(<i>format</i>, <i>args…</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>s := fmt.Sprintf(<i>format</i>, <i>args…</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>fmt.Fprintf(<i>w io.Writer</i>, <i>format</i>, <i>args…</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>err := fmt.Errorf("ctx: %w", <i>err</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** `Print` adds spaces only *between operands when neither is a string*; `Println` always adds spaces between operands and a trailing newline.
- **(2)** `Printf` follows a format string with `%` verbs. It **never** adds a newline — put `\n` yourself.
- **(3)** `Sprintf` returns the result instead of printing it.
- **(4)** `Fprintf` writes to a file, `os.Stderr`, a `strings.Builder`, an HTTP response…
- **(5)** `Errorf` creates an error; `%w` wraps another error so `errors.Is`/`errors.As` can find it.

---

## Explanation

### Common verbs

| Verb | Meaning | `Printf(verb, x)` → |
|---|---|---|
| `%v` | default format | `{Ada 36}` |
| `%+v` | adds struct field names | `{Name:Ada Age:36}` |
| `%#v` | Go-syntax representation | `main.User{Name:"Ada", Age:36}` |
| `%T` | type of the value | `main.User` |
| `%d` | integer, base 10 | `42` |
| `%b` `%o` `%x` `%X` | binary, octal, hex | `101010` `52` `2a` `2A` |
| `%s` | string / `[]byte` | `go` |
| `%q` | quoted, escaped string | `"go\n"` |
| `%f` `%e` `%g` | float: decimal, exponent, shortest | `3.141593` `3.141593e+00` `3.141592653589793` |
| `%t` | bool | `true` |
| `%p` | pointer address | `0xc000012345` |
| `%c` `%U` | rune as char / Unicode code point | `é` `U+00E9` |
| `%%` | a literal percent sign | `%` |

### Width, precision and flags

`%[flags][width][.precision]verb` — e.g. `%-10s`, `%08.3f`, `%+d`.

- **width** — minimum number of runes; padded with spaces on the left (right-aligns).
- **`-`** — left-align (pad on the right). **`0`** — pad numbers with zeros. **`+`** — always print the sign. **`#`** — alternate form (`0x` prefix for `%x`).
- **`.precision`** — digits after the point for `%f`/`%e`, max characters for `%s`.
- **`*`** — take width or precision from the argument list: `%*d`.

---

## Examples

### 1. `Print` vs `Println` vs `Printf`

```go
package main

import "fmt"

func main() {
	fmt.Print("a", "b", 1, 2, "\n")
	fmt.Println("a", "b", 1, 2)
	fmt.Printf("%s-%s %d+%d\n", "a", "b", 1, 2)
}
```

Output:

```text
ab1 2
a b 1 2
a-b 1+2
```

### 2. Verbs on a struct

```go
package main

import "fmt"

type User struct {
	Name string
	Age  int
}

func main() {
	u := User{"Ada", 36}
	fmt.Printf("%v\n%+v\n%#v\n%T\n", u, u, u, u)
	fmt.Printf("%q %x %X %#x %b %o\n", "go\n", 42, 42, 42, 42, 42)
	fmt.Printf("%f %.2f %e %g\n", 3.14159, 3.14159, 1234.5678, 0.000012)
	fmt.Printf("%t %c %U %d%%\n", true, 'é', 'é', 50)
}
```

Output:

```text
{Ada 36}
{Name:Ada Age:36}
main.User{Name:"Ada", Age:36}
main.User
"go\n" 2a 2A 0x2a 101010 52
3.141590 3.14 1.234568e+03 1.2e-05
true é U+00E9 50%
```

### 3. Width, alignment and padding — printing a table

```go
package main

import "fmt"

func main() {
	items := []struct {
		name  string
		price float64
		qty   int
	}{{"apple", 0.5, 12}, {"watermelon", 3.25, 1}}

	fmt.Printf("|%-12s|%8s|%5s|\n", "item", "price", "qty")
	for _, it := range items {
		fmt.Printf("|%-12s|%8.2f|%05d|\n", it.name, it.price, it.qty)
	}
	fmt.Printf("[%+d] [%+d] [%.3s] [%*d]\n", 5, -5, "golang", 6, 42)
}
```

Output:

```text
|item        |   price|  qty|
|apple       |    0.50|00012|
|watermelon  |    3.25|00001|
[+5] [-5] [gol] [    42]
```

### 4. `Sprintf`, `Fprintf` and `Errorf`

```go
package main

import (
	"errors"
	"fmt"
	"os"
)

var ErrNotFound = errors.New("not found")

func main() {
	label := fmt.Sprintf("user-%03d", 7)
	fmt.Fprintln(os.Stdout, "label:", label)

	err := fmt.Errorf("load %s: %w", label, ErrNotFound)
	fmt.Println(err)
	fmt.Println(errors.Is(err, ErrNotFound))
}
```

Output:

```text
label: user-007
load user-007: not found
true
```

### 5. Custom output with the `Stringer` interface

Any type with a `String() string` method is printed using it by `%v`, `%s` and `Println`.

```go
package main

import "fmt"

type Celsius float64

func (c Celsius) String() string { return fmt.Sprintf("%.1f°C", float64(c)) }

func main() {
	t := Celsius(21.456)
	fmt.Println(t)
	fmt.Printf("%v | %s | %.2f\n", t, t, float64(t))
}
```

Output:

```text
21.5°C
21.5°C | 21.5°C | 21.46
```

---

## Notes / Pitfalls

- **Wrong verb or argument count doesn't fail compilation** — it prints markers like `%!d(string=hi)` or `%!s(MISSING)`. Run `go vet`, which catches these.
- **Infinite recursion in `String()`:** `fmt.Sprintf("%v", c)` inside `c`'s own `String()` calls itself forever. Convert to the underlying type first (as above).
- **`%v` on a pointer to a struct** prints `&{Ada 36}`; on other pointers it prints the address.
- **`Println` with a pointer receiver `String()`** only uses it when you pass a pointer.
- For logging, prefer `log/slog` over hand-rolled `Printf` calls.

---

## See also

- [Hello world, packages & main](./01-hello-world-packages-and-main)
- [Building strings & strconv](../strings/03-building-strings-and-strconv) — `strings.Builder`, `strconv`
- [Error handling quick reference](../06-error-handling) — `%w`, `errors.Is`, `errors.As`

Next: [Comments & godoc](./03-comments-and-godoc)
