---
title: "Helpers, testdata and golden files"
date: 2026-12-02
description: "Writing test helpers with t.Helper, temporary directories and cleanup with t.TempDir and t.Cleanup, fixtures in testdata/, golden files with an -update flag, and TestMain."
tags: [go, basics, testing]
lang: go
topic: fundamentals
---

# Helpers, `testdata` and golden files

As a test suite grows, you'll want shared helpers, temporary files that clean themselves up, fixture files, and a way to compare large outputs against a saved "known good" copy. The `testing` package covers all of this without extra libraries.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>func <i>helper</i>(t *testing.T, …) { t.Helper(); … }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>dir</i> := t.TempDir()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>t.Cleanup(func() { … })</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>os.ReadFile("testdata/<i>name</i>.golden")</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>func TestMain(m *testing.M) { <i>setup</i>; code := m.Run(); <i>teardown</i>; os.Exit(code) }</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — `t.Helper()` marks the function as a helper: failures are reported at the **caller's** file and line, not inside the helper.
- **(2)** — creates a unique empty directory, deleted automatically when the test (and its subtests) finish.
- **(3)** — registers a function to run after the test completes. Multiple cleanups run in **LIFO** order, like `defer` — but they also work from inside helpers.
- **(4)** — `go test` runs with the **package directory** as the working directory, and the `go` tool ignores directories named `testdata`, so it's the conventional home for fixtures.
- **(5)** — an optional per-package entry point for expensive one-time setup (a database container, a compiled binary). Only one `TestMain` per package.

---

## Explanation

**Golden files** store the expected output of a test in a file instead of a string literal. The workflow:

1. Add a package-level flag: `var update = flag.Bool("update", false, "rewrite golden files")`.
2. In the test, if `*update` is set, write the actual output to `testdata/<test>.golden`.
3. Always read the golden file and compare.
4. When output changes intentionally, run `go test -update`, then **review the diff in git** before committing.

This makes tests for renderers, code generators and formatters easy to write and easy to update.

---

## Examples

### 1. A golden-file test

```go
// report_test.go
package report

import (
	"flag"
	"os"
	"path/filepath"
	"testing"
)

var update = flag.Bool("update", false, "rewrite golden files")

func TestRenderGolden(t *testing.T) {
	got := Render([]Item{{"coffee", 3.5}, {"bagel", 2.25}})

	golden := filepath.Join("testdata", t.Name()+".golden")
	if *update {
		if err := os.WriteFile(golden, []byte(got), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	want, err := os.ReadFile(golden)
	if err != nil {
		t.Fatalf("reading golden file: %v (run with -update to create it)", err)
	}
	if got != string(want) {
		t.Errorf("Render mismatch\n--- got:\n%s--- want:\n%s", got, want)
	}
}
```

First run, before the golden file exists (`go test`):

```text
--- FAIL: TestRenderGolden (0.00s)
    report_test.go:24: reading golden file: open testdata/TestRenderGolden.golden: no such file or directory (run with -update to create it)
FAIL
exit status 1
FAIL	example.com/report	0.494s
```

Create it with `go test -update -v`:

```text
=== RUN   TestRenderGolden
--- PASS: TestRenderGolden (0.00s)
PASS
ok  	example.com/report	0.226s
```

`testdata/TestRenderGolden.golden` now contains:

```text
coffee         3.50
bagel          2.25
TOTAL          5.75
```

### 2. `t.Helper`, `t.TempDir`, `t.Cleanup` and `TestMain`

```go
// store_test.go
package store

import (
	"fmt"
	"os"
	"testing"
)

func TestMain(m *testing.M) {
	fmt.Println("setup: once for the whole package")
	code := m.Run()
	fmt.Println("teardown: after all tests")
	os.Exit(code)
}

// mustLoad fails the test if Load returns an error.
func mustLoad(t *testing.T, dir, key string) string {
	t.Helper() // report failures at the caller's line
	v, err := Load(dir, key)
	if err != nil {
		t.Fatalf("Load(%q): %v", key, err)
	}
	return v
}

func TestSaveLoad(t *testing.T) {
	dir := t.TempDir() // removed automatically after the test
	t.Cleanup(func() { t.Log("cleanup: runs after the test body") })

	if err := Save(dir, "greeting", "hello"); err != nil {
		t.Fatal(err)
	}
	if got := mustLoad(t, dir, "greeting"); got != "hello" {
		t.Errorf("got %q; want %q", got, "hello")
	}
	mustLoad(t, dir, "missing") // line 36: reported here thanks to t.Helper
}
```

Output of `go test -v -count=1` (temp path shortened):

```text
setup: once for the whole package
=== RUN   TestSaveLoad
    store_test.go:36: Load("missing"): open /var/folders/.../TestSaveLoad1923243503/001/missing.txt: no such file or directory
    store_test.go:28: cleanup: runs after the test body
--- FAIL: TestSaveLoad (0.00s)
FAIL
teardown: after all tests
exit status 1
FAIL	example.com/store	1.000s
```

Without `t.Helper()`, the failure would point at line 21 inside `mustLoad` — useless when the helper is called from twenty places.

---

## Notes / Pitfalls

- **`TestMain` must call `os.Exit(m.Run())`** (or just return since Go 1.15, which exits with `m.Run`'s code). Forgetting to call `m.Run()` means no tests execute at all.
- **Deferred calls in `TestMain` don't run** if you call `os.Exit` in the same function — do teardown explicitly before exiting.
- **Golden files need a trailing-newline policy.** Editors may add one; compare exactly what the program writes and let `-update` regenerate.
- **Don't hard-code `/tmp`.** `t.TempDir()` is unique per test, safe for parallel tests, and cleaned up even on failure.
- **`t.Chdir`** (Go 1.24+) changes the working directory for the test and restores it afterwards; `t.Context()` (Go 1.24+) gives a context canceled just before cleanups run.

---

## See also

- [go test basics](./01-go-test-basics)
- [Table-driven tests and subtests](./02-table-driven-tests-and-subtests)
- [Mocks, fakes and httptest](./04-mocks-fakes-and-httptest)
- [defer, panic and recover](../functions/04-defer-panic-and-recover) — LIFO cleanup order

Next: [Mocks, fakes and httptest](./04-mocks-fakes-and-httptest)
