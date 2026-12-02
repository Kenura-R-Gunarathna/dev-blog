---
title: "The slices and maps packages"
date: 2026-12-02
description: "Generic helpers from the standard slices and maps packages — sorting, searching, reversing, collecting keys with iterators — plus the older sort.Slice."
tags: [go, basics, collections]
lang: go
topic: fundamentals
---

# The `slices` and `maps` packages

Since Go 1.21, the standard library ships **generic** helper packages, `slices` and `maps`, that replace most hand-written loops for sorting, searching, comparing and cloning. Go 1.23 added **iterator** functions (`iter.Seq`) to both, so `maps.Keys` now returns an iterator you can feed straight into `slices.Sorted` or `slices.Collect`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>slices.Sort(<i>s</i>)  ·  slices.SortFunc(<i>s</i>, <i>cmp</i>)</code>
    <span class="syntax-num">(1)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
  <div class="syntax-row">
    <code>slices.Contains(<i>s</i>, <i>v</i>)  ·  slices.Index(<i>s</i>, <i>v</i>)  ·  slices.BinarySearch(<i>s</i>, <i>v</i>)</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
  <div class="syntax-row">
    <code>slices.Reverse(<i>s</i>)  ·  slices.Max(<i>s</i>)  ·  slices.Equal(<i>a</i>, <i>b</i>)</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.21</span>
  </div>
  <div class="syntax-row">
    <code>maps.Keys(<i>m</i>)  ·  maps.Values(<i>m</i>)  ·  slices.Sorted(<i>seq</i>)  ·  slices.Collect(<i>seq</i>)</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">since Go 1.23</span>
  </div>
  <div class="syntax-row">
    <code>sort.Slice(<i>s</i>, func(<i>i</i>, <i>j</i> int) bool { … })</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — sort in place. `Sort` needs an ordered element type (`cmp.Ordered`); `SortFunc` takes a comparison returning negative/zero/positive (use `cmp.Compare`). `SortStableFunc` keeps equal elements in their original order.
- **(2)** — linear search (`Contains`, `Index` → `-1` if absent) or binary search on a **sorted** slice (`BinarySearch` → `(index, found)`).
- **(3)** — reverse in place, find extremes (panics on an empty slice), and compare element-wise.
- **(4)** — `maps.Keys` / `maps.Values` return an `iter.Seq`; `slices.Sorted` collects and sorts one, `slices.Collect` just collects.
- **(5)** — the pre-generics API. Still common in older code; prefer `slices.SortFunc` in new code.

---

## Explanation

- These functions are generic, so they work on `[]int`, `[]string`, or your own types without conversion.
- Most `slices` functions **modify in place** (`Sort`, `Reverse`, `Delete`) — they don't return a new slice, except those that may change length (`Delete`, `Insert`, `Compact`), which return the updated slice you must assign.
- Before Go 1.23, `maps.Keys` lived only in `golang.org/x/exp/maps` and returned a slice. In the standard library it returns an **iterator**: `for k := range maps.Keys(m)`.

---

## Examples

### 1. Sorting, searching and reversing

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	nums := []int{42, 7, 19, 3, 25}

	slices.Sort(nums)
	fmt.Println("sorted:", nums)

	fmt.Println("contains 19:", slices.Contains(nums, 19))
	fmt.Println("index of 25:", slices.Index(nums, 25))

	i, found := slices.BinarySearch(nums, 20)
	fmt.Println("binary search 20:", i, found) // insertion point 3

	slices.Reverse(nums)
	fmt.Println("reversed:", nums, "max:", slices.Max(nums))
}
```

Output:

```text
sorted: [3 7 19 25 42]
contains 19: true
index of 25: 3
binary search 20: 3 false
reversed: [42 25 19 7 3] max: 42
```

### 2. Sorting structs by multiple fields

`cmp.Or` (Go 1.22+) returns its first non-zero argument — perfect for "sort by X, then by Y".

```go
package main

import (
	"cmp"
	"fmt"
	"slices"
)

type User struct {
	Name string
	Age  int
}

func main() {
	users := []User{{"Cleo", 30}, {"Abe", 25}, {"Bea", 30}, {"Dan", 25}}

	slices.SortFunc(users, func(a, b User) int {
		return cmp.Or(
			cmp.Compare(b.Age, a.Age),   // age descending
			cmp.Compare(a.Name, b.Name), // then name ascending
		)
	})
	fmt.Println(users)

	idx := slices.IndexFunc(users, func(u User) bool { return u.Name == "Dan" })
	fmt.Println("Dan at", idx)
}
```

Output:

```text
[{Bea 30} {Cleo 30} {Abe 25} {Dan 25}]
Dan at 3
```

### 3. Map keys with iterators

```go
package main

import (
	"fmt"
	"maps"
	"slices"
)

func main() {
	stock := map[string]int{"pear": 4, "apple": 10, "fig": 0}

	keys := slices.Sorted(maps.Keys(stock)) // Go 1.23+
	fmt.Println(keys)

	total := 0
	for v := range maps.Values(stock) {
		total += v
	}
	fmt.Println("total:", total)

	backup := maps.Clone(stock)
	delete(stock, "fig")
	fmt.Println(len(stock), len(backup), maps.Equal(stock, backup))
}
```

Output:

```text
[apple fig pear]
total: 14
2 3 false
```

### 4. Delete, insert and compact (assign the result!)

```go
package main

import (
	"fmt"
	"slices"
)

func main() {
	s := []int{1, 1, 2, 3, 3, 3, 4}
	s = slices.Compact(s) // removes consecutive duplicates
	fmt.Println(s)

	s = slices.Insert(s, 1, 100) // insert 100 at index 1
	s = slices.Delete(s, 3, 4)   // remove s[3:4]
	fmt.Println(s)
}
```

Output:

```text
[1 2 3 4]
[1 100 2 4]
```

### 5. The older `sort.Slice`

```go
package main

import (
	"fmt"
	"sort"
)

func main() {
	words := []string{"banana", "kiwi", "apple", "fig"}
	sort.Slice(words, func(i, j int) bool {
		return len(words[i]) < len(words[j]) // by length
	})
	fmt.Println(words)
}
```

Output:

```text
[fig kiwi apple banana]
```

---

## Notes / Pitfalls

- **`BinarySearch` on unsorted data** returns garbage without any error. Sort first.
- **`sort.Slice` is not stable** — equal elements may be reordered. Use `slices.SortStableFunc` (or `sort.SliceStable`) when order among ties matters.
- **`slices.Max`/`Min` panic on an empty slice.** Check `len(s) > 0` first.
- **Iterators are lazy.** `maps.Keys(m)` does no work until you range over it or collect it.

---

## See also

- [Slice internals: append and copy](./02-slice-internals-append-and-copy)
- [Maps](./03-maps)
- [Generics](../types/03-generics) — `cmp.Ordered` and writing your own generic helpers

Next: [Structs and embedding](../types/01-structs-and-embedding)
