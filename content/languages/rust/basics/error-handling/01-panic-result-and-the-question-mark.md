---
title: "Panic, Result & the ? Operator"
date: 2026-12-02
description: "Rust's two kinds of failure — unrecoverable panics and recoverable Result errors — how the ? operator propagates errors, From-based conversion, Box<dyn Error>, error handling in main, and when to panic versus return an error."
tags: [rust, basics, error-handling, result, panic]
lang: rust
topic: fundamentals
---

# Panic, Result & the `?` Operator

Rust splits failures into two kinds:

| Kind | Mechanism | Use for |
|---|---|---|
| **Unrecoverable** | `panic!` — unwinds the thread (or aborts) | bugs: broken invariants, out-of-bounds index, "can't happen" states |
| **Recoverable** | return `Result<T, E>` | anything the caller might want to handle: I/O, parsing, network, user input |

There is no `try`/`catch`. Errors are values that travel up through return types.

---

## 1. Panics

```rust
fn main() {
    let v = vec![1, 2, 3];
    println!("{}", v[10]);
}
```

```text
thread 'main' panicked at src/main.rs:3:20:
index out of bounds: the len is 3 but the index is 10
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
```

Sources of panics: `panic!("...")`, `unwrap()`/`expect()` on `None`/`Err`, out-of-bounds indexing, integer overflow in debug builds, `unreachable!()`, `todo!()`, `assert!`.

A panic unwinds the **current thread**, running destructors. In the main thread it ends the program; in a spawned thread, `join()` returns `Err`. In WebAssembly it aborts the module, which is why browser builds install `console_error_panic_hook` to at least print a readable message.

---

## 2. Returning Errors

```rust
use std::fs;
use std::io;

fn read_config(path: &str) -> Result<String, io::Error> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(text),
        Err(e) => Err(e),
    }
}
```

That `match` is the pattern `?` automates.

---

## 3. The `?` Operator

`expr?` means: if `expr` is `Ok(v)`, evaluate to `v`; if it is `Err(e)`, **return** `Err(e.into())` from the current function.

```rust
fn read_config(path: &str) -> Result<String, io::Error> {
    let text = fs::read_to_string(path)?;
    Ok(text.trim().to_string())
}
```

Chains read top to bottom like the happy path:

```rust
async fn fetch_depth(client: &reqwest::Client, url: &str) -> Result<serde_json::Value, reqwest::Error> {
    let value = client.get(url).send().await?.error_for_status()?.json().await?;
    Ok(value)
}
```

`?` only works in functions whose return type can absorb it:

```text
error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option`
 --> src/main.rs:4:41
  |
3 | fn main() {
  | --------- this function should return `Result` or `Option` to accept `?`
4 |     let text = std::fs::read_to_string("x")?;
  |                                            ^ cannot use the `?` operator in a function that returns `()`
```

---

## 4. `main` Can Return a Result

```rust
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let text = std::fs::read_to_string("public/config.json")?;
    let cfg: serde_json::Value = serde_json::from_str(&text)?;   // a different error type: still fine
    println!("{}", cfg["symbol"]);
    Ok(())
}
```

If `main` returns `Err`, the program prints the error's `Debug` form and exits with code 1.

---

## 5. Mixing Error Types: `From` and `Box<dyn Error>`

`?` calls `From::from` on the error. So a function can return a type that **several** errors convert into.

The quick, general option is a trait object:

```rust
type AnyError = Box<dyn std::error::Error + Send + Sync>;

async fn fetch_history(client: &reqwest::Client, url: &str) -> Result<Vec<f64>, AnyError> {
    let rows: serde_json::Value = client.get(url).send().await?.json().await?;   // reqwest::Error
    let arr = rows.as_array().ok_or("unexpected response")?;                      // &str -> Box<dyn Error>
    Ok(arr.iter().filter_map(|r| r["close"].as_f64()).collect())
}
```

`Send + Sync` makes it usable across threads and in async tasks. For libraries, prefer a concrete error enum — see [Custom Errors with thiserror & anyhow](./02-custom-errors-thiserror-anyhow).

### Converting by hand: `map_err`

```rust
let n: u32 = text.trim().parse().map_err(|e| format!("bad count {text:?}: {e}"))?;
```

---

## 6. `?` on Option

In a function returning `Option`, `?` short-circuits on `None`:

```rust
fn second_close(candles: &[f64]) -> Option<f64> {
    let first_two = candles.get(..2)?;
    Some(first_two[1])
}
```

You can't mix them silently; convert with `.ok_or(..)?` (Option → Result) or `.ok()?` (Result → Option).

---

## 7. `?` in Closures and Async Blocks

`?` returns from the **innermost** function, closure or async block. That's handy for grouping fallible steps:

```rust
let poll = async {
    let oi: serde_json::Value = http.get(oi_url).send().await?.json().await?;
    let mark: serde_json::Value = http.get(mark_url).send().await?.json().await?;
    Ok::<_, reqwest::Error>((oi, mark))    // tell the compiler the block's error type
};
match poll.await {
    Ok((oi, mark)) => { /* use them */ }
    Err(e) => eprintln!("poll failed: {e}"),
}
```

---

## 8. When to Panic, When to Return an Error

| Situation | Choice |
|---|---|
| Bad input from a network, file, user or JS caller | `Result` (or `Option`) |
| A bug: a function's documented precondition is violated | `panic!` / `assert!` |
| Test code, examples, quick prototypes | `unwrap()` / `expect()` |
| Startup resources the program can't run without | `expect("clear message")` |
| Long-running services and UI loops | never panic on data; log and continue |

---

## Common Mistakes / Gotchas

- **Swallowing errors with `.ok()` or `let _ =`** where someone needs to know. At least `eprintln!` or update a status message.
- **`unwrap()` in a render loop or network task.** One malformed message kills the thread. Use `if let Ok(..)`, `let ... else { continue }`.
- **Stringly-typed errors everywhere.** `String` errors are fine at the top, but callers can't branch on them.
- **Forgetting that integer overflow panics only in debug.** Use `checked_*`, `saturating_*` or `wrapping_*` when overflow is possible.

---

## Where This Shows Up in FlowLens

- Every message on the live WebSocket is parsed with `if let Ok(..)` so one bad message never stops the stream — [Resilient WebSocket Pipeline](/languages/rust/tokio/01-resilient-websocket-pipeline).
- The open-interest poller groups two requests in an `async` block with `?` and `Ok::<_, reqwest::Error>` — same page.
- Bad JSON from JavaScript returns `false` rather than panicking inside wasm — [wasm-bindgen API design](/languages/rust/wasm-bindgen/01-designing-a-js-api).

---

## Next

- [Custom Errors with thiserror & anyhow](./02-custom-errors-thiserror-anyhow)
