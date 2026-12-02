---
title: "Control Flow & Loops"
date: 2026-12-02
description: "if with init statements, tagless and value switch, and Go's single loop keyword for (C-style, while-style, range, and Go 1.22+ range over integers)."
tags: [go, basics, loops]
lang: go
topic: basics
---

# Control Flow & Loops

## 1. `if` with Init Statement

Go lets you run a short statement right before the condition — keeping `err` scoped tightly to the `if`:

```go
if n, err := strconv.Atoi("42"); err != nil {
	return err
} else {
	fmt.Println("parsed:", n)
}
```

---

## 2. `switch` (No `break` Needed)

Go `switch` cases **do not fall through** by default, can match multiple values, and even work without a tag (replacing long `if / else if` chains):

```go
// Value switch with multiple matches
switch ext {
case ".go", ".mod":
	fmt.Println("Go file")
case ".rs":
	fmt.Println("Rust file")
default:
	fmt.Println("other")
}

// Tagless switch (clean if/else-if replacement)
switch {
case score >= 90:
	grade = "A"
case score >= 80:
	grade = "B"
default:
	grade = "C"
}
```

---

## 3. `for` — Go's Only Loop Keyword

Go has no `while` or `do-while`; `for` covers every loop pattern:

```go
// 1. Classic C-style
for i := 0; i < 5; i++ {
	fmt.Println(i)
}

// 2. Go 1.22+ integer range
for i := range 5 {
	fmt.Println(i) // 0, 1, 2, 3, 4
}

// 3. While-style
for retry < 3 {
	retry++
}

// 4. Infinite loop
for {
	if done {
		break
	}
}

// 5. Range over slice (index + value copy)
for i, v := range items {
	fmt.Println(i, v)
}
// Mutating slice elements? Use items[i], not v (v is a copy!)
for i := range items {
	items[i] *= 2
}
```
