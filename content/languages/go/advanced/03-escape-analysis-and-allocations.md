---
title: "Escape Analysis & Allocations"
date: 2026-12-02
description: "How the Go compiler decides between stack and heap, reading -gcflags=-m output, and practical techniques for cutting allocations."
tags: [go, advanced, performance]
lang: go
topic: advanced
---

# Escape Analysis & Allocations

Go has no `new`-vs-stack distinction in the language: you write `&T{}` or `make(...)` and the compiler decides where the memory lives. Values the compiler can prove don't outlive their function go on the **stack** (free to allocate, free to reclaim). Everything else **escapes** to the **heap**, where it costs an allocation now and GC work later. Reducing heap allocations is usually the single biggest lever for Go performance.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>go build -gcflags=-m ./pkg</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>go build -gcflags='-m -m' ./pkg</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>go test -bench=. -benchmem</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>testing.AllocsPerRun(<i>runs</i>, <i>func()</i>) float64</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>sync.Pool{New: func() any { ... }}</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Print escape-analysis and inlining decisions for the package.
2. Verbose mode: also prints **why** each value escapes (the flow chain).
3. Report `B/op` and `allocs/op` for every benchmark.
4. Average heap allocations of a function — great for asserting "zero allocs" in a test.
5. A per-P cache of reusable objects that the GC may drain at any time.

---

## Explanation

Escape analysis is a static, conservative, per-package pass. A value escapes when:

| Reason | Example |
|---|---|
| Its address outlives the frame | `return &p`, storing `&x` in a global or heap object |
| It's captured by an escaping closure | `return func() { n++ }` |
| It's converted to an interface whose callee leaks it | `fmt.Println(x)`, `any(x)` passed to a non-inlined function |
| Its size is unknown at compile time | `make([]byte, n)` that is returned or stored |
| It's too big for the stack | arrays/slices above ~64 KiB (implicit) or 10 MiB (explicit var) |
| It's sent on a channel or stored in a map/slice element on the heap | `ch <- &v` |

**Inlining helps.** If a small function is inlined into its caller, its locals become the caller's locals and often stop escaping. That's why constructors like `NewPoint` returning `*Point` sometimes allocate on the stack after all — check `-m` output at the **call site**.

**Strings and bytes.** `string(b)` and `[]byte(s)` normally copy. The compiler avoids the copy when the result provably doesn't escape: map lookups `m[string(b)]`, comparisons `string(b) == "x"`, `for range []byte(s)`, and concatenation operands. For true zero-copy, see `unsafe.String` in [unsafe & cgo](./09-unsafe-and-cgo).

**Techniques for fewer allocations:**

- **Preallocate** slices and maps with known sizes: `make([]T, 0, n)`, `make(map[K]V, n)`; `strings.Builder.Grow`, `bytes.Buffer.Grow`.
- **Return values, not pointers** for small structs — copying 32 bytes is cheaper than a heap allocation plus GC.
- **Let callers pass buffers**: `AppendX(dst []byte, ...) []byte` (like `strconv.AppendInt`, `fmt.Appendf`) instead of returning fresh slices.
- **Avoid interface boxing on hot paths** — `fmt` and `any` parameters allocate for non-pointer values larger than a word (small ints 0–255 and zero-size values are cached).
- **Reuse with `sync.Pool`** for large, frequently allocated temporaries (buffers, encoders). Always `Reset` on `Get`.
- **Group allocations**: one `[]T` instead of many `*T`; struct of arrays instead of array of pointers reduces both allocations and GC scan work.

---

## Examples

### 1. Reading `-gcflags=-m`

```go
package p03

type Point struct{ X, Y int }

func NewPoint(x, y int) *Point {
	p := Point{x, y}
	return &p // p outlives the call
}

func Sum(x, y int) int {
	p := Point{x, y} // never leaves the frame
	return p.X + p.Y
}

var sink any

//go:noinline
func Store(v any) { sink = v } // v is stored globally

func Boxed(n int) { Store(n) } // int converted to interface

func MakeBuf(n int) []byte {
	return make([]byte, n) // unknown size, returned
}

func FixedBuf() int {
	b := make([]byte, 64) // constant size, stays local
	return len(b)
}

func Closure() func() int {
	n := 0
	return func() int { n++; return n }
}
```

`go build -gcflags=-m .` (inlining lines removed):

```text
./esc.go:6:2: moved to heap: p
./esc.go:18:12: leaking param: v
./esc.go:20:27: n escapes to heap
./esc.go:23:13: make([]byte, n) escapes to heap
./esc.go:27:11: make([]byte, 64) does not escape
./esc.go:32:2: moved to heap: n
./esc.go:33:9: func literal escapes to heap
```

`Sum`'s `p` produces no message at all — it's on the stack. "Leaking param" means the parameter's contents flow somewhere that outlives the call, so callers must heap-allocate what they pass.

### 2. Preallocation, builders, and pools in benchmarks

`items` is a package-level `[]int` of 1000 values, and `render(buf)` writes 100 numbers into a `*bytes.Buffer`.

```go
func BenchmarkAppendGrow(b *testing.B) {
	for b.Loop() { // Go 1.24+
		var out []int
		for _, v := range items { // 1000 items
			out = append(out, v*2)
		}
		_ = out
	}
}

func BenchmarkAppendPrealloc(b *testing.B) {
	for b.Loop() {
		out := make([]int, 0, len(items))
		for _, v := range items {
			out = append(out, v*2)
		}
		_ = out
	}
}

func BenchmarkConcatPlus(b *testing.B) {
	for b.Loop() {
		s := ""
		for _, v := range items[:100] {
			s += strconv.Itoa(v) + ","
		}
		_ = s
	}
}

func BenchmarkConcatBuilder(b *testing.B) {
	for b.Loop() {
		var sb strings.Builder
		sb.Grow(400)
		for _, v := range items[:100] {
			sb.WriteString(strconv.Itoa(v))
			sb.WriteByte(',')
		}
		_ = sb.String()
	}
}

var pool = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func BenchmarkBufferNew(b *testing.B) {
	for b.Loop() {
		var buf bytes.Buffer
		render(&buf)
		sinkBuf = &buf // simulate the buffer escaping
	}
}

func BenchmarkBufferPool(b *testing.B) {
	for b.Loop() {
		buf := pool.Get().(*bytes.Buffer)
		buf.Reset()
		render(buf)
		pool.Put(buf)
	}
}
```

`go test -bench=. -benchmem` (Apple M1):

```text
BenchmarkAppendGrow-8       	  293436	      3977 ns/op	   25208 B/op	      12 allocs/op
BenchmarkAppendPrealloc-8   	  463438	      2645 ns/op	    8192 B/op	       1 allocs/op
BenchmarkConcatPlus-8       	  246334	      5282 ns/op	   14984 B/op	     100 allocs/op
BenchmarkConcatBuilder-8    	 1969956	       610.8 ns/op	     416 B/op	       1 allocs/op
BenchmarkBufferNew-8        	 1884872	       637.7 ns/op	     496 B/op	       4 allocs/op
BenchmarkBufferPool-8       	 2345989	       502.7 ns/op	       0 B/op	       0 allocs/op
```

Growing a slice from empty reallocates ~12 times and copies 3× the final bytes. `+=` in a loop is quadratic; `strings.Builder` is 8.6× faster here.

### 3. String/byte conversions the compiler optimizes

```go
var m = map[string]int{"hello": 1}
var key = []byte("hello")

func BenchmarkMapLookupBytes(b *testing.B) {
	for b.Loop() {
		_ = m[string(key)] // no copy: result doesn't escape
	}
}

func BenchmarkStringConvKept(b *testing.B) {
	for b.Loop() {
		sinkStr = string(key) // escapes: must copy
	}
}
```

```text
BenchmarkMapLookupBytes-8   	156662470	         7.851 ns/op	       0 B/op	       0 allocs/op
BenchmarkStringConvKept-8   	100000000	        12.22 ns/op	       5 B/op	       1 allocs/op
```

### 4. Locking in zero allocations with a test

```go
func TestRenderNoAllocs(t *testing.T) {
	buf := new(bytes.Buffer)
	allocs := testing.AllocsPerRun(100, func() {
		buf.Reset()
		render(buf)
	})
	if allocs != 0 {
		t.Fatalf("render allocates %.1f times per call, want 0", allocs)
	}
}
```

This catches regressions in CI when someone adds an innocent-looking `fmt.Sprintf` to a hot path.

---

## Pitfalls

- **Optimizing without measuring.** Use the [memory profile](./04-profiling-pprof-and-trace) (`-memprofile`, `alloc_space`) to find the allocations that matter before rewriting code.
- **Escape decisions change between versions.** The compiler improves every release (e.g. Go 1.25 stack-allocates more variable-sized `make` backing stores). Re-check `-m` after upgrading rather than hard-coding assumptions.
- **Pooling small or long-lived objects.** `sync.Pool` has overhead and is emptied over two GC cycles. It pays off for big buffers on hot paths, not for 16-byte structs.
- **Pooling unbounded buffers.** Putting a 50 MiB buffer back keeps it alive; drop buffers above a size cap instead of `Put`ting them.
- **Forgetting `Reset`.** A pooled object carries the previous user's data — a correctness and security bug.
- **Pointer-happy APIs.** `[]*T` forces one allocation per element and doubles GC scanning; prefer `[]T` unless elements must be shared or are huge.
- **Benchmarks the compiler optimizes away.** Before 1.24, assign results to a package-level sink; `b.Loop()` keeps the loop body alive automatically.

---

## See also

- [Strings, slices & maps](../basics/02-strings-slices-and-maps) — capacity and `append` basics
- [Testing & benchmarks](../basics/05-testing-and-benchmarks) — `testing.B` fundamentals
- [Memory model & GC](./02-memory-model-and-garbage-collector) — what allocations cost at collection time

## Official reference

- [Go compiler optimizations wiki](https://go.dev/wiki/CompilerOptimizations)
- [`sync.Pool`](https://pkg.go.dev/sync#Pool)
- [A Guide to the Go GC: eliminating heap allocations](https://go.dev/doc/gc-guide#Eliminating_heap_allocations)

**Next:** [Profiling with pprof & trace](./04-profiling-pprof-and-trace)
