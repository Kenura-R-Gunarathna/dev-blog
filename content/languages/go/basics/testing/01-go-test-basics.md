---
title: "go test basics"
date: 2026-12-02
description: "Writing your first Go tests: _test.go files, TestXxx functions, t.Error vs t.Fatal, and the go test flags you will use every day."
tags: [go, basics, testing]
lang: go
topic: fundamentals
---

# `go test` basics

Go's test framework is built in: no external runner, no assertion library. A test is an ordinary function in a file ending in `_test.go`, named `TestXxx`, taking a `*testing.T`. `go test` finds, compiles and runs them. Failures are reported by calling methods on `t`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>name</i>_test.go</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>func Test<i>Xxx</i>(t *testing.T) { … }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>t.Errorf(<i>format</i>, <i>args</i>...)  ·  t.Fatalf(<i>format</i>, <i>args</i>...)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>go test [-v] [-run <i>regexp</i>] [-count=1] [-race] [-cover] [./...]</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — test files sit next to the code. They are excluded from normal builds. Use `package calc` to test internals, or `package calc_test` to test only the exported API (a "black-box" test).
- **(2)** — `Xxx` must start with an uppercase letter (or digit/underscore): `TestAdd`, `TestParse_Empty`. `Testadd` is silently ignored.
- **(3)** — `Error`/`Errorf` record a failure and **continue**; `Fatal`/`Fatalf` record a failure and **stop this test** immediately (via `runtime.Goexit`). `t.Log` prints only on failure or with `-v`.
- **(4)** — the most common flags, described below.

---

## Explanation

| Flag | Effect |
|---|---|
| `-v` | verbose: print every test name and `t.Log` output |
| `-run 'Add\|Abs'` | run only tests whose name matches the regexp |
| `-count=1` | bypass the test cache (cached results print `(cached)`) |
| `-race` | enable the data race detector (slower, catches concurrency bugs) |
| `-cover` | print the percentage of statements executed |
| `-failfast` | stop after the first failing test |
| `-short` | sets `testing.Short()` so slow tests can skip themselves |
| `./...` | test this package and every package below it |

**Error or Fatal?** Use `Fatal` when continuing makes no sense — typically after an unexpected error, when the value you'd check next is `nil`. Use `Error` for independent checks so one run reports every mismatch.

---

## Examples

### 1. A first test

```go
// calc.go
package calc

func Add(a, b int) int { return a + b }

// Abs returns the absolute value of n. (Bug: wrong for negatives.)
func Abs(n int) int {
	if n < 0 {
		return n
	}
	return n
}
```

```go
// calc_test.go
package calc

import "testing"

func TestAdd(t *testing.T) {
	got := Add(2, 3)
	if got != 5 {
		t.Errorf("Add(2, 3) = %d; want 5", got)
	}
}

func TestAbs(t *testing.T) {
	if got := Abs(4); got != 4 {
		t.Errorf("Abs(4) = %d; want 4", got)
	}
	if got := Abs(-4); got != 4 {
		t.Errorf("Abs(-4) = %d; want 4", got)
	}
}
```

Output of `go test -v`:

```text
=== RUN   TestAdd
--- PASS: TestAdd (0.00s)
=== RUN   TestAbs
    calc_test.go:17: Abs(-4) = -4; want 4
--- FAIL: TestAbs (0.00s)
FAIL
exit status 1
FAIL	example.com/calc	0.945s
```

The message format `Func(args) = got; want expected` is the Go convention — it tells the reader exactly what was called and what went wrong.

### 2. Selecting tests and measuring coverage

```bash
go test -run TestAdd -cover
```

Output:

```text
PASS
coverage: 25.0% of statements
ok  	example.com/calc	0.778s
```

### 3. `t.Fatal` when the next check would crash

```go
// config_test.go
package config

import "testing"

func TestParse(t *testing.T) {
	cfg, err := Parse("api") // input missing "="
	if err != nil {
		t.Fatalf("Parse: unexpected error: %v", err) // stop: cfg is nil
	}
	if cfg.Name != "api" { // would panic on a nil cfg without Fatal
		t.Errorf("Name = %q; want %q", cfg.Name, "api")
	}
}
```

Output of `go test -v -count=1`:

```text
=== RUN   TestParse
    config_test.go:8: Parse: unexpected error: missing '='
--- FAIL: TestParse (0.00s)
FAIL
exit status 1
FAIL	example.com/config	0.512s
```

### 4. The race detector

`go test -race` instruments memory accesses. Two goroutines incrementing a shared `count` without a lock produce (heavily trimmed):

```text
==================
WARNING: DATA RACE
Read at 0x00c0001121e8 by goroutine 8:
  example.com/config.TestCounterRace.func1()
      .../race_test.go:15 +0x68

Previous write at 0x00c0001121e8 by goroutine 7:
  ...
==================
--- FAIL: TestCounterRace (0.00s)
    testing.go:1712: race detected during execution of test
FAIL
```

Run `-race` in CI on every package; it only reports races that actually happen during the run, so good concurrency tests matter.

---

## Notes / Pitfalls

- **Never call `t.Fatal` from a goroutine you started** — it only stops that goroutine, not the test. Use `t.Error` there and return, or send errors back on a channel.
- **Cached results:** `ok example.com/calc (cached)` means nothing re-ran. Add `-count=1` when tests depend on files, env vars or the network.
- **Use `cmp` helpers for big values.** For structs and slices, `reflect.DeepEqual` or the `github.com/google/go-cmp/cmp` package (`cmp.Diff`) give readable diffs.
- **Skip intentionally:** `t.Skip("needs docker")` or `if testing.Short() { t.Skip(…) }`.

---

## See also

- [Table-driven tests and subtests](./02-table-driven-tests-and-subtests)
- [Benchmarks, fuzzing and coverage](./05-benchmarks-fuzzing-and-coverage)
- [Mutexes and sync](../concurrency/03-mutexes-and-sync) — fixing races the detector finds

Next: [Table-driven tests and subtests](./02-table-driven-tests-and-subtests)
