---
title: "Slice internals: append and copy"
date: 2026-12-02
description: "How a Go slice header points at a backing array, why append sometimes aliases and sometimes copies, using copy and full slice expressions, and nil versus empty slices."
tags: [go, basics, collections]
lang: go
topic: fundamentals
---

# Slice internals: `append` and `copy`

A slice is a small **header** of three words: a pointer to a backing array, a **length**, and a **capacity**. Copying a slice copies the header, not the data. Understanding when two slices share a backing array — and when `append` quietly allocates a new one — explains almost every surprising slice bug.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i> = append(<i>s</i>, <i>v1</i>, <i>v2</i>)  ·  <i>s</i> = append(<i>s</i>, <i>other</i>...)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>n</i> := copy(<i>dst</i>, <i>src</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>[<i>lo</i>:<i>hi</i>:<i>max</i>]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>slices.Clone(<i>s</i>)</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
</div>

- **(1)** — `append` returns a slice with the new elements. **Always assign the result**, usually back to the same variable.
- **(2)** — `copy` copies `min(len(dst), len(src))` elements and returns that count. It never grows `dst`.
- **(3)** — **full slice expression**: like `s[lo:hi]` but also sets capacity to `max - lo`, so later appends can't overwrite elements past `hi`.
- **(4)** — a convenient independent copy of a slice.

---

## Explanation

When you call `append(s, x)`:

1. If `len(s) < cap(s)`, `x` is written **into the existing backing array** at index `len(s)` and a header with `len+1` is returned. Any other slice sharing that array can see the write.
2. Otherwise Go allocates a **bigger array** (roughly doubling for small slices, growing by ~1.25× for large ones), copies the elements, and returns a header pointing at the new array. The old slice is untouched.

Because you can't easily tell which case happened, treat the input slice as "possibly modified" after any `append`, and never rely on two slices staying in sync after growing one.

---

## Examples

### 1. Watching capacity grow

```go
package main

import "fmt"

func main() {
	var s []int
	prevCap := -1
	for i := range 2000 {
		s = append(s, i)
		if cap(s) != prevCap {
			fmt.Print(cap(s), " ")
			prevCap = cap(s)
		}
	}
	fmt.Println()
}
```

Output (Go 1.26 on arm64 — growth sizes are an implementation detail; older releases start at `1 2 4 8 …`):

```text
4 8 16 32 64 128 256 512 848 1280 1792 2560 
```

### 2. Shared backing array: the aliasing surprise

```go
package main

import "fmt"

func main() {
	base := make([]int, 3, 10) // len 3, spare capacity 7
	a := append(base, 1)       // fits: writes into base's array
	b := append(base, 2)       // ALSO writes index 3 — overwrites a's element!

	fmt.Println("a:", a)
	fmt.Println("b:", b)

	full := []int{0, 0, 0} // len 3, cap 3 — no spare room
	c := append(full, 1)   // reallocates
	d := append(full, 2)   // reallocates separately
	fmt.Println("c:", c, "d:", d)
}
```

Output:

```text
a: [0 0 0 2]
b: [0 0 0 2]
c: [0 0 0 1] d: [0 0 0 2]
```

### 3. Protecting the tail with a full slice expression

```go
package main

import "fmt"

func main() {
	data := []int{1, 2, 3, 4, 5}

	head := data[:2] // len 2, cap 5
	head = append(head, 99)
	fmt.Println("data after plain append:", data)

	data = []int{1, 2, 3, 4, 5}
	safe := data[:2:2]      // len 2, cap 2
	safe = append(safe, 99) // forced to reallocate
	fmt.Println("data after capped append:", data, "safe:", safe)
}
```

Output:

```text
data after plain append: [1 2 99 4 5]
data after capped append: [1 2 3 4 5] safe: [1 2 99]
```

### 4. `copy` and independent clones

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	src := []int{1, 2, 3, 4}

	dst := make([]int, 2)
	n := copy(dst, src) // copies only len(dst) elements
	fmt.Println(n, dst)

	clone := slices.Clone(src)
	clone[0] = 100
	fmt.Println(src, clone)

	// Remove index 1 in place: shift the tail left.
	s := []int{10, 20, 30, 40}
	s = s[:1+copy(s[1:], s[2:])]
	fmt.Println(s)
}
```

Output:

```text
2 [1 2]
[1 2 3 4] [100 2 3 4]
[10 30 40]
```

### 5. `nil` vs empty slices

```go
package main

import (
	"encoding/json"
	"fmt"
)

func main() {
	var nilS []int
	emptyS := []int{}

	fmt.Println(len(nilS), len(emptyS), nilS == nil, emptyS == nil)

	a, _ := json.Marshal(nilS)
	b, _ := json.Marshal(emptyS)
	fmt.Println(string(a), string(b))
}
```

Output:

```text
0 0 true false
null []
```

---

## Notes / Pitfalls

- **Prefer `nil` slices** (`var s []T`) as the "no elements" value; they behave like empty slices everywhere except `== nil` checks, JSON (`null`), and `reflect.DeepEqual`.
- **Preallocate when you know the size:** `make([]T, 0, n)` avoids repeated reallocation.
- **Functions that append must return the slice** (like `append` itself). Appending to a parameter doesn't change the caller's length.
- **Use the `slices` package** (`slices.Insert`, `slices.Delete`, `slices.Grow`) instead of hand-written `copy` tricks — see [the slices and maps packages](./04-slices-and-maps-packages).

---

## See also

- [Arrays and slices](./01-arrays-and-slices)
- [The slices and maps packages](./04-slices-and-maps-packages)
- [Variadic functions](../functions/02-variadic-and-first-class-functions) — `append(s, other...)`

Next: [Maps](./03-maps)
