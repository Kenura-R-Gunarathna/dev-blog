---
title: "Reading Input & Command-Line Args"
date: 2026-12-02
description: "Reading lines from stdin, parsing them into numbers, accessing command-line arguments and environment variables, and a first look at clap's derive API."
tags: [rust, basics, io]
lang: rust
topic: fundamentals
---

# Reading Input & Command-Line Args

A program gets data from three everyday places: **standard input** (typed text or a pipe), **command-line arguments**, and **environment variables**. All three are in the standard library (`std::io` and `std::env`); for real CLIs with flags and `--help`, the `clap` crate does the heavy lifting.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::io::stdin().read_line(&amp;mut <i>buf</i>) -&gt; io::Result&lt;usize&gt;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::io::stdin().lines() -&gt; impl Iterator&lt;Item = io::Result&lt;String&gt;&gt;</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since 1.62</span>
  </div>
  <div class="syntax-row">
    <code><i>text</i>.trim().parse::&lt;<i>T</i>&gt;() -&gt; Result&lt;<i>T</i>, <i>T</i>::Err&gt;</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::env::args() -&gt; impl Iterator&lt;Item = String&gt;</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>std::env::var(<i>key</i>) -&gt; Result&lt;String, VarError&gt;</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** **appends** one line, including its trailing newline, to `buf` and returns the bytes read. `Ok(0)` means end of input (EOF).
- **(2)** yields each line *without* the newline. `stdin().lock().lines()` (via `BufRead`) is the older spelling and still common.
- **(3)** `parse` works for any type implementing `FromStr`: integers, floats, `bool`, `char`, `IpAddr`… Always `trim()` first.
- **(4)** element 0 is the program path; real arguments start at index 1. Panics if an argument is not valid Unicode (use `args_os` for that case).
- **(5)** fails with `VarError::NotPresent` or `VarError::NotUnicode`.

---

## Explanation

`read_line` needs a `&mut String` because it reuses your buffer instead of allocating — handy in loops (call `buf.clear()` between reads). Every read returns an `io::Result`, since stdin can fail (for example, if it was closed).

`print!` does not flush, so when you prompt on the same line as the answer you must flush stdout yourself, otherwise the prompt may appear *after* the user types.

---

## Examples

### 1. Prompt and read one line

```rust
use std::io::{self, Write};

fn main() {
    print!("What's your name? ");
    io::stdout().flush().unwrap(); // show the prompt before blocking

    let mut name = String::new();
    io::stdin()
        .read_line(&mut name)
        .expect("failed to read stdin");

    let name = name.trim(); // drop the trailing "\n" (or "\r\n" on Windows)
    println!("Hello, {name}!");
}
```

Output (typing `Ada`):

```text
What's your name? Ada
Hello, Ada!
```

### 2. Parsing a number, handling bad input

```rust
use std::io;

fn main() {
    let mut line = String::new();
    io::stdin().read_line(&mut line).unwrap();

    match line.trim().parse::<i32>() {
        Ok(n) => println!("{n} squared is {}", n * n),
        Err(e) => println!("not a number: {e}"),
    }
}
```

Output for input `12`, then for input `abc`:

```text
12 squared is 144
not a number: invalid digit found in string
```

Without the `trim()`, even `12` would fail, because the string is `"12\n"`.

### 3. Reading every line until EOF

This pattern handles piped input such as `printf '1 2 3\n4 x 5\n\n10\n' | cargo run`:

```rust
use std::io;

fn main() {
    let mut total = 0;
    let mut bad = 0;

    for line in io::stdin().lines() {
        let line = line.expect("read error");
        for word in line.split_whitespace() {
            match word.parse::<i64>() {
                Ok(n) => total += n,
                Err(_) => bad += 1,
            }
        }
    }
    println!("sum = {total}, skipped = {bad}");
}
```

Output:

```text
sum = 25, skipped = 1
```

When typing interactively, end input with <kbd>Ctrl</kbd>+<kbd>D</kbd> (Unix) or <kbd>Ctrl</kbd>+<kbd>Z</kbd> then Enter (Windows).

### 4. Command-line arguments and environment variables

Run as `cargo run -- hello "two words" --flag` (everything after `--` goes to your program), with `APP_PORT` unset:

```rust
use std::env;

fn main() {
    let args: Vec<String> = env::args().collect();
    println!("{} user args: {:?}", args.len() - 1, &args[1..]);

    for (i, arg) in env::args().skip(1).enumerate() {
        println!("  arg {i}: {arg}");
    }

    match env::var("APP_PORT") {
        Ok(v) => println!("APP_PORT = {v}"),
        Err(e) => println!("APP_PORT: {e}"),
    }
    let port: u16 = env::var("APP_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);
    println!("listening on {port}");
}
```

Output:

```text
3 user args: ["hello", "two words", "--flag"]
  arg 0: hello
  arg 1: two words
  arg 2: --flag
APP_PORT: environment variable not found
listening on 8080
```

With `APP_PORT=3000 cargo run` the last two lines become `APP_PORT = 3000` and `listening on 3000`. With `APP_PORT=abc`, `parse` fails and the default `8080` is used.

### 5. A real CLI with `clap` (derive)

Add the dependency with `cargo add clap --features derive`. Doc comments become help text:

```rust
use clap::Parser;

/// Greet someone a number of times.
#[derive(Parser, Debug)]
#[command(version, about)]
struct Args {
    /// Name of the person to greet
    name: String,

    /// How many times to greet
    #[arg(short, long, default_value_t = 1)]
    count: u8,

    /// Shout the greeting
    #[arg(long)]
    loud: bool,
}

fn main() {
    let args = Args::parse();
    for _ in 0..args.count {
        let msg = format!("Hello, {}!", args.name);
        if args.loud {
            println!("{}", msg.to_uppercase());
        } else {
            println!("{msg}");
        }
    }
}
```

Output of `greet Ada -c 2 --loud`, then `greet --help`:

```text
HELLO, ADA!
HELLO, ADA!
Greet someone a number of times

Usage: greet [OPTIONS] <NAME>

Arguments:
  <NAME>  Name of the person to greet

Options:
  -c, --count <COUNT>  How many times to greet [default: 1]
      --loud           Shout the greeting
  -h, --help           Print help
  -V, --version        Print version
```

Bad input such as `--count lots` prints `error: invalid value 'lots' for '--count <COUNT>': invalid digit found in string` and exits with code `2` — validation for free.

---

## Notes / Pitfalls

- **Forgetting `trim()`** is the number-one reason `parse` fails on input that looks right.
- **`read_line` appends.** Reusing a buffer in a loop without `buf.clear()` accumulates every previous line.
- **`args[1]` panics** when no argument was given. Use `env::args().nth(1)` (an `Option`) or check `len()`.
- **Don't hand-roll flag parsing** beyond one or two positional arguments — `clap` gives you `--help`, errors and exit codes.
- **Locking for speed.** For large inputs, `io::stdin().lock()` once and read through it; each unlocked call re-acquires the lock.

---

## See also

- [Parsing and converting](../strings/03-parsing-and-converting) — `parse::<T>()` in depth
- [`Option` and `Result`](../structs-and-enums/03-option-and-result-types) — `ok()`, `and_then`, `unwrap_or`
- [Hello world and `main`](./01-hello-world-and-main) — exit codes
- [Cargo dependencies, features and workspaces](../modules-and-cargo/02-cargo-dependencies-features-and-workspaces) — `cargo add` and features

Next: [Operators](./05-operators)
