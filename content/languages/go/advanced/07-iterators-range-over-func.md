---
title: "Iterators: range-over-func"
date: 2026-12-02
description: "Go 1.23 iterators: iter.Seq and iter.Seq2, writing push iterators, pulling with iter.Pull, the slices/maps helpers, and early-termination rules."
tags: [go, advanced, iterators]
lang: go
topic: advanced
---

# Iterators: range-over-func

Since Go 1.23, `for range` accepts **functions**. An iterator is just a function that calls `yield` for each element; the compiler turns your loop body into that `yield` callback. This gives custom collections, lazy sequences, and streaming parsers the same `for v := range x` syntax as slices and maps — with no channels or goroutines.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>type Seq[V any] func(yield func(V) bool)</code>
    <span class="syntax-num">(1)</span>
    <span class="std-badge">since Go 1.23</span>
  </div>
  <div class="syntax-row">
    <code>type Seq2[K, V any] func(yield func(K, V) bool)</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since Go 1.23</span>
  </div>
  <div class="syntax-row">
    <code>for v := range <i>seq</i> { ... }  /  for k, v := range <i>seq2</i> { ... }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>next, stop := iter.Pull(<i>seq</i>)  /  iter.Pull2(<i>seq2</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>func(yield func() bool)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. A single-value **push** iterator from package `iter`.
2. A two-value iterator — key/value, index/value, or value/error.
3. Range over it exactly like a slice or map.
4. Convert a push iterator into a **pull** iterator: call `next()` for each value, `stop()` when done.
5. The zero-value form: `for range f { ... }` with no loop variables.

---

## Explanation

The loop

```go
for v := range seq {
	body(v)
}
```

is compiled roughly to

```go
seq(func(v V) bool {
	body(v)
	return true // false if body executed break or return
})
```

The iterator **pushes** values into the loop. When the body `break`s, `return`s, or `goto`s out, `yield` returns `false`; the iterator **must stop calling `yield`** and return promptly. `defer` statements inside the iterator then run — so iterators can safely hold resources (files, rows, locks) and release them on early exit. Calling `yield` again after it returned `false` panics at runtime.

**Push vs pull.**

| | Push (`iter.Seq`) | Pull (`iter.Pull`) |
|---|---|---|
| Who controls the loop | The iterator | The caller |
| Usage | `for v := range seq` | `v, ok := next()` |
| Cost | A function call per element, often inlined | Coroutine switch per element (cheap, but not free) |
| Needed for | Almost everything | Walking two sequences in lockstep, parsers, merging |

`iter.Pull` runs the push iterator as a coroutine. You **must call `stop`** (usually via `defer`) unless you drain it to the end, otherwise the coroutine leaks.

**Standard library helpers.**

| Function | Returns |
|---|---|
| `slices.All(s)` / `slices.Values(s)` / `slices.Backward(s)` | `Seq2[int, E]` / `Seq[E]` / reverse `Seq2[int, E]` |
| `slices.Collect(seq)` / `slices.AppendSeq(s, seq)` | `[]E` built from a sequence |
| `slices.Sorted(seq)` / `slices.SortedFunc(seq, cmp)` | Sorted `[]E` |
| `slices.Chunk(s, n)` | `Seq[[]E]` of sub-slices |
| `maps.All(m)` / `maps.Keys(m)` / `maps.Values(m)` | `Seq2[K, V]` / `Seq[K]` / `Seq[V]` |
| `maps.Collect(seq2)` / `maps.Insert(m, seq2)` | Map from a `Seq2` |
| `strings.SplitSeq`, `FieldsSeq`, `Lines` (1.24) | `Seq[string]` without allocating a slice |
| `bytes.SplitSeq`, `bytes.Lines` (1.24) | `Seq[[]byte]` |

**Conventions.** Name methods returning iterators `All`, `Keys`, `Values`, or `Backward`. Return `iter.Seq[T]` rather than the raw func type. Make iterators **single-use** only when they must be (e.g. reading from a network stream) and document it.

---

## Examples

### 1. Writing Seq and Seq2 iterators

```go
package main

import (
	"fmt"
	"iter"
)

func Countdown(n int) iter.Seq[int] {
	return func(yield func(int) bool) {
		for i := n; i > 0; i-- {
			if !yield(i) { // consumer broke out of the loop
				fmt.Println("  (stopped early at", i, ")")
				return
			}
		}
		fmt.Println("  (exhausted)")
	}
}

func Enumerate[T any](s iter.Seq[T]) iter.Seq2[int, T] {
	return func(yield func(int, T) bool) {
		i := 0
		for v := range s { // iterators compose naturally
			if !yield(i, v) {
				return
			}
			i++
		}
	}
}

func main() {
	for v := range Countdown(3) {
		fmt.Println(v)
	}
	for i, v := range Enumerate(Countdown(10)) {
		if i == 2 {
			break
		}
		fmt.Println(i, v)
	}
}
```

Output:

```text
3
2
1
  (exhausted)
0 10
1 9
  (stopped early at 8 )
```

The `break` propagated through both layers: `Enumerate`'s `yield` returned `false`, it returned, which made `Countdown`'s `yield` return `false`.

### 2. slices, maps, and strings helpers

```go
stock := map[string]int{"pear": 0, "apple": 5, "fig": 2, "kiwi": 7}

keys := slices.Sorted(maps.Keys(stock)) // sorted keys in one line
fmt.Println(keys)

for i, k := range slices.Backward(keys) {
	fmt.Print(i, ":", k, " ")
}
fmt.Println()

for c := range slices.Chunk([]int{1, 2, 3, 4, 5}, 2) {
	fmt.Print(c, " ")
}
fmt.Println()

for part := range strings.SplitSeq("a,b,c", ",") { // Go 1.24: no []string allocated
	fmt.Print(part, ";")
}
fmt.Println()

inStock := maps.Collect(func(yield func(string, int) bool) { // filter into a new map
	for k, v := range stock {
		if v > 0 && !yield(k, v) {
			return
		}
	}
})
fmt.Println(len(inStock), "in stock; sorted:", slices.Sorted(maps.Keys(inStock)))
```

Output:

```text
[apple fig kiwi pear]
3:pear 2:kiwi 1:fig 0:apple 
[1 2] [3 4] [5] 
a;b;c;
3 in stock; sorted: [apple fig kiwi]
```

### 3. Pull iterators: zipping two sequences

Push iterators can't be advanced in lockstep — each wants to own the loop. `iter.Pull` turns one into a `next()` function.

```go
func Zip[A, B any](as iter.Seq[A], bs iter.Seq[B]) iter.Seq2[A, B] {
	return func(yield func(A, B) bool) {
		nextB, stop := iter.Pull(bs)
		defer stop() // always release the coroutine
		for a := range as {
			b, ok := nextB()
			if !ok || !yield(a, b) {
				return
			}
		}
	}
}

func main() {
	names := slices.Values([]string{"ada", "linus", "grace"})
	ages := slices.Values([]int{36, 54, 85, 99})
	for n, a := range Zip(names, ages) {
		fmt.Println(n, a)
	}
}
```

Output:

```text
ada 36
linus 54
grace 85
```

### 4. Errors in iterators and the early-termination contract

`Seq2[T, error]` is the idiomatic way to surface errors from streaming sources:

```go
func Lines(sc *bufio.Scanner) iter.Seq2[string, error] {
	return func(yield func(string, error) bool) {
		for sc.Scan() {
			if !yield(sc.Text(), nil) {
				return
			}
		}
		if err := sc.Err(); err != nil {
			yield("", err)
		}
	}
}

// BadSeq ignores yield's return value.
func BadSeq(yield func(int) bool) {
	yield(1)
	yield(2) // called again after the loop body said "stop"
}

func main() {
	sc := bufio.NewScanner(strings.NewReader("alpha\nbeta\ngamma\n"))
	for line, err := range Lines(sc) {
		if err != nil {
			fmt.Println("error:", err)
			break
		}
		fmt.Println(line)
	}

	defer func() { fmt.Println("recovered:", recover()) }()
	for v := range BadSeq {
		fmt.Println("got", v)
		break
	}
}
```

Output:

```text
alpha
beta
gamma
got 1
recovered: runtime error: range function continued iteration after function for loop body returned false
```

### 5. Exposing iterators from your own types

```go
type Tree[T cmp.Ordered] struct {
	left, right *Tree[T]
	val         T
}

// All yields values in order. Recursion works naturally with push iterators.
func (t *Tree[T]) All() iter.Seq[T] {
	return func(yield func(T) bool) { t.push(yield) }
}

func (t *Tree[T]) push(yield func(T) bool) bool {
	if t == nil {
		return true
	}
	return t.left.push(yield) && yield(t.val) && t.right.push(yield)
}
```

The `&&` chain short-circuits as soon as `yield` returns `false`, so a `break` stops the whole traversal — something that's painful to write with a hand-rolled stateful iterator.

---

## Pitfalls

- **Ignoring `yield`'s result.** Always `if !yield(v) { return }`. Continuing after `false` panics.
- **Forgetting `stop` with `iter.Pull`.** Leaks the coroutine and anything the iterator's `defer`s would have released.
- **Recomputing on every range.** A `Seq` is re-run each time you range over it; if the source is expensive, `slices.Collect` once.
- **Hidden single-use iterators.** An iterator over a `bufio.Scanner` or `*sql.Rows` can't be restarted. Document it, or return a fresh iterator from a method each time.
- **Using channels as iterators.** `func All() <-chan T` needs a goroutine, leaks on early `break`, and is ~100× slower. Use `iter.Seq`.
- **Mutating the collection while iterating.** Same rules as slices and maps: define behavior explicitly or forbid it.
- **Old toolchains.** Range-over-func needs `go 1.23` or later in `go.mod`; the `go` line gates the language feature per module.

---

## See also

- [Control flow & loops](../basics/03-control-flow-and-loops) — `for range` over built-in types
- [Advanced generics](./06-advanced-generics) — the type parameters behind `iter.Seq[V]`
- [Concurrency patterns](./05-concurrency-patterns) — when you actually need channels instead

## Official reference

- [Range over function types](https://go.dev/blog/range-functions)
- [`iter` package](https://pkg.go.dev/iter)
- [Go spec: For statements with range clause](https://go.dev/ref/spec#For_range)

**Next:** [Reflection](./08-reflection)
