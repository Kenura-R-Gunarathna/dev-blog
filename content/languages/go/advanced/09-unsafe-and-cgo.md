---
title: "unsafe & cgo"
date: 2026-12-02
description: "The unsafe.Pointer rules, zero-copy conversions with unsafe.String and unsafe.Slice, calling C with cgo, its costs, and how CGO_ENABLED affects cross-compilation."
tags: [go, advanced, unsafe, cgo]
lang: go
topic: advanced
---

# unsafe & cgo

`unsafe` steps around Go's type system; `cgo` steps outside the Go runtime to call C. Both are occasionally necessary — zero-copy parsing, memory layout control, wrapping a C library like SQLite or libsodium — and both give up guarantees the rest of Go relies on: memory safety, portability, fast builds, and trivial cross-compilation.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>unsafe.Pointer(&amp;x) / (*T)(<i>p</i>) / uintptr(<i>p</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>unsafe.Sizeof(<i>x</i>) / unsafe.Alignof(<i>x</i>) / unsafe.Offsetof(<i>s.f</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>unsafe.Add(<i>p</i>, <i>n</i>) / unsafe.Slice(<i>ptr</i>, <i>len</i>)</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since Go 1.17</span>
  </div>
  <div class="syntax-row">
    <code>unsafe.String(<i>ptr</i>, <i>len</i>) / unsafe.StringData(<i>s</i>) / unsafe.SliceData(<i>b</i>)</code>
    <span class="syntax-num">(4)</span>
    <span class="std-badge">since Go 1.20</span>
  </div>
  <div class="syntax-row">
    <code>/* C code */ import "C"; C.<i>func</i>(...)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Convert between arbitrary pointer types via `unsafe.Pointer`, or to an integer address.
2. Compile-time layout facts: size, alignment, field offset (all return `uintptr` constants).
3. Pointer arithmetic, and building a slice from a pointer plus length.
4. Zero-copy string ↔ bytes conversion primitives.
5. **cgo**: a comment immediately before `import "C"` is the C preamble; its functions and types appear under `C.`.

---

## Explanation

### The unsafe.Pointer rules

`go vet` checks these; anything else is invalid even if it seems to work:

1. **`*T1` → `unsafe.Pointer` → `*T2`**, if `T2` is no larger than `T1` and they share an equivalent memory layout (e.g. `math.Float64bits`).
2. **`unsafe.Pointer` → `uintptr`** to print or inspect an address. The integer is **not** a reference: the GC may free or move (stacks) the object.
3. **Pointer arithmetic** — `unsafe.Pointer(uintptr(p) + off)` — only in **a single expression**, never storing the `uintptr` in a variable. Prefer `unsafe.Add(p, off)`.
4. **Converting to `uintptr` in a `syscall.Syscall` argument list**, which the compiler special-cases.
5. **`reflect.Value.Pointer` / `UnsafeAddr` results** converted back immediately.
6. **`reflect.SliceHeader` / `StringHeader`** manipulation — deprecated; use `unsafe.Slice` / `unsafe.String`.

### Zero-copy conversions

`unsafe.String(unsafe.SliceData(b), len(b))` creates a string sharing `b`'s bytes. Strings are assumed immutable — the compiler and runtime may cache, intern, or compare them by pointer — so **mutating `b` afterwards is undefined behavior**. Likewise, `unsafe.Slice(unsafe.StringData(s), len(s))` returns bytes you must never write (string literals live in read-only memory: writing segfaults). Remember the compiler already avoids copies in many cases (see [escape analysis](./03-escape-analysis-and-allocations)); use these only when a profile shows the copy matters.

### cgo

- A **cgo call costs ~20–50 ns** versus ~1–2 ns for a Go call: the runtime switches to the system stack, marks the M as in a syscall (so the scheduler can hand off its P), and returns. Batch work into fewer, bigger calls.
- **Pointer passing rules**: C may receive a Go pointer only for the duration of the call, and the pointed-to memory must not contain Go pointers. C must not keep it. To hand Go values to C long-term, use `runtime/cgo.Handle`. `GODEBUG=cgocheck=1` (default) catches some violations at runtime.
- **Memory from C is not GC-managed.** `C.CString` and `C.malloc` must be freed with `C.free`.
- **Each blocked C call holds an OS thread**, like a blocking syscall (see [runtime & scheduler](./01-runtime-and-scheduler)).
- **Builds** need a C toolchain, are slower, and lose static linking by default.

### CGO_ENABLED and cross-compiling

`CGO_ENABLED` defaults to `1` when a native C compiler is found and you're **not** cross-compiling; it defaults to `0` when `GOOS`/`GOARCH` differ from the host (or no `CC` is found — Go 1.20+). With `CGO_ENABLED=0`:

- Files with `import "C"` are excluded (they carry an implicit `cgo` build tag).
- `net` and `os/user` use pure-Go implementations (resolver reads `/etc/resolv.conf`; no NSS).
- The binary is fully static — ideal for `scratch`/distroless containers.

Cross-compiling **with** cgo requires a C cross-compiler: `CC=aarch64-linux-gnu-gcc CGO_ENABLED=1 GOOS=linux GOARCH=arm64 go build`, or `zig cc` as a portable cross-compiler.

---

## Examples

### 1. Layout, pointer arithmetic, and zero-copy strings

```go
package main

import (
	"fmt"
	"unsafe"
)

type Header struct {
	Flag  bool  // 1 byte + 7 padding
	Count int64 // 8 bytes
	Tiny  bool  // 1 byte + 7 padding
}

type Packed struct {
	Count int64
	Flag  bool
	Tiny  bool // both bools share one 8-byte slot
}

func BytesToString(b []byte) string {
	if len(b) == 0 {
		return ""
	}
	return unsafe.String(unsafe.SliceData(b), len(b)) // b must never change again
}

func StringToBytes(s string) []byte {
	return unsafe.Slice(unsafe.StringData(s), len(s)) // read-only!
}

func main() {
	fmt.Println("Header:", unsafe.Sizeof(Header{}), "bytes; Packed:", unsafe.Sizeof(Packed{}), "bytes")
	fmt.Println("Count offset:", unsafe.Offsetof(Header{}.Count), "align:", unsafe.Alignof(Header{}.Count))

	arr := [4]int32{10, 20, 30, 40}
	third := *(*int32)(unsafe.Add(unsafe.Pointer(&arr[0]), 2*unsafe.Sizeof(arr[0])))
	fmt.Println("arr[2] via pointer math:", third)

	f := 1.0
	fmt.Printf("bits of 1.0: %#016x\n", *(*uint64)(unsafe.Pointer(&f))) // rule 1

	b := []byte("hello")
	fmt.Println(BytesToString(b), len(StringToBytes("world")))
}
```

Output:

```text
Header: 24 bytes; Packed: 16 bytes
Count offset: 8 align: 8
arr[2] via pointer math: 30
bits of 1.0: 0x3ff0000000000000
hello 5
```

Reordering fields largest-first saved 8 bytes per struct — worthwhile in a slice of millions. The `fieldalignment` analyzer (`golang.org/x/tools`) finds these automatically.

### 2. Calling C with cgo

```go
package main

/*
#cgo CFLAGS: -O2
#include <stdlib.h>
#include <string.h>

static int add(int a, int b) { return a + b; }

static size_t count_vowels(const char *s) {
    size_t n = 0;
    for (; *s; s++) if (strchr("aeiouAEIOU", *s)) n++;
    return n;
}
*/
import "C"

import (
	"fmt"
	"unsafe"
)

func main() {
	fmt.Println("C.add:", C.add(2, 3))

	cs := C.CString("Gophers are awesome") // malloc'd copy in C memory
	defer C.free(unsafe.Pointer(cs))      // the Go GC never frees it
	fmt.Println("vowels:", C.count_vowels(cs))

	fmt.Println("round trip:", C.GoString(cs)) // copy back into Go memory
}
```

Output:

```text
C.add: 5
vowels: 8
round trip: Gophers are awesome
```

For a real library, link with `#cgo LDFLAGS: -lsqlite3` or `#cgo pkg-config: libsodium`.

### 3. The cost of crossing the boundary

```go
/*
static int add(int a, int b) { return a + b; }
*/
import "C"

func CAdd(a, b int) int { return int(C.add(C.int(a), C.int(b))) }

//go:noinline
func GoAdd(a, b int) int { return a + b }
```

`go test -bench=.` (Apple M1):

```text
BenchmarkGoAdd-8    	565205368	         2.157 ns/op
BenchmarkCgoAdd-8   	49538076	        24.08 ns/op
```

An 11× overhead on a trivial call. Calling C once per pixel or per row is a mistake; pass whole buffers instead.

### 4. CGO_ENABLED and cross-compilation

```bash
# Pure Go program: static Linux binary from a Mac
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o app-linux .
file app-linux
```

```text
app-linux: ELF 64-bit LSB executable, ARM aarch64, version 1 (SYSV), statically linked, ...
```

```bash
# The cgo program with cgo disabled
CGO_ENABLED=0 go build .
```

```text
package example.com/adv/p09b: build constraints exclude all Go files in .../p09b
```

Give cgo-dependent packages a pure-Go fallback file (`//go:build !cgo`) if the package must build everywhere — see [build tooling](./10-build-tooling-tags-embed-and-generate).

---

## Pitfalls

- **Storing a `uintptr` and converting it back later.** The GC doesn't track it; the object may be gone or (for stack objects) moved.
- **Mutating bytes behind an `unsafe.String`.** Map keys and interned strings silently change — bugs that are nearly impossible to debug.
- **Assuming layout across architectures.** `int` and pointer sizes differ on 32-bit targets; use `unsafe.Sizeof`, never hard-coded numbers.
- **Leaking C memory.** Every `C.CString`/`C.CBytes` needs a matching `C.free`.
- **C keeping Go pointers.** Callbacks and async C APIs need `cgo.Handle` or C-allocated memory.
- **Assuming static binaries.** With cgo enabled, `net` may link against libc; Alpine (musl) vs glibc mismatches cause "not found" errors at startup. Build with `CGO_ENABLED=0` when you can.
- **Using `unsafe` for performance without a profile.** It rarely beats what the compiler already does.

---

## See also

- [Escape analysis & allocations](./03-escape-analysis-and-allocations) — safe ways to avoid string/byte copies
- [Reflection](./08-reflection) — the safer runtime-introspection tool
- [Build tooling](./10-build-tooling-tags-embed-and-generate) — build tags and cross-compilation details

## Official reference

- [`unsafe` package](https://pkg.go.dev/unsafe)
- [cgo command documentation](https://pkg.go.dev/cmd/cgo)
- [`runtime/cgo.Handle`](https://pkg.go.dev/runtime/cgo#Handle)

**Next:** [Build Tooling: Tags, Embed & Generate](./10-build-tooling-tags-embed-and-generate)
