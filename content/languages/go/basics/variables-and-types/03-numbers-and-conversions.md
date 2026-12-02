---
title: "Numbers & conversions"
date: 2026-12-02
description: "Go's integer, float and complex types, explicit conversions and what they truncate, overflow, parsing numbers with strconv, the math package, and comparing floats safely."
tags: [go, basics, numbers]
lang: go
topic: fundamentals
---

# Numbers & conversions

Go has sized numeric types and **no implicit conversions between them** — not even from `int32` to `int64`. Every conversion is written out as `T(x)`, which makes truncation and overflow visible in the code.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>int &nbsp;int8 &nbsp;int16 &nbsp;int32 &nbsp;int64</code> &nbsp; <code>uint …uint64 &nbsp;uintptr</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>float32 &nbsp;float64</code> &nbsp; <code>complex64 &nbsp;complex128</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>byte</code> = <code>uint8</code>, &nbsp;<code>rune</code> = <code>int32</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>(<i>x</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>n, err := strconv.Atoi(<i>s</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1) Integers** — `int`/`uint` are 64-bit on all common platforms (32-bit on 32-bit targets). Use `int` by default; sized types for binary formats, large arrays or APIs that demand them.
- **(2) Floats / complex** — IEEE-754. Prefer `float64`; untyped float constants default to it.
- **(3) Aliases** — `byte` for raw data, `rune` for a Unicode code point. They are identical to their underlying type.
- **(4) Conversion** — required whenever types differ. Not a function call; no error is returned.
- **(5) Parsing** — strings are converted with `strconv`, never with `int(s)`.

---

## Explanation

| Type | Range |
|---|---|
| `int8` | −128 … 127 |
| `uint8` / `byte` | 0 … 255 |
| `int32` / `rune` | −2,147,483,648 … 2,147,483,647 |
| `int64` / `int` (64-bit) | ±9.22 × 10¹⁸ |
| `float32` | ~7 significant decimal digits |
| `float64` | ~15–17 significant decimal digits |

What conversions do:

- **Integer → narrower integer:** keeps the low bits (wraps).
- **Float → integer:** truncates toward zero. If the value doesn't fit, the result is implementation-specific (no panic!).
- **Integer → float:** may lose precision for large values (`float64` has 53 bits of mantissa).
- **Integer → `string`:** `string(65)` gives `"A"` (a rune), **not** `"65"` — `go vet` warns about it. Use `strconv.Itoa`.

Literals: `1_000_000`, `0b1010`, `0o755`, `0xFF`, `1e6`, `2.5i`. The underscore is just a visual separator.

---

## Examples

### 1. Explicit conversions and what they lose

```go
package main

import "fmt"

func main() {
	i := 300
	f := -3.99
	g := 3.99

	fmt.Println(float64(i) / 7) // int -> float
	fmt.Println(int(f), int(g)) // truncation toward zero
	fmt.Println(uint8(i))       // keeps low 8 bits: 300 - 256
	u := 200
	fmt.Println(int8(u)) // 200 doesn't fit int8: wraps to negative

	var small int32 = 5
	var big int64 = 10
	fmt.Println(int64(small) + big)
}
```

Output:

```text
42.857142857142854
-3 3
44
-56
15
```

Converting a *constant* that the target type can't represent exactly is a compile error instead: `int(3.99)` → `cannot convert 3.99 (untyped float constant) to type int`.

### 2. Parsing and formatting with `strconv`

```go
package main

import (
	"fmt"
	"strconv"
)

func main() {
	n, err := strconv.Atoi("123")
	fmt.Println(n+1, err)

	_, err = strconv.Atoi("12a")
	fmt.Println(err)

	big, err := strconv.ParseInt("ff", 16, 64)
	fmt.Println(big, err)

	_, err = strconv.ParseInt("300", 10, 8)
	fmt.Println(err)

	f, _ := strconv.ParseFloat("2.5e3", 64)
	b, _ := strconv.ParseBool("true")
	fmt.Println(f, b)

	fmt.Println(strconv.Itoa(42)+"!", strconv.FormatInt(255, 2))
}
```

Output:

```text
124 <nil>
strconv.Atoi: parsing "12a": invalid syntax
255 <nil>
strconv.ParseInt: parsing "300": value out of range
2500 true
42! 11111111
```

### 3. The `math` package and special float values

```go
package main

import (
	"fmt"
	"math"
)

func main() {
	fmt.Println(math.Sqrt(2), math.Pow(2, 10), math.Abs(-4.5))
	fmt.Println(math.Floor(-2.5), math.Ceil(-2.5), math.Round(-2.5), math.Trunc(-2.5))
	fmt.Println(math.MaxInt64, math.MaxUint8, math.SmallestNonzeroFloat64)

	zero := 0.0
	inf := 1 / zero
	nan := zero / zero
	fmt.Println(inf, -inf, nan, math.IsInf(inf, 1), math.IsNaN(nan))
	fmt.Println("nan == nan?", nan == nan)
}
```

Output:

```text
1.4142135623730951 1024 4.5
-3 -2 -3 -2
9223372036854775807 255 5e-324
+Inf -Inf NaN true true
nan == nan? false
```

### 4. Comparing floats

```go
package main

import (
	"fmt"
	"math"
)

func almostEqual(a, b, eps float64) bool {
	return math.Abs(a-b) <= eps*math.Max(math.Abs(a), math.Abs(b))
}

func main() {
	a := 0.1
	b := 0.2
	sum := a + b
	fmt.Println(sum, sum == 0.3)
	fmt.Println(almostEqual(sum, 0.3, 1e-9))

	// Money: use integer cents, not floats.
	cents := 10 + 20
	fmt.Printf("$%d.%02d\n", cents/100, cents%100)
}
```

Output:

```text
0.30000000000000004 false
true
$0.30
```

### 5. Complex numbers

```go
package main

import (
	"fmt"
	"math/cmplx"
)

func main() {
	c := complex(3, 4) // complex128
	fmt.Println(c, real(c), imag(c), cmplx.Abs(c))
	fmt.Println(c*c, cmplx.Sqrt(-1))
}
```

Output:

```text
(3+4i) 3 4 5
(-7+24i) (0+1i)
```

---

## Notes / Pitfalls

- **`len()` returns `int`**, so indexing and loop counters should normally be `int` too — mixing in `uint` or `int32` forces conversions everywhere.
- **Unsigned subtraction underflows:** `uint(0) - 1` is `18446744073709551615`. Use `int` for anything that can go negative.
- **Out-of-range float → int conversion silently produces garbage.** Range-check first.
- **Integer overflow is silent** at run time. For checked arithmetic use `math/bits` (`bits.Add64`, `bits.Mul64`) or `math/big` for arbitrary precision.
- `%v` prints floats in the shortest form that round-trips; use `%.2f` or `strconv.FormatFloat` to control digits.

---

## See also

- [Operators](../program-structure/05-operators) — integer division, `%`, overflow
- [Building strings & strconv](../strings/03-building-strings-and-strconv) — formatting numbers into strings
- [Constants & iota](./02-constants-and-iota) — untyped constants and default types

Next: [Pointers](./04-pointers)
