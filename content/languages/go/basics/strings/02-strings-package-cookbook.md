---
title: "The strings package cookbook"
date: 2026-12-02
description: "Everyday recipes from Go's strings package: searching, splitting, joining, replacing, trimming, case conversion, prefixes, repeating, case-insensitive comparison and Cut."
tags: [go, basics, strings]
lang: go
topic: fundamentals
---

# The `strings` package cookbook

The `strings` package holds the everyday text helpers. They are all plain functions that take a string and **return a new string** (strings are immutable), and they operate on UTF-8 correctly. The `bytes` package mirrors almost the same API for `[]byte`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>strings.Contains(s, sub)</code> &nbsp; <code>strings.Index(s, sub)</code>
    <span class="syntax-num">(1) search</span>
  </div>
  <div class="syntax-row">
    <code>strings.Split(s, sep)</code> &nbsp; <code>strings.Fields(s)</code> &nbsp; <code>strings.Join(parts, sep)</code>
    <span class="syntax-num">(2) split / join</span>
  </div>
  <div class="syntax-row">
    <code>strings.ReplaceAll(s, old, new)</code> &nbsp; <code>strings.TrimSpace(s)</code>
    <span class="syntax-num">(3) transform</span>
  </div>
  <div class="syntax-row">
    <code>before, after, found := strings.Cut(s, sep)</code>
    <span class="syntax-num">(4) <span class="std-badge">since Go 1.18</span></span>
  </div>
</div>

- **(1)** Search functions return a `bool` or a **byte** index (`-1` when not found).
- **(2)** `Split` cuts on an exact separator; `Fields` splits on any run of whitespace and drops empty parts.
- **(3)** Transformations always return a new string.
- **(4)** `Cut` splits around the **first** separator — the cleanest way to parse `key=value`.

---

## Explanation

| Need | Function |
|---|---|
| does it contain / start / end with…? | `Contains`, `ContainsAny`, `ContainsRune`, `HasPrefix`, `HasSuffix` |
| where is it? | `Index`, `LastIndex`, `IndexByte`, `IndexRune`, `IndexAny`, `IndexFunc` |
| how many? | `Count` |
| split | `Split`, `SplitN`, `SplitAfter`, `Fields`, `FieldsFunc`, `Cut` |
| join / repeat | `Join`, `Repeat` |
| replace | `Replace` (with count `n`), `ReplaceAll`, `strings.NewReplacer` |
| trim | `TrimSpace`, `Trim`, `TrimLeft`, `TrimRight`, `TrimPrefix`, `TrimSuffix`, `TrimFunc` |
| case | `ToUpper`, `ToLower`, `EqualFold` |
| iterate lazily | `Lines`, `SplitSeq`, `FieldsSeq` <span class="std-badge">since Go 1.24</span> |

---

## Examples

### 1. Searching

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "go gopher golang"
	fmt.Println(strings.Contains(s, "gopher"), strings.Contains(s, "rust"))
	fmt.Println(strings.Index(s, "go"), strings.LastIndex(s, "go"), strings.Index(s, "x"))
	fmt.Println(strings.Count(s, "go"), strings.Count("five", ""))
	fmt.Println(strings.HasPrefix(s, "go "), strings.HasSuffix(s, "lang"))
	fmt.Println(strings.ContainsAny("hello", "xyz"), strings.IndexRune("chicken", 'k'))
}
```

Output:

```text
true false
0 10 -1
3 5
true true
false 4
```

### 2. Splitting and joining

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Printf("%q\n", strings.Split("a,b,,c", ","))
	fmt.Printf("%q\n", strings.Split("", ","))
	fmt.Printf("%q\n", strings.SplitN("k=v=w", "=", 2))
	fmt.Printf("%q\n", strings.Fields("  one\ttwo \n three  "))
	fmt.Println(strings.Join([]string{"usr", "local", "bin"}, "/"))
}
```

Output:

```text
["a" "b" "" "c"]
[""]
["k" "v=w"]
["one" "two" "three"]
usr/local/bin
```

### 3. Replacing

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "oink oink oink"
	fmt.Println(strings.Replace(s, "oink", "moo", 2))
	fmt.Println(strings.ReplaceAll(s, "oink", "moo"))

	r := strings.NewReplacer("<", "&lt;", ">", "&gt;")
	fmt.Println(r.Replace("<b>bold</b>"))
}
```

Output:

```text
moo moo oink
moo moo moo
&lt;b&gt;bold&lt;/b&gt;
```

### 4. Trimming

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Printf("%q\n", strings.TrimSpace("  \t hi there \n"))
	fmt.Printf("%q\n", strings.Trim("xxhixyx", "xy")) // a *set* of chars
	fmt.Printf("%q\n", strings.TrimLeft("xxhixx", "x"))
	fmt.Printf("%q\n", strings.TrimPrefix("v1.2.3", "v")) // an exact prefix
	fmt.Printf("%q\n", strings.TrimSuffix("photo.jpg", ".jpg"))
	fmt.Printf("%q\n", strings.TrimLeft("aabcab", "ab")) // cutset gotcha
}
```

Output:

```text
"hi there"
"hi"
"hixx"
"1.2.3"
"photo"
"cab"
```

### 5. Case, repeating and case-insensitive comparison

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	fmt.Println(strings.ToUpper("héllo"), strings.ToLower("GoLang"))
	fmt.Println(strings.Repeat("=-", 5))
	fmt.Println(strings.EqualFold("Gopher", "GOPHER"), "Gopher" == "GOPHER")
}
```

Output:

```text
HÉLLO golang
=-=-=-=-=-
true false
```

### 6. `Cut` for key/value parsing

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	for _, line := range []string{"host=localhost", "port = 8080", "debug"} {
		key, val, ok := strings.Cut(line, "=")
		if !ok {
			fmt.Printf("%-6s -> no '=' found\n", line)
			continue
		}
		fmt.Printf("%-6q -> %q\n", strings.TrimSpace(key), strings.TrimSpace(val))
	}

	rest, ok := strings.CutPrefix("Bearer abc123", "Bearer ")
	fmt.Println(rest, ok)
}
```

Output:

```text
"host" -> "localhost"
"port" -> "8080"
debug  -> no '=' found
abc123 true
```

---

## Notes / Pitfalls

- **`Trim`/`TrimLeft`/`TrimRight` take a *cutset*** (any of these characters), not a substring. To remove an exact prefix or suffix, use `TrimPrefix` / `TrimSuffix`.
- **`Split("", ",")` returns `[""]`** — a slice with one empty string, not an empty slice. Check for an empty input first, or use `Fields`.
- **Indexes are byte offsets.** `strings.Index("héllo", "l")` is `3`, not `2`.
- **`ToLower(a) == ToLower(b)`** allocates two strings; `EqualFold` doesn't and handles Unicode case folding.
- **Building in a loop?** Use `strings.Builder` — see the next page.
- `CutPrefix` / `CutSuffix` <span class="std-badge">since Go 1.20</span> combine `HasPrefix` and `TrimPrefix` in one call.

---

## See also

- [Strings, bytes & runes](./01-strings-bytes-and-runes)
- [Building strings & strconv](./03-building-strings-and-strconv)
- [Printing & formatting](../program-structure/02-printing-and-formatting) — `%q` and width verbs used above
- [`strings` package docs](https://pkg.go.dev/strings)

Next: [Building strings & strconv](./03-building-strings-and-strconv)
