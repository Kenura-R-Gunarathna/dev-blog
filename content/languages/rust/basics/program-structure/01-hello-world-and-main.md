---
title: "Hello World & main"
date: 2026-12-02
description: "Creating a Rust program with cargo, the shape of fn main, returning Result or ExitCode from main, and controlling the process exit code."
tags: [rust, basics, program-structure]
lang: rust
topic: fundamentals
---

# Hello World & `main`

Every Rust executable starts at a function called `main` in `src/main.rs`. It takes no parameters (command-line arguments come from `std::env::args`), and it either returns nothing, a `Result`, or an `ExitCode`. Cargo creates, builds and runs the project for you.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fn main() { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>fn main() -&gt; Result&lt;(), <i>E</i>&gt; { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
    <span class="std-badge">since 1.26</span>
  </div>
  <div class="syntax-row">
    <code>fn main() -&gt; std::process::ExitCode { <i>body</i> }</code>
    <span class="syntax-num">(3)</span>
    <span class="std-badge">since 1.61</span>
  </div>
  <div class="syntax-row">
    <code>std::process::exit(<i>code</i>: i32) -&gt; !</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** — the classic form. Returning normally exits with code `0`; a panic exits with code `101`.
- **(2)** — `E` must implement `Debug`. Returning `Err(e)` prints `Error: {e:?}` to stderr and exits with code `1`. This lets you use `?` directly in `main`.
- **(3)** — return `ExitCode::SUCCESS`, `ExitCode::FAILURE` or `ExitCode::from(n)` (a `u8`) for a precise exit status.
- **(4)** — ends the process **immediately** with the given code. It never returns (its type is `!`), and destructors of live values do **not** run.

---

## Explanation

`cargo new` creates a package with a manifest and a hello-world `main`:

```text
$ cargo new hello
    Creating binary (application) `hello` package
note: see more `Cargo.toml` keys and their definitions at https://doc.rust-lang.org/cargo/reference/manifest.html
```

```toml
# hello/Cargo.toml
[package]
name = "hello"
version = "0.1.0"
edition = "2024"

[dependencies]
```

`cargo run` compiles (into `target/debug/`) and then executes the binary. Add `--release` for an optimized build in `target/release/`, and `-q` to hide Cargo's own status lines:

```text
$ cargo run
   Compiling hello v0.1.0 (/home/me/hello)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 3.56s
     Running `target/debug/hello`
Hello, world!
```

The return type of `main` must implement the `std::process::Termination` trait. `()`, `Result<(), E: Debug>`, `ExitCode` and `!` all do, which is why those are the signatures you will see in practice.

---

## Examples

### 1. Hello, world

`println!` is a macro (note the `!`) that prints a line to stdout.

```rust
fn main() {
    println!("Hello, world!");
}
```

Output:

```text
Hello, world!
```

### 2. `main` returning `Result` so `?` works

With a `Result` return type, any error propagated with `?` ends the program with an `Error:` line on stderr and exit code `1`.

```rust
use std::num::ParseIntError;

fn main() -> Result<(), ParseIntError> {
    let n: i32 = "42".parse()?;
    println!("parsed {n}");

    let bad: i32 = "4x2".parse()?; // fails here
    println!("never printed {bad}");
    Ok(())
}
```

Output (exit code `1`):

```text
parsed 42
Error: ParseIntError { kind: InvalidDigit }
```

The message uses the `Debug` format. For friendlier output, use `Box<dyn std::error::Error>` with your own error types, or a crate such as `anyhow` (see [custom errors](../error-handling/02-custom-errors-thiserror-anyhow)).

### 3. A specific exit code with `ExitCode`

Returning `ExitCode` is the clean way to report "usage error" or similar to a shell script, because all destructors still run normally.

```rust
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: greet <name>");
        return ExitCode::from(2);
    }
    println!("Hello, {}!", args[1]);
    ExitCode::SUCCESS
}
```

Output (run with no arguments, exit code `2`):

```text
usage: greet <name>
```

### 4. `std::process::exit` skips destructors

`exit` stops the process on the spot. Anything that relies on `Drop` — flushing a `BufWriter`, removing a temp file, printing a summary — is skipped.

```rust
struct Guard;

impl Drop for Guard {
    fn drop(&mut self) {
        println!("Guard dropped");
    }
}

fn main() {
    let _g = Guard;
    println!("exiting with code 3");
    std::process::exit(3);
}
```

Output (exit code `3`; note there is no `Guard dropped` line):

```text
exiting with code 3
```

Check an exit code from the shell with `echo $?` (bash/zsh) or `echo $status` (fish).

---

## Notes / Pitfalls

- **Prefer returning over `exit`.** Return `ExitCode` or `Err` from `main` so cleanup runs; reserve `process::exit` for deep inside code where unwinding back to `main` is impractical.
- **Panics exit with `101`.** An unhandled `panic!`, `unwrap()` on `None`, or out-of-bounds index prints a message to stderr and exits with code `101`.
- **`main` has no `argc/argv`.** Use `std::env::args()` (see [reading input and arguments](./04-reading-input-and-command-line-args)).
- **One `main` per binary.** Extra binaries go in `src/bin/*.rs`, each with its own `main`, and run with `cargo run --bin name`.
- **Edition matters.** New projects default to `edition = "2024"`; older examples online may target 2018 or 2021 and differ in small ways.

---

## See also

- [Printing and formatting](./02-printing-and-formatting) — `println!`, `eprintln!` and format specifiers
- [Panic, `Result` and `?`](../error-handling/01-panic-result-and-the-question-mark) — what `?` really does
- [Modules, crates and visibility](../modules-and-cargo/01-modules-crates-and-visibility) — growing beyond one file
- [Cargo dependencies, features and workspaces](../modules-and-cargo/02-cargo-dependencies-features-and-workspaces)

Next: [Printing and formatting](./02-printing-and-formatting)
