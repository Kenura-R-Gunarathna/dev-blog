---
title: "range"
date: 2026-12-02
description: "Iterating with for … range over slices, arrays, maps, strings, channels, integers (Go 1.22) and iterator functions (Go 1.23)."
tags: [go, basics, loops]
lang: go
topic: fundamentals
---

# `range`

`for … range` iterates over the elements of a collection, producing one or two **iteration values** per step. What those values are depends on what you range over. Since Go 1.22 you can range over an integer, and since Go 1.23 over **iterator functions**.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for i, v := range <i>slice / array</i> { … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for k, v := range <i>map</i> { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>for i, r := range <i>string</i> { … }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>for v := range <i>channel</i> { … }</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>for i := range <i>n</i> { … }</code>
    <span class="syntax-num">(5) <span class="std-badge">since Go 1.22</span></span>
  </div>
  <div class="syntax-row">
    <code>for k, v := range <i>seq</i> { … }</code>
    <span class="syntax-num">(6) <span class="std-badge">since Go 1.23</span></span>
  </div>
</div>

| Range expression | 1st value | 2nd value |
|---|---|---|
| (1) array, slice, pointer to array | index `int` | element **copy** |
| (2) map | key | value **copy** |
| (3) string | byte offset `int` | `rune` |
| (4) channel | element | — |
| (5) integer `n` | `0 … n-1` | — |
| (6) `func(yield func(K, V) bool)` | `K` | `V` |

- Omit the second variable to get only indices/keys: `for i := range s`.
- Use `_` to get only values: `for _, v := range s`.
- Write just `for range s { }` to repeat `len(s)` times without any variable.

---

## Explanation

- The range expression is **evaluated once**, before the loop starts. For slices, the length is fixed at that moment.
- `v` is a **copy** of the element. Assigning to `v` doesn't change the slice — use `s[i]` (see [Loop pitfalls](./04-loop-pitfalls)).
- **Map order is unspecified and deliberately randomised** — two runs of the same program can print in different orders. Sort the keys when order matters.
- Ranging over a **`nil` slice or map** does zero iterations; ranging over a `nil` channel blocks forever.
- A channel range ends when the channel is **closed** and drained.
- <span class="std-badge">since Go 1.22</span> `i` and `v` are new variables **per iteration**.

---

## Examples

### 1. Slices and arrays

```go
package main

import "fmt"

func main() {
	langs := []string{"go", "rust", "zig"}
	for i, lang := range langs {
		fmt.Println(i, lang)
	}
	for i := range langs { // index only
		langs[i] = "<" + langs[i] + ">"
	}
	fmt.Println(langs)

	sum := 0
	for _, v := range [4]int{1, 2, 3, 4} { // value only
		sum += v
	}
	fmt.Println("sum:", sum)
}
```

Output:

```text
0 go
1 rust
2 zig
[<go> <rust> <zig>]
sum: 10
```

### 2. Maps — and sorting for stable output

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	stock := map[string]int{"apple": 5, "pear": 0, "fig": 12}

	total := 0
	for _, qty := range stock { // order varies between runs
		total += qty
	}
	fmt.Println("total:", total)

	for _, name := range slices.Sorted(maps.Keys(stock)) {
		fmt.Printf("%-5s %2d\n", name, stock[name])
	}
}
```

Output:

```text
total: 17
apple  5
fig   12
pear   0
```

### 3. Strings yield runes

```go
package main

import "fmt"

func main() {
	for i, r := range "Go€!" {
		fmt.Printf("%d:%c ", i, r)
	}
	fmt.Println()
}
```

Output:

```text
0:G 1:o 2:€ 5:! 
```

The offset jumps from 2 to 5 because `€` takes three bytes in UTF-8 — see [Strings, bytes & runes](../strings/01-strings-bytes-and-runes).

### 4. Channels

```go
package main

import "fmt"

func main() {
	ch := make(chan int)
	go func() {
		for i := 1; i <= 3; i++ {
			ch <- i * i
		}
		close(ch) // without this, the range below deadlocks
	}()
	for sq := range ch {
		fmt.Println(sq)
	}
}
```

Output:

```text
1
4
9
```

### 5. Integers

```go
package main

import "fmt"

func main() {
	for i := range 3 {
		fmt.Print(i, " ")
	}
	fmt.Println()

	for range 2 {
		fmt.Println("hip hip hooray")
	}
}
```

Output:

```text
0 1 2 
hip hip hooray
hip hip hooray
```

### 6. Iterator functions

A function with signature `func(yield func(V) bool)` (`iter.Seq`) or `func(yield func(K, V) bool)` (`iter.Seq2`) can be ranged over. The loop body becomes the `yield` callback; `yield` returns `false` when the loop `break`s.

```go
package main

import (
	"fmt"
	"iter"
	"slices"
)

func Countdown(from int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for i := from; i >= 0; i-- {
			if !yield(i) {
				return // consumer stopped early
			}
		}
	}
}

func main() {
	for n := range Countdown(5) {
		if n == 1 {
			break
		}
		fmt.Print(n, " ")
	}
	fmt.Println()

	for i, v := range slices.Backward([]string{"a", "b", "c"}) {
		fmt.Print(i, v, " ")
	}
	fmt.Println()
}
```

Output:

```text
5 4 3 2 
2c 1b 0a 
```

---

## Notes / Pitfalls

- **Large array values are copied:** `for _, v := range bigArray` copies the whole array once up front. Range over `bigArray[:]` or `&bigArray` instead.
- **Don't rely on map order**, not even "it looked sorted in my test".
- **Forgetting `close(ch)`** makes a channel range block forever → `fatal error: all goroutines are asleep - deadlock!`.
- **Range over an integer** requires the integer to be of an integer type; `i` gets that type (`for i := range int64(3)` gives `int64`).
- Standard-library iterators to know: `maps.Keys`, `maps.Values`, `maps.All`, `slices.All`, `slices.Values`, `slices.Backward`, `strings.Lines`, `strings.SplitSeq`.

---

## See also

- [The three forms of for](./01-the-three-forms-of-for)
- [Loop pitfalls](./04-loop-pitfalls) — value copies, modifying while ranging
- [Strings, bytes & runes](../strings/01-strings-bytes-and-runes)
- [Strings, slices & maps quick reference](../02-strings-slices-and-maps)

Next: [break, continue, labels & goto](./03-break-continue-labels-and-goto)
