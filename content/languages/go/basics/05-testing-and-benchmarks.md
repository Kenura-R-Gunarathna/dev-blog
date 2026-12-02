---
title: "Testing & Benchmarks"
date: 2026-12-02
description: "Writing unit tests with testing.T, table-driven subtests with t.Run, race detection with go test -race, and benchmarks with testing.B."
tags: [go, basics, testing]
lang: go
topic: basics
---

# Testing & Benchmarks

Testing is built straight into the `go` toolchain — no third-party framework required. Put tests in `*_test.go` next to the code under test.

---

## 1. Table-Driven Unit Tests (`t.Run`)

The standard Go pattern is a slice of test cases run as named subtests:

```go
package mathx

import "testing"

func Add(a, b int) int { return a + b }

func TestAdd(t *testing.T) {
	cases := []struct {
		name string
		a, b int
		want int
	}{
		{"positives", 2, 3, 5},
		{"zero", 0, 7, 7},
		{"negatives", -4, -6, -10},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := Add(tc.a, tc.b)
			if got != tc.want {
				t.Fatalf("Add(%d, %d) = %d, want %d", tc.a, tc.b, got, tc.want)
			}
		})
	}
}
```

---

## 2. Essential `go test` Commands

```bash
go test ./...                     # run all tests in module
go test -v -run TestAdd ./...     # verbose, filter by regex
go test -race ./...               # enable data-race detector (always use in CI!)
go test -cover ./...              # show statement coverage
```

---

## 3. Benchmarks (`testing.B`)

```go
func BenchmarkAdd(b *testing.B) {
	for i := 0; i < b.N; i++ {
		_ = Add(123, 456)
	}
}
```

Run benchmarks with allocation stats:

```bash
go test -bench=. -benchmem ./...
```
