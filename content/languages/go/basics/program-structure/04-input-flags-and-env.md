---
title: "Input, flags & environment"
date: 2026-12-02
description: "Reading stdin line by line with bufio.Scanner, quick input with fmt.Scan, command-line arguments via os.Args and the flag package, and environment variables."
tags: [go, basics, cli]
lang: go
topic: fundamentals
---

# Input, flags & environment

A command-line program gets its input from three places: **standard input** (piped data or the keyboard), **command-line arguments**, and **environment variables**. The standard library covers all three with `bufio`, `os` and `flag` — no third-party package required for simple tools.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>sc := bufio.NewScanner(os.Stdin); for sc.Scan() { sc.Text() }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>n, err := fmt.Scan(&amp;a, &amp;b)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>os.Args</code> &nbsp; <i>// []string, Args[0] is the program</i>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>p := flag.Int("port", 8080, "usage"); flag.Parse()</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>v := os.Getenv("K")</code> &nbsp; <code>v, ok := os.LookupEnv("K")</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1) `bufio.Scanner`** — reads input token by token (lines by default). `Scan()` returns `false` at EOF or on error; check `sc.Err()` afterwards.
- **(2) `fmt.Scan`** — parses whitespace-separated values into pointers. Handy for exercises, fragile for real input.
- **(3) `os.Args`** — raw arguments as a slice of strings; no parsing.
- **(4) `flag`** — declares typed flags with defaults and help text; returns a **pointer** (or fills a variable with `flag.IntVar` etc.).
- **(5) Environment** — `Getenv` returns `""` when unset; `LookupEnv` also tells you *whether* it was set.

---

## Explanation

- `Scanner` has a default **max token size of 64 KiB**. For longer lines call `sc.Buffer(make([]byte, 0, 1024*1024), 10*1024*1024)` or use `bufio.Reader.ReadString('\n')`.
- To split by words instead of lines: `sc.Split(bufio.ScanWords)`.
- The `flag` package accepts `-name value`, `-name=value`, and `--name=value`. Boolean flags must use `-v` or `-v=false` (not `-v false`). Parsing **stops at the first non-flag argument**; the rest is available via `flag.Args()`.
- `-h` / `-help` prints auto-generated usage and exits with status `0`; an invalid value prints an error plus usage and exits with status `2`.

---

## Examples

### 1. Reading lines from stdin

```go
package main

import (
	"bufio"
	"fmt"
	"os"
	"strings"
)

func main() {
	sc := bufio.NewScanner(os.Stdin)
	n := 0
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		n++
		fmt.Printf("%d: %s\n", n, strings.ToUpper(line))
	}
	if err := sc.Err(); err != nil {
		fmt.Fprintln(os.Stderr, "read error:", err)
		os.Exit(1)
	}
	fmt.Println("lines:", n)
}
```

```bash
printf 'hello\n\n  go is fun  \nbye\n' | go run .
```

Output:

```text
1: HELLO
2: GO IS FUN
3: BYE
lines: 3
```

### 2. Quick parsing with `fmt.Scan`

```go
package main

import "fmt"

func main() {
	var name string
	var age int
	fmt.Print("name and age: ")
	n, err := fmt.Scan(&name, &age)
	if err != nil {
		fmt.Println("scan failed after", n, "values:", err)
		return
	}
	fmt.Printf("%s is %d\n", name, age)
}
```

Interactive session (typed input shown after the prompt):

```text
name and age: Ada 36
Ada is 36

name and age: Ada old
scan failed after 1 values: expected integer
```

### 3. Raw arguments with `os.Args`

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Println("program:", os.Args[0])
	fmt.Println("args:", os.Args[1:], "count:", len(os.Args)-1)
	for i, a := range os.Args[1:] {
		fmt.Printf("  [%d] %q\n", i, a)
	}
}
```

```bash
go build -o app . && ./app copy "my file.txt" -x
```

Output:

```text
program: ./app
args: [copy my file.txt -x] count: 3
  [0] "copy"
  [1] "my file.txt"
  [2] "-x"
```

### 4. Typed flags with the `flag` package

```go
package main

import (
	"flag"
	"fmt"
	"time"
)

func main() {
	port := flag.Int("port", 8080, "port to listen on")
	verbose := flag.Bool("v", false, "verbose logging")
	var name string
	flag.StringVar(&name, "name", "world", "who to greet")
	timeout := flag.Duration("timeout", 5*time.Second, "request timeout")
	flag.Parse()

	fmt.Println("port:", *port, "verbose:", *verbose)
	fmt.Println("name:", name, "timeout:", *timeout)
	fmt.Println("positional:", flag.Args(), "count:", flag.NArg())
}
```

```bash
./app -port 9000 -v --name=Ada -timeout 1m30s in.txt out.txt
./app -h
```

Output:

```text
port: 9000 verbose: true
name: Ada timeout: 1m30s
positional: [in.txt out.txt] count: 2
Usage of ./app:
  -name string
    	who to greet (default "world")
  -port int
    	port to listen on (default 8080)
  -timeout duration
    	request timeout (default 5s)
  -v	verbose logging
```

### 5. Environment variables

```go
package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Printf("HOME set? %t\n", os.Getenv("HOME") != "")

	// Getenv can't tell "unset" from "set to empty"
	fmt.Printf("Getenv(APP_MODE) = %q\n", os.Getenv("APP_MODE"))

	if v, ok := os.LookupEnv("APP_MODE"); ok {
		fmt.Printf("APP_MODE is set to %q\n", v)
	} else {
		fmt.Println("APP_MODE is not set, using default")
	}

	os.Setenv("APP_MODE", "")
	v, ok := os.LookupEnv("APP_MODE")
	fmt.Printf("after Setenv: %q %t\n", v, ok)
}
```

Output (with `APP_MODE` unset):

```text
HOME set? true
Getenv(APP_MODE) = ""
APP_MODE is not set, using default
after Setenv: "" true
```

---

## Notes / Pitfalls

- **Always check `sc.Err()`** after the loop — `Scan()` returning `false` doesn't mean "clean EOF". A line longer than the buffer fails with `bufio.Scanner: token too long`.
- **`sc.Bytes()` is reused** on the next `Scan()`; copy it if you keep it. `sc.Text()` returns a fresh string.
- **Flags after positionals are ignored:** `./app in.txt -v` leaves `-v` in `flag.Args()`.
- **Don't forget `flag.Parse()`** — without it every flag keeps its default.
- For subcommands (`git commit -m`) use `flag.NewFlagSet` per command, or a library such as `cobra`.
- `os.Setenv` affects only the current process (and children started after it).

---

## See also

- [Hello world, packages & main](./01-hello-world-packages-and-main) — `os.Exit` and exit codes
- [Numbers & conversions](../variables-and-types/03-numbers-and-conversions) — `strconv` for parsing argument strings
- [The `strings` package cookbook](../strings/02-strings-package-cookbook)

Next: [Operators](./05-operators)
