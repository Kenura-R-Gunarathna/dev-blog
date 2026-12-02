---
title: "Strings, bytes & runes"
date: 2026-12-02
description: "How Go strings really work: immutable UTF-8 byte sequences, len vs rune count, indexing vs ranging, converting to []byte and []rune, and raw string literals."
tags: [go, basics, strings]
lang: go
topic: fundamentals
---

# Strings, bytes & runes

A Go `string` is an **immutable sequence of bytes**, conventionally holding UTF-8 text. A **byte** (`uint8`) is one of those bytes; a **rune** (`int32`) is one Unicode code point, which takes **1 to 4 bytes** in UTF-8. Most string surprises in Go come from mixing up these two units.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>s := "héllo\n"</code> &nbsp; <code>r := `C:\raw\path`</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>len(s)</code> &nbsp; <code>utf8.RuneCountInString(s)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>s[i]</code> &nbsp; <code>s[i:j]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>for i, r := range s { … }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>[]byte(s)</code> &nbsp; <code>[]rune(s)</code> &nbsp; <code>string(b)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Interpreted literals (`"…"`) process escapes like `\n`, `\t`, `\u00e9`. **Raw literals** (`` `…` ``) take everything literally, may span lines, and can't contain a backtick.
- **(2)** `len` counts **bytes**; count characters (code points) with `unicode/utf8`.
- **(3)** Indexing yields a **`byte`**; slicing yields a substring by **byte offsets** (sharing memory, no copy).
- **(4)** `range` decodes UTF-8: `i` is the byte offset of each rune, `r` is the rune.
- **(5)** Conversions **copy** the data. `[]rune` lets you index by character.

---

## Explanation

- Strings are **immutable**: `s[0] = 'H'` doesn't compile. Build a new string or work on a `[]byte` copy.
- A rune literal uses single quotes: `'é'` is an untyped rune constant with value `233`.
- Invalid UTF-8 bytes are allowed in a string. When ranging, each invalid byte decodes as `U+FFFD` (`�`) with width 1.
- Comparison operators (`==`, `<`) compare strings **byte-wise**, which is lexicographic by code point for valid UTF-8.
- Even a code point isn't always what users perceive as one character: `"é"` can also be written as `e` + combining accent (2 runes). For grapheme clusters, use a library such as `github.com/rivo/uniseg`.

---

## Examples

### 1. Bytes vs runes

```go
package main

import (
	"fmt"
	"unicode/utf8"
)

func main() {
	s := "héllo, 世界"
	fmt.Println(len(s), utf8.RuneCountInString(s))
	fmt.Println(s[0], string(s[0]), s[1], s[2])
	fmt.Printf("%q %q\n", s[1:3], s[0:2]) // slicing by byte offsets
	fmt.Printf("% x\n", "é")
}
```

Output:

```text
14 9
104 h 195 169
"é" "h\xc3"
c3 a9
```

### 2. `range` gives runes and byte offsets

```go
package main

import "fmt"

func main() {
	for i, r := range "aé世" {
		fmt.Printf("byte %d: %c (U+%04X, %T)\n", i, r, r, r)
	}
	for i, r := range "a\xffb" { // invalid byte
		fmt.Println(i, r, string(r))
	}
}
```

Output:

```text
byte 0: a (U+0061, int32)
byte 1: é (U+00E9, int32)
byte 3: 世 (U+4E16, int32)
0 97 a
1 65533 �
2 98 b
```

### 3. Modifying text via `[]byte` and `[]rune`

```go
package main

import "fmt"

func reverse(s string) string {
	r := []rune(s)
	for i, j := 0, len(r)-1; i < j; i, j = i+1, j-1 {
		r[i], r[j] = r[j], r[i]
	}
	return string(r)
}

func main() {
	b := []byte("hello")
	b[0] = 'H'
	fmt.Println(string(b))

	r := []rune("naïve")
	fmt.Println(len(r), string(r[2]))
	fmt.Println(reverse("héllo 世界"))
}
```

Output:

```text
Hello
5 ï
界世 olléh
```

### 4. Strings are immutable

```go
package main

func main() {
	s := "hello"
	s[0] = 'H'
}
```

Output:

```text
./main.go:5:2: cannot assign to s[0] (neither addressable nor a map index expression)
```

### 5. Raw string literals

```go
package main

import "fmt"

func main() {
	path := `C:\Users\ada\notes.txt`
	query := `
SELECT id, name
FROM users
WHERE name = "ada"`
	fmt.Println(path)
	fmt.Println(query)
	fmt.Println(len(`\n`), len("\n"))
}
```

Output:

```text
C:\Users\ada\notes.txt

SELECT id, name
FROM users
WHERE name = "ada"
2 1
```

---

## Notes / Pitfalls

- **`s[i]` is a byte, not a character.** For non-ASCII text, use `range` or `[]rune`.
- **`string(65)` is `"A"`**, not `"65"` — `go vet` flags conversions from `int` to `string`. Use `strconv.Itoa`.
- **Substrings share memory** with the original. Holding a tiny slice of a huge string keeps the whole thing alive; use `strings.Clone` <span class="std-badge">since Go 1.20</span> to detach it.
- **Slicing in the middle of a rune** (`s[0:2]` above) produces invalid UTF-8. Validate with `utf8.ValidString`.
- **`[]rune(s)` allocates** 4 bytes per rune — fine for small strings, wasteful in hot loops.
- For case-insensitive comparison use `strings.EqualFold`, not `ToLower(a) == ToLower(b)`.

---

## See also

- [The `strings` package cookbook](./02-strings-package-cookbook)
- [Building strings & strconv](./03-building-strings-and-strconv)
- [`range`](../loops/02-range) — ranging over strings and other types
- [Strings, slices & maps quick reference](../02-strings-slices-and-maps)

Next: [The strings package cookbook](./02-strings-package-cookbook)
