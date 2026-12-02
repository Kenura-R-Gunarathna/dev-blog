---
title: "Building strings & strconv"
date: 2026-12-02
description: "Why += in a loop is slow, building strings efficiently with strings.Builder and bytes.Buffer, when Sprintf is fine, and converting values with strconv."
tags: [go, basics, strings]
lang: go
topic: fundamentals
---

# Building strings & `strconv`

Because strings are immutable, every `s += x` allocates a **new** string and copies everything built so far — in a loop that's O(n²). For incremental building, Go gives you **`strings.Builder`** (and `bytes.Buffer` for byte-oriented work). For converting numbers and booleans to and from text, use **`strconv`**, which is faster and more explicit than `fmt`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>var sb strings.Builder; sb.WriteString(<i>s</i>); sb.String()</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>var buf bytes.Buffer; buf.WriteString(<i>s</i>); buf.Bytes()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>s := fmt.Sprintf(<i>format</i>, <i>args…</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>strconv.Itoa(<i>n</i>)</code> &nbsp; <code>n, err := strconv.Atoi(<i>s</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1) `strings.Builder`** — append-only, zero value ready to use, `String()` returns the result **without copying**. Also has `WriteByte`, `WriteRune`, `Grow`, `Len`, `Reset`.
- **(2) `bytes.Buffer`** — a read/write buffer of bytes. Use it when you also need to *read* back, or need an `io.Reader`.
- **(3) `Sprintf`** — convenient for one-off formatting; slower than `strconv` because it parses the format string and boxes arguments.
- **(4) `strconv`** — conversions between strings and basic types. Parse functions return an `error`; format functions can't fail.

---

## Explanation

Both `strings.Builder` and `bytes.Buffer` implement `io.Writer`, so you can `fmt.Fprintf` straight into them. If you know the final size, call `sb.Grow(n)` once to avoid re-allocations.

Key `strconv` functions:

| Direction | Function | Example |
|---|---|---|
| int → string | `Itoa`, `FormatInt(i, base)` | `FormatInt(255, 16)` → `"ff"` |
| string → int | `Atoi`, `ParseInt(s, base, bits)` | `ParseInt("-42", 10, 64)` |
| float → string | `FormatFloat(f, fmt, prec, bits)` | `FormatFloat(3.14159, 'f', 2, 64)` → `"3.14"` |
| string → float | `ParseFloat(s, bits)` | `ParseFloat("1e3", 64)` |
| bool | `FormatBool`, `ParseBool` | accepts `1 t T TRUE true True` |
| quoting | `Quote`, `Unquote`, `QuoteToASCII` | `Quote("hi\n")` → `"\"hi\\n\""` |
| append forms | `AppendInt`, `AppendFloat`, `AppendQuote` | write into an existing `[]byte` with no extra allocation |

---

## Examples

### 1. The cost of `+=` in a loop

```go
package main

import (
	"fmt"
	"strings"
	"testing"
)

const n = 1000

func concat() string {
	s := ""
	for i := 0; i < n; i++ {
		s += "x"
	}
	return s
}

func builder() string {
	var sb strings.Builder
	sb.Grow(n)
	for i := 0; i < n; i++ {
		sb.WriteString("x")
	}
	return sb.String()
}

func main() {
	fmt.Println("allocs with +=     :", testing.AllocsPerRun(10, func() { concat() }))
	fmt.Println("allocs with Builder:", testing.AllocsPerRun(10, func() { builder() }))
}
```

Output:

```text
allocs with +=     : 999
allocs with Builder: 1
```

A handful of `+` concatenations outside a loop (`a + "/" + b`) is fine — the compiler does them in one allocation.

### 2. `strings.Builder` with `Fprintf`

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	var sb strings.Builder
	sb.WriteString("Scores:\n")
	for i, score := range []int{90, 72, 85} {
		fmt.Fprintf(&sb, "  #%d: %3d\n", i+1, score)
	}
	sb.WriteByte('-')
	sb.WriteRune('✓')
	fmt.Println(sb.String())
	fmt.Println("length:", sb.Len())
}
```

Output:

```text
Scores:
  #1:  90
  #2:  72
  #3:  85
-✓
length: 42
```

### 3. `bytes.Buffer` — write then read

```go
package main

import (
	"bytes"
	"fmt"
)

func main() {
	var buf bytes.Buffer
	buf.WriteString("line one\n")
	buf.Write([]byte("line two\n"))

	first, _ := buf.ReadString('\n')
	fmt.Printf("read: %q\n", first)
	fmt.Printf("left: %q (%d bytes)\n", buf.String(), buf.Len())
}
```

Output:

```text
read: "line one\n"
left: "line two\n" (9 bytes)
```

### 4. `strconv` round trips

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	s := strconv.Itoa(-42) + "|" + strconv.FormatInt(255, 2) + "|" + strconv.FormatInt(255, 16)
	fmt.Println(s)

	n, err := strconv.Atoi(" 7")
	fmt.Println(n, err)

	f, _ := strconv.ParseFloat("3.14159", 64)
	fmt.Println(strconv.FormatFloat(f, 'f', 2, 64), strconv.FormatFloat(f, 'e', 3, 64),
		strconv.FormatFloat(f, 'f', -1, 64))

	b, err := strconv.ParseBool("T")
	fmt.Println(b, err)

	q := strconv.Quote("tab\there \"quoted\"")
	fmt.Println(q)
	u, _ := strconv.Unquote(q)
	fmt.Println(u)

	buf := []byte("id=")
	buf = strconv.AppendInt(buf, 1234, 10)
	fmt.Println(string(buf))
}
```

Output:

```text
-42|11111111|ff
0 strconv.Atoi: parsing " 7": invalid syntax
3.14 3.142e+00 3.14159
true <nil>
"tab\there \"quoted\""
tab	here "quoted"
id=1234
```

### 5. Handling parse errors properly

```go
package main

import (
	"errors"
	"fmt"
	"strconv"
)

func main() {
	for _, in := range []string{"42", "abc", "99999999999999999999"} {
		n, err := strconv.ParseInt(in, 10, 64)
		var numErr *strconv.NumError
		switch {
		case err == nil:
			fmt.Println("ok:", n)
		case errors.Is(err, strconv.ErrRange):
			fmt.Println("too big:", in)
		case errors.As(err, &numErr):
			fmt.Printf("bad input %q (func %s)\n", numErr.Num, numErr.Func)
		}
	}
}
```

Output:

```text
ok: 42
bad input "abc" (func ParseInt)
too big: 99999999999999999999
```

---

## Notes / Pitfalls

- **Don't copy a non-empty `strings.Builder`** by value — it panics (`strings: illegal use of non-zero Builder copied by value`). Pass `*strings.Builder`.
- **`Atoi` doesn't trim spaces.** Call `strings.TrimSpace` first.
- **`bytes.Buffer.Bytes()`** returns a slice aliasing the buffer; it's invalidated by the next write.
- **`fmt.Sprint(n)` vs `strconv.Itoa(n)`** give the same string, but `strconv` is several times faster in hot paths.
- **Joining a slice?** `strings.Join(parts, ", ")` is simpler than a Builder loop and pre-sizes the result.

---

## See also

- [Strings, bytes & runes](./01-strings-bytes-and-runes)
- [The `strings` package cookbook](./02-strings-package-cookbook)
- [Numbers & conversions](../variables-and-types/03-numbers-and-conversions) — more `strconv` parsing
- [Printing & formatting](../program-structure/02-printing-and-formatting)

Next: [The three forms of for](../loops/01-the-three-forms-of-for)
