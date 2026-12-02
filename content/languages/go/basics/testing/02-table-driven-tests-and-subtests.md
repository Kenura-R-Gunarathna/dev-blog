---
title: "Table-driven tests and subtests"
date: 2026-12-02
description: "Writing table-driven tests in Go with t.Run subtests, running cases in parallel with t.Parallel, and naming cases so you can target them with -run."
tags: [go, basics, testing]
lang: go
topic: fundamentals
---

# Table-driven tests and subtests

The idiomatic way to test a function against many inputs is a **table**: a slice of test cases (input + expected output) and one loop that checks each. Wrapping each iteration in **`t.Run`** turns it into a named **subtest**, so failures name the exact case, cases can be run individually, and they can run in parallel.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>tests := []struct{ name, input, want string }{ {…}, {…} }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>for _, tc := range tests { t.Run(tc.name, func(t *testing.T) { … }) }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>t.Parallel()</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>go test -run 'TestMake/extra_spaces'</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — the table: usually a slice of an **anonymous struct**. Include a `name` field.
- **(2)** — `t.Run(name, f)` runs `f` as a subtest with its own `*testing.T`. `t.Fatal` inside it stops only that subtest; the loop continues.
- **(3)** — marks the (sub)test as parallel: it pauses until its parent's function returns, then runs concurrently with the other parallel subtests.
- **(4)** — `-run` takes `Parent/Child` regexps separated by `/`. Spaces in subtest names become underscores.

---

## Explanation

- **Why a slice, not a map?** A slice keeps cases in a stable order, so output is reproducible. Maps iterate randomly.
- **Loop variable capture:** since Go 1.22, `tc` is a fresh variable per iteration, so closures — even parallel ones — see the right case. Older code has `tc := tc` before `t.Run`; it's harmless but no longer needed.
- **Parent waits for children:** a test function doesn't complete until all its subtests (including parallel ones) finish, so `t.Cleanup` in the parent runs after them.
- Limit parallelism with `-parallel n` (default: `GOMAXPROCS`).

---

## Examples

### 1. A table-driven test with one failing case

```go
// slug.go
package slug

import (
	"strings"
	"unicode"
)

// Make turns a title into a URL slug: "Hello, World!" -> "hello-world".
func Make(title string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(title) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			dash = false
		case !dash && b.Len() > 0:
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimSuffix(b.String(), "-")
}
```

```go
// slug_test.go
package slug

import "testing"

func TestMake(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{name: "simple", input: "Hello World", want: "hello-world"},
		{name: "punctuation", input: "Hello, World!", want: "hello-world"},
		{name: "extra spaces", input: "  Go   Basics  ", want: "go-basics"},
		{name: "digits", input: "Go 1.23 release", want: "go-1.23-release"},
		{name: "empty", input: "", want: ""},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := Make(tc.input)
			if got != tc.want {
				t.Errorf("Make(%q) = %q; want %q", tc.input, got, tc.want)
			}
		})
	}
}
```

Output of `go test -v`:

```text
=== RUN   TestMake
=== RUN   TestMake/simple
=== RUN   TestMake/punctuation
=== RUN   TestMake/extra_spaces
=== RUN   TestMake/digits
    slug_test.go:22: Make("Go 1.23 release") = "go-1-23-release"; want "go-1.23-release"
=== RUN   TestMake/empty
--- FAIL: TestMake (0.00s)
    --- PASS: TestMake/simple (0.00s)
    --- PASS: TestMake/punctuation (0.00s)
    --- PASS: TestMake/extra_spaces (0.00s)
    --- FAIL: TestMake/digits (0.00s)
    --- PASS: TestMake/empty (0.00s)
FAIL
exit status 1
FAIL	example.com/slug	0.502s
```

Every other case still ran, and the failure names both the subtest and the input. (Here the *expectation* was wrong — `.` isn't kept in slugs — which tables make easy to spot and fix.)

### 2. Running a single case

```bash
go test -run 'TestMake/extra_spaces' -v
```

Output:

```text
=== RUN   TestMake
=== RUN   TestMake/extra_spaces
--- PASS: TestMake (0.00s)
    --- PASS: TestMake/extra_spaces (0.00s)
PASS
ok  	example.com/slug	0.245s
```

### 3. Parallel subtests

Three subtests that each sleep 100–300 ms finish in about 300 ms total, not 600 ms.

```go
// par_test.go
package slug

import (
	"testing"
	"time"
)

func TestSlowLookups(t *testing.T) {
	cases := []struct {
		name  string
		delay time.Duration
	}{
		{"cache", 100 * time.Millisecond},
		{"db", 200 * time.Millisecond},
		{"api", 300 * time.Millisecond},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel() // pause, then run alongside the other parallel subtests
			time.Sleep(tc.delay)
		})
	}
}
```

Output of `go test -run TestSlowLookups -v -count=1`:

```text
=== RUN   TestSlowLookups
=== RUN   TestSlowLookups/cache
=== PAUSE TestSlowLookups/cache
=== RUN   TestSlowLookups/db
=== PAUSE TestSlowLookups/db
=== RUN   TestSlowLookups/api
=== PAUSE TestSlowLookups/api
=== CONT  TestSlowLookups/cache
=== CONT  TestSlowLookups/db
=== CONT  TestSlowLookups/api
--- PASS: TestSlowLookups (0.00s)
    --- PASS: TestSlowLookups/cache (0.10s)
    --- PASS: TestSlowLookups/db (0.20s)
    --- PASS: TestSlowLookups/api (0.30s)
PASS
ok  	example.com/slug	0.825s
```

`PAUSE` shows each subtest yielding at `t.Parallel()`; `CONT` shows it resuming once `TestSlowLookups` returns. The `CONT` order can differ between runs.

---

## Notes / Pitfalls

- **Name cases for humans.** `"empty input"`, `"unicode title"` beat `"case 3"`. Names must be unique; duplicates get a `#01` suffix.
- **Keep the table close to the logic.** If cases need wildly different setup, separate test functions are clearer than a table full of flags.
- **Add a `wantErr bool` (or `wantErr error`) field** for functions that can fail, and check it before comparing values.
- **Parallel tests must not share mutable state** (global vars, the same temp file). Use `t.TempDir()` per subtest and run with `-race`.
- **`t.Parallel` and `t.Setenv` don't mix** — `t.Setenv` panics in a parallel test because environment variables are process-wide.

---

## See also

- [go test basics](./01-go-test-basics)
- [Helpers, testdata and golden files](./03-helpers-testdata-and-golden-files)
- [Structs and embedding](../types/01-structs-and-embedding) — anonymous structs

Next: [Helpers, testdata and golden files](./03-helpers-testdata-and-golden-files)
