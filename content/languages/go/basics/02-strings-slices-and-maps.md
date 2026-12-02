---
title: "Strings, Slices & Maps"
date: 2026-12-02
description: "Working with UTF-8 strings and runes, dynamic slices (make, append, sub-slice aliasing), and maps in Go."
tags: [go, basics, strings, slices, maps]
lang: go
topic: basics
---

# Strings, Slices & Maps

## 1. Strings, Bytes & Runes

A Go `string` is an **immutable UTF-8 byte slice**. Indexing `s[i]` gives a `byte` (`uint8`), while `for i, r := range s` decodes full Unicode code points (`rune` = `int32`):

```go
package main

import (
	"fmt"
	"strings"
)

func main() {
	s := "hello, 世界"
	fmt.Println(len(s))        // 13 bytes (UTF-8), NOT 9 characters
	fmt.Println(len([]rune(s))) // 9 Unicode characters

	for i, r := range s {
		fmt.Printf("%d:%c ", i, r)
	}

	// Common strings helpers
	parts := strings.Split("a,b,c", ",")
	joined := strings.Join(parts, "-")
	clean := strings.TrimSpace("  hi  ")
	has := strings.Contains(joined, "b")
	fmt.Println(parts, joined, clean, has)
}
```

> [!TIP]
> Building strings in a loop? Use `strings.Builder` instead of `s += ...` to avoid $O(n^2)$ allocations.

---

## 2. Slices (`[]T`)

A slice is a 3-word header `(ptr, len, cap)` pointing into a backing array:

```go
// Pre-allocate capacity when you know the approximate size
nums := make([]int, 0, 16)
nums = append(nums, 10, 20, 30)

// Sub-slicing shares the SAME backing array!
sub := nums[1:3] // [20, 30]
sub[0] = 99      // ALSO mutates nums[1] -> 99!

// Safe independent copy
cp := make([]int, len(nums))
copy(cp, nums)
```

---

## 3. Maps (`map[K]V`)

Always initialize a map with `make` or a literal before writing (writing to a `nil` map panics; reading returns the zero value):

```go
counts := make(map[string]int)
counts["go"]++
counts["rust"] = 5

// Comma-ok idiom distinguishes "missing key" from "key with value 0"
if v, ok := counts["python"]; ok {
	fmt.Println("found:", v)
} else {
	fmt.Println("missing")
}

delete(counts, "rust")
```

> [!WARNING]
> Map iteration order in Go is **intentionally randomized**. Sort the keys (`slices.Sort`) if you need deterministic output.
