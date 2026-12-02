---
title: "Benchmarks, fuzzing and coverage"
date: 2026-12-02
description: "Measuring performance with testing.B and b.Loop, finding edge cases with native fuzz tests, generating coverage reports, and writing ExampleXxx functions that double as tests."
tags: [go, basics, testing]
lang: go
topic: fundamentals
---

# Benchmarks, fuzzing and coverage

Beyond `TestXxx`, a `_test.go` file can hold three more kinds of functions that `go test` understands: **benchmarks** (`BenchmarkXxx`), **fuzz tests** (`FuzzXxx`), and **examples** (`ExampleXxx`). Combined with the built-in **coverage** tooling, they cover performance, robustness and documentation with the same toolchain.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func Benchmark<i>Xxx</i>(b *testing.B) { for b.Loop() { … } }</code>
    <span class="syntax-num">(1)</span>
    <span class="std-badge">b.Loop since Go 1.24</span>
  </div>
  <div class="syntax-row">
    <code>func Fuzz<i>Xxx</i>(f *testing.F) { f.Add(<i>seed</i>); f.Fuzz(func(t *testing.T, <i>in</i> string) { … }) }</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since Go 1.18</span>
  </div>
  <div class="syntax-row">
    <code>func Example<i>Xxx</i>() { …; // Output: <i>expected</i> }</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>go test -coverprofile=cover.out; go tool cover -html=cover.out</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — a benchmark. `b.Loop()` runs the body as many times as needed for a stable measurement and keeps the compiler from optimizing the call away. Before Go 1.24 the idiom was `for i := 0; i < b.N; i++ { … }` (still valid).
- **(2)** — a fuzz test. `f.Add` seeds the corpus; the fuzzer then mutates inputs looking for failures. Supported argument types include `string`, `[]byte`, integers, floats, `bool` and `rune`.
- **(3)** — an example. It's compiled, shown in `go doc` / pkg.go.dev, and — if it has an `// Output:` comment — **run and checked** like a test.
- **(4)** — write a coverage profile, then open an HTML view with covered lines in green and uncovered in red.

---

## Explanation

| Command | What it does |
|---|---|
| `go test -bench .` | run benchmarks matching the regexp (tests run too) |
| `go test -run '^$' -bench . -benchmem` | benchmarks only, plus allocations per op |
| `-count=6` | repeat runs; feed results to `benchstat` to compare |
| `go test -fuzz FuzzReverse -fuzztime 30s` | fuzz one target for 30 s (only one `-fuzz` target at a time) |
| `go test -cover` / `-coverprofile=c.out` | percentage / full profile |
| `go tool cover -func=c.out` | per-function coverage table |

When fuzzing finds a failing input, it's saved under `testdata/fuzz/FuzzXxx/`. From then on, plain `go test` re-runs it as a regression case — commit those files.

---

## Examples

The code under test (`textutil.go`) has two ways to join strings and a buggy `Reverse`:

```go
package textutil

import "strings"

func JoinPlus(parts []string) string {
	s := ""
	for _, p := range parts {
		s += p + ","
	}
	return s
}

func JoinBuilder(parts []string) string {
	var b strings.Builder
	for _, p := range parts {
		b.WriteString(p)
		b.WriteByte(',')
	}
	return b.String()
}

// Reverse reverses s byte by byte. (Bug: breaks multi-byte UTF-8.)
func Reverse(s string) string {
	b := []byte(s)
	for i, j := 0, len(b)-1; i < j; i, j = i+1, j-1 {
		b[i], b[j] = b[j], b[i]
	}
	return string(b)
}
```

### 1. Comparing two implementations with benchmarks

```go
// bench_test.go
package textutil

import "testing"

var parts = []string{"alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta"}

func BenchmarkJoinPlus(b *testing.B) {
	for b.Loop() { // Go 1.24+
		JoinPlus(parts)
	}
}

func BenchmarkJoinBuilder(b *testing.B) {
	for b.Loop() {
		JoinBuilder(parts)
	}
}
```

Output of `go test -run '^$' -bench . -benchmem` (Apple M1; your numbers will differ):

```text
goos: darwin
goarch: arm64
pkg: example.com/textutil
cpu: Apple M1
BenchmarkJoinPlus-8      	 4664085	       229.8 ns/op	     248 B/op	       8 allocs/op
BenchmarkJoinBuilder-8   	12435662	        96.79 ns/op	     120 B/op	       4 allocs/op
PASS
ok  	example.com/textutil	2.823s
```

Columns: iterations run, time per op, bytes allocated per op, allocations per op. The `-8` suffix is `GOMAXPROCS`.

### 2. A fuzz test that finds a real bug

```go
// fuzz_test.go
package textutil

import (
	"testing"
	"unicode/utf8"
)

func FuzzReverse(f *testing.F) {
	f.Add("hello") // seed corpus
	f.Add("Go!")
	f.Fuzz(func(t *testing.T, s string) {
		rev := Reverse(s)
		if Reverse(rev) != s {
			t.Errorf("double reverse of %q = %q", s, Reverse(rev))
		}
		if utf8.ValidString(s) && !utf8.ValidString(rev) {
			t.Errorf("Reverse(%q) = %q is not valid UTF-8", s, rev)
		}
	})
}
```

Output of `go test -run '^$' -fuzz FuzzReverse -fuzztime 20s`:

```text
fuzz: elapsed: 0s, gathering baseline coverage: 0/2 completed
fuzz: elapsed: 0s, gathering baseline coverage: 2/2 completed, now fuzzing with 8 workers
fuzz: elapsed: 0s, execs: 340 (20701/sec), new interesting: 3 (total: 5)
--- FAIL: FuzzReverse (0.02s)
    --- FAIL: FuzzReverse (0.00s)
        fuzz_test.go:17: Reverse("΢") = "\xa2\xce" is not valid UTF-8
    
    Failing input written to testdata/fuzz/FuzzReverse/fea308fa5b48d4ad
    To re-run:
    go test -run=FuzzReverse/fea308fa5b48d4ad
FAIL
exit status 1
FAIL	example.com/textutil	0.540s
```

The fuzzer found a two-byte character in well under a second. The fix is to reverse `[]rune(s)` instead of bytes. (The generated input varies between runs.)

### 3. Examples as documentation and tests

```go
// example_test.go
package textutil_test

import (
	"fmt"

	"example.com/textutil"
)

func ExampleJoinBuilder() {
	fmt.Println(textutil.JoinBuilder([]string{"a", "b"}))
	// Output: a,b,
}
```

Output of `go test -run Example -v`:

```text
=== RUN   ExampleJoinBuilder
--- PASS: ExampleJoinBuilder (0.00s)
PASS
ok  	example.com/textutil	0.260s
```

Use `// Unordered output:` when lines may come out in any order (e.g. from a map).

### 4. Coverage report

```bash
go test -coverprofile=cover.out
go tool cover -func=cover.out
go tool cover -html=cover.out   # opens a browser
```

Output:

```text
PASS
coverage: 69.2% of statements
ok  	example.com/textutil	0.834s
example.com/textutil/textutil.go:6:	JoinPlus	0.0%
example.com/textutil/textutil.go:15:	JoinBuilder	100.0%
example.com/textutil/textutil.go:25:	Reverse		100.0%
total:					(statements)	69.2%
```

Benchmarks didn't run (no `-bench`), so `JoinPlus` shows 0% — coverage only counts what tests and examples execute.

---

## Notes / Pitfalls

- **Pre-1.24 benchmarks:** call `b.ResetTimer()` after expensive setup and assign results to a package-level sink so the compiler can't drop the call. `b.Loop()` handles both automatically.
- **Benchmark on a quiet machine** and compare with `benchstat` across `-count=10` runs; a single run is noise.
- **Fuzz targets must be deterministic and fast.** No network, no global state, no sleeping.
- **100% coverage isn't the goal.** Use the HTML view to find *important* untested branches — error paths, edge cases.
- **Coverage across packages:** `go test -coverpkg=./... ./...` counts code exercised by other packages' tests.

---

## See also

- [go test basics](./01-go-test-basics)
- [Table-driven tests and subtests](./02-table-driven-tests-and-subtests)
- [Goroutines and WaitGroups](../concurrency/01-goroutines-and-waitgroups)

Next: [Goroutines and WaitGroups](../concurrency/01-goroutines-and-waitgroups)
