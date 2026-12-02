---
title: "Maps"
date: 2026-12-02
description: "Creating and using Go maps: make vs literals, the comma-ok lookup, delete, random iteration order, the map-of-structs gotcha, and sets with map[T]struct{}."
tags: [go, basics, collections]
lang: go
topic: fundamentals
---

# Maps

A map is Go's built-in hash table: an unordered collection of key/value pairs with average O(1) lookup, insert and delete. Keys can be any **comparable** type (numbers, strings, booleans, pointers, channels, arrays and structs of comparable fields) — but not slices, maps or functions.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>m</i> := make(map[<i>K</i>]<i>V</i>, <i>hint</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>m</i> := map[<i>K</i>]<i>V</i>{<i>k1</i>: <i>v1</i>, <i>k2</i>: <i>v2</i>}</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>v</i>, <i>ok</i> := <i>m</i>[<i>k</i>]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>delete(<i>m</i>, <i>k</i>)  ·  clear(<i>m</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — creates an empty map; the optional `hint` preallocates space for about that many entries.
- **(2)** — a **map literal** with initial entries (a trailing comma is required when the closing brace is on its own line).
- **(3)** — the **comma-ok** lookup: `ok` is `true` if the key is present. A plain `m[k]` returns the zero value of `V` for missing keys.
- **(4)** — `delete` removes one key (no-op if missing); `clear` (Go 1.21+) removes all keys.

---

## Explanation

- The zero value of a map type is `nil`. Reading from a `nil` map is fine (returns zero values), but **writing to a `nil` map panics**: `assignment to entry in nil map`.
- Maps are reference-like: passing a map to a function lets it modify the caller's map.
- **Iteration order is unspecified** and deliberately randomized between runs. If you need order, sort the keys first.
- Maps are **not safe for concurrent writes**. The runtime detects it and crashes with `fatal error: concurrent map writes`. Use a `sync.Mutex` (see [mutexes and sync](../concurrency/03-mutexes-and-sync)).

---

## Examples

### 1. Basic operations and comma-ok

```go
package main

import "fmt"

func main() {
	ages := map[string]int{
		"alice": 31,
		"bob":   27,
	}
	ages["carol"] = 40
	ages["bob"]++ // read-modify-write works on any key

	fmt.Println(len(ages), ages["bob"])
	fmt.Println("missing:", ages["dave"]) // zero value, no error

	if age, ok := ages["dave"]; !ok {
		fmt.Println("dave not found, age =", age)
	}

	delete(ages, "alice")
	_, ok := ages["alice"]
	fmt.Println("alice present:", ok)
}
```

Output:

```text
3 28
missing: 0
dave not found, age = 0
alice present: false
```

### 2. Counting words with sorted output

Because iteration order is random, collect and sort the keys for stable output.

```go
package main

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

func main() {
	text := "the cat and the hat and the bat"
	counts := make(map[string]int)
	for _, w := range strings.Fields(text) {
		counts[w]++
	}

	for _, w := range slices.Sorted(maps.Keys(counts)) { // Go 1.23+
		fmt.Printf("%s=%d ", w, counts[w])
	}
	fmt.Println()
}
```

Output:

```text
and=2 bat=1 cat=1 hat=1 the=3 
```

### 3. The map-of-structs gotcha

Map elements are **not addressable**, so you can't assign to a field of a struct stored by value:

```go
package main

type Player struct{ Score int }

func main() {
	scores := map[string]Player{"ann": {Score: 1}}
	scores["ann"].Score = 10
}
```

Compiler error:

```text
./main.go:7:2: cannot assign to struct field scores["ann"].Score in map
```

Two fixes — copy, modify, write back; or store pointers:

```go
package main

import "fmt"

type Player struct{ Score int }

func main() {
	byValue := map[string]Player{"ann": {Score: 1}}
	p := byValue["ann"]
	p.Score = 10
	byValue["ann"] = p // write the modified copy back

	byPtr := map[string]*Player{"ann": {Score: 1}}
	byPtr["ann"].Score = 10 // fine: modifies the pointed-to struct

	fmt.Println(byValue["ann"].Score, byPtr["ann"].Score)
}
```

Output:

```text
10 10
```

### 4. Sets with `map[T]struct{}`

The empty struct takes zero bytes, so it's the idiomatic "set" value type.

```go
package main

import "fmt"

func main() {
	seen := make(map[string]struct{})
	for _, id := range []string{"a", "b", "a", "c", "b"} {
		if _, dup := seen[id]; dup {
			fmt.Println("duplicate:", id)
			continue
		}
		seen[id] = struct{}{}
	}
	fmt.Println("unique count:", len(seen))
}
```

Output:

```text
duplicate: a
duplicate: b
unique count: 3
```

### 5. Writing to a `nil` map

```go
package main

func main() {
	var m map[string]int // nil
	_ = m["x"]           // reading is fine
	m["x"] = 1           // panics
}
```

Output (stack trace trimmed):

```text
panic: assignment to entry in nil map

goroutine 1 [running]:
main.main()
	...
```

---

## Notes / Pitfalls

- **Struct keys** are great for composite lookups: `map[struct{ X, Y int }]bool`.
- **Floating-point keys** are legal but `NaN != NaN`, so `NaN` keys can never be looked up again. Avoid them.
- **Deleting during `range` is safe.** Adding during `range` is allowed, but new entries may or may not be visited.
- **`map[string]bool` sets** read nicer (`if set[k]`) at the cost of one byte per entry — both are fine.
- **Copy a map** with `maps.Clone(m)`; assignment just copies the reference.

---

## See also

- [The slices and maps packages](./04-slices-and-maps-packages) — `maps.Keys`, `maps.Clone`, sorted iteration
- [Structs and embedding](../types/01-structs-and-embedding) — comparable struct keys
- [Mutexes and sync](../concurrency/03-mutexes-and-sync) — concurrent map access

Next: [The slices and maps packages](./04-slices-and-maps-packages)
