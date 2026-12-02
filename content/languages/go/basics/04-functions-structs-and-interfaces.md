---
title: "Functions, Structs & Interfaces"
date: 2026-12-02
description: "Multiple return values, defer cleanup, structs with value vs pointer receivers, and implicit interfaces in Go."
tags: [go, basics, functions, structs, interfaces]
lang: go
topic: basics
---

# Functions, Structs & Interfaces

## 1. Functions, Multiple Returns & `defer`

Go functions idiomatically return `(result, error)`. `defer` schedules a cleanup call to run right before the enclosing function returns (LIFO order):

```go
func readHeader(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close() // guaranteed to run on every return path

	buf := make([]byte, 16)
	n, err := f.Read(buf)
	return string(buf[:n]), err
}
```

---

## 2. Structs & Value vs. Pointer Receivers

Use a **pointer receiver (`*T`)** when the method mutates the struct, when the struct is large, or for consistency if any other method on `T` uses `*T`:

```go
type Counter struct {
	Name  string
	Value int
}

// Value receiver: operates on a copy (read-only)
func (c Counter) Summary() string {
	return fmt.Sprintf("%s=%d", c.Name, c.Value)
}

// Pointer receiver: mutates the actual Counter
func (c *Counter) Inc(delta int) {
	c.Value += delta
}
```

---

## 3. Implicit Interfaces

Go has no `implements` keyword. Any type that defines the required methods automatically satisfies the interface:

```go
type Notifier interface {
	Send(msg string) error
}

type ConsoleNotifier struct{}

func (ConsoleNotifier) Send(msg string) error {
	fmt.Println(msg)
	return nil
}

// ConsoleNotifier satisfies Notifier automatically!
func alert(n Notifier) {
	_ = n.Send("disk 90% full")
}
```

> [!TIP]
> Follow Go's rule of thumb: **accept interfaces, return concrete structs**, and keep interfaces small (1–3 methods like `io.Reader` / `io.Writer`).
