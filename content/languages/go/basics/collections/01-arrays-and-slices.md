---
title: "Arrays and slices"
date: 2026-12-02
description: "Fixed-size arrays versus growable slices in Go: declaring, indexing, slicing, iterating, and building 2D slices."
tags: [go, basics, collections]
lang: go
topic: fundamentals
---

# Arrays and slices

An **array** has a fixed length that is part of its type: `[3]int` and `[4]int` are different types. A **slice** is a lightweight, growable *view* onto an array and is what you'll use 95% of the time. Arrays are values (assigning copies every element); slices are references to shared storage.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>var <i>a</i> [<i>N</i>]<i>T</i>  ·  <i>a</i> := [...]<i>T</i>{<i>v1</i>, <i>v2</i>}</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i> := []<i>T</i>{<i>v1</i>, <i>v2</i>, <i>v3</i>}</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i> := make([]<i>T</i>, <i>len</i>, <i>cap</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>[<i>lo</i>:<i>hi</i>]</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — an array of `N` elements, zero-initialized; `[...]` lets the compiler count the literal's elements.
- **(2)** — a **slice literal**: creates a backing array and a slice over all of it.
- **(3)** — `make` allocates a slice with `len` zeroed elements and room for `cap` (optional, defaults to `len`).
- **(4)** — a **slice expression**: elements from index `lo` up to but **not including** `hi`. Either bound may be omitted (`s[:2]`, `s[1:]`, `s[:]`). Works on arrays, slices and strings.

---

## Explanation

- Indexing out of range is a **runtime panic** for slices (and a compile error for arrays with constant indexes).
- `len(s)` is the number of elements; `cap(s)` is how many fit before `append` must reallocate — see [slice internals](./02-slice-internals-append-and-copy).
- The zero value of a slice is `nil`: length 0, safe to `len`, `range`, and `append` to.
- Slices are **not comparable** with `==` (except to `nil`). Use `slices.Equal`. Arrays *are* comparable if their element type is.

---

## Examples

### 1. Arrays are values, slices share

```go
package main

import "fmt"

func main() {
	arr := [3]int{1, 2, 3}
	arrCopy := arr // copies all elements
	arrCopy[0] = 100
	fmt.Println("array:", arr, arrCopy, arr == [3]int{1, 2, 3})

	sl := []int{1, 2, 3}
	alias := sl // copies the slice header only
	alias[0] = 100
	fmt.Println("slice:", sl, alias)
}
```

Output:

```text
array: [1 2 3] [100 2 3] true
slice: [100 2 3] [100 2 3]
```

### 2. Slicing, `len`, and `cap`

```go
package main

import "fmt"

func main() {
	primes := [6]int{2, 3, 5, 7, 11, 13}

	s := primes[1:4]
	fmt.Println(s, "len", len(s), "cap", cap(s))
	fmt.Println(primes[:2], primes[4:], primes[:])

	s[0] = 99 // writes through to the array
	fmt.Println(primes)
}
```

Output:

```text
[3 5 7] len 3 cap 5
[2 3] [11 13] [2 3 5 7 11 13]
[2 99 5 7 11 13]
```

### 3. Building with `append` and iterating with `range`

```go
package main

import "fmt"

func main() {
	var squares []int // nil slice, ready to use
	for i := 1; i <= 5; i++ {
		squares = append(squares, i*i)
	}

	for i, v := range squares {
		fmt.Printf("%d:%d ", i, v)
	}
	fmt.Println()

	squares = append(squares, 36, 49) // append several at once
	fmt.Println(squares, len(squares))
}
```

Output:

```text
0:1 1:4 2:9 3:16 4:25 
[1 4 9 16 25 36 49] 7
```

### 4. A 2D grid

A slice of slices — each row is allocated separately:

```go
package main

import "fmt"

func main() {
	rows, cols := 3, 4
	grid := make([][]int, rows)
	for r := range grid {
		grid[r] = make([]int, cols)
		for c := range grid[r] {
			grid[r][c] = r * c
		}
	}
	for _, row := range grid {
		fmt.Println(row)
	}
}
```

Output:

```text
[0 0 0 0]
[0 1 2 3]
[0 2 4 6]
```

### 5. Out-of-range access

```go
package main

func main() {
	a := [3]int{}
	a[5] = 1
}
```

Compiler error:

```text
./main.go:5:4: invalid argument: index 5 out of bounds [0:3]
```

For a slice, the same mistake compiles and panics at runtime: `panic: runtime error: index out of range [5] with length 3`.

---

## Notes / Pitfalls

- **Pass arrays by pointer or use slices.** Passing `[1024]int` to a function copies 8 KB every call.
- **`range` copies the element.** `for _, v := range items { v.Count++ }` changes a copy; use `items[i].Count++`.
- **Sub-slices keep the whole backing array alive.** Holding `big[:2]` of a huge slice pins all of it in memory — `slices.Clone` the part you need.
- **Converting slice to array** (Go 1.20+): `arr := [3]int(s)` copies; it panics if `len(s) < 3`.

---

## See also

- [Slice internals: append and copy](./02-slice-internals-append-and-copy)
- [The slices and maps packages](./04-slices-and-maps-packages)
- [Loop pitfalls](../loops/04-loop-pitfalls)

Next: [Slice internals: append and copy](./02-slice-internals-append-and-copy)
