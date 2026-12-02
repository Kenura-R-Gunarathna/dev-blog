---
title: "wasm-bindgen: Core Concepts"
date: 2026-12-02
description: "How Rust talks to JavaScript through wasm-bindgen, for beginners: which types cross the boundary and whether they are copied or handles, importing JS functions, js-sys and web-sys, closures and their lifetimes, async with wasm-bindgen-futures, errors as JsValue, memory and free(), panics, wasm-pack targets, and binary size tips."
tags: [rust, wasm, wasm-bindgen, javascript, basics]
lang: rust
topic: wasm
---

# wasm-bindgen: Core Concepts

WebAssembly itself only understands numbers (integers and floats) and a block of linear memory. Strings, arrays, objects and callbacks don't exist at that level. **wasm-bindgen** generates the glue on both sides so you can write `fn greet(name: &str) -> String` and call it from JS.

```mermaid
flowchart LR
    JS["JavaScript"] <--> G["Generated JS glue<br/>pkg/my_crate.js"]
    G <--> W["wasm module<br/>numbers + linear memory"]
    W <--> R["Your Rust code<br/>wasm_bindgen items"]
```

---

## 1. What Crosses the Boundary

| Rust type | JS type | How |
|---|---|---|
| `i32`, `u32`, `f32`, `f64`, `bool` | `number`, `boolean` | Passed directly |
| `i64`, `u64` | `bigint` | Converted |
| `&str` / `String` | `string` | **Copied** (UTF-8 ↔ UTF-16) |
| `&[u8]`, `&[f64]`, ... | `Uint8Array`, `Float64Array`, ... | **Copied** into wasm memory for the call |
| `Vec<u8>`, `Vec<f64>`, ... | typed array | Copied out |
| `Option<T>` | `T \| undefined` | For supported `T` |
| `JsValue` | any JS value | A **handle** to a JS object kept in a table |
| `#[wasm_bindgen] struct Foo` | class `Foo` | A **handle**: JS holds a pointer, data stays in wasm memory |
| `web_sys::HtmlCanvasElement` etc. | DOM object | Handle |

Two mental models:

- **Copy types** (strings, slices): cheap for small data, but each call copies. For bulk data, pass one big typed array rather than many small calls.
- **Handle types** (exported structs, `JsValue`): nothing is copied; you hold a reference to something living on the other side.

---

## 2. Exporting Rust to JS

```rust
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn sum(values: &[f64]) -> f64 { values.iter().sum() }

#[wasm_bindgen]
pub struct Book { prices: Vec<f64> }

#[wasm_bindgen]
impl Book {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Book { Book { prices: Vec::new() } }

    #[wasm_bindgen(js_name = addPrice)]
    pub fn add_price(&mut self, p: f64) { self.prices.push(p); }

    #[wasm_bindgen(getter)]
    pub fn len(&self) -> usize { self.prices.len() }     // JS: book.len (property)
}
```

Only `pub` items with `#[wasm_bindgen]` are exported. Struct fields are private to JS unless they're `pub` and `Copy` (then they become properties), or you add getters/setters.

---

## 3. Importing JS into Rust

Declare JS functions in an `extern "C"` block:

```rust
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console)]
    fn log(s: &str);                               // console.log

    #[wasm_bindgen(js_namespace = Date, js_name = now)]
    fn date_now() -> f64;                          // Date.now()
}

#[wasm_bindgen]
pub fn hello() { log(&format!("now = {}", date_now())); }
```

You rarely write these for standard APIs, because two crates already do:

| Crate | Covers |
|---|---|
| `js-sys` | ECMAScript built-ins: `Array`, `Object`, `Promise`, `Date`, `Function`, `Uint8Array`, ... |
| `web-sys` | Browser APIs: DOM, `Window`, `WebSocket`, `fetch`, Canvas, WebGL — **each type behind a Cargo feature** |

```toml
[dependencies]
web-sys = { version = "0.3", features = ["Window", "Document", "HtmlCanvasElement", "console"] }
```

"no method named X found" on a `web_sys` type usually means a missing feature flag.

---

## 4. Closures and Callbacks

Passing a Rust closure to JS (event listeners, `setTimeout`) needs `Closure`, and you must decide who keeps it alive:

```rust
use wasm_bindgen::{closure::Closure, JsCast};

let cb = Closure::<dyn FnMut()>::new(move || {
    web_sys::console::log_1(&"tick".into());
});
web_sys::window().unwrap()
    .set_interval_with_callback_and_timeout_and_arguments_0(cb.as_ref().unchecked_ref(), 1000)
    .unwrap();

cb.forget();   // leak it: fine for a callback that lives for the whole page
```

- If the `Closure` is dropped while JS still calls it, JS gets an error ("closure invoked after being dropped").
- `forget()` is easy but leaks; for listeners you remove later, store the `Closure` in a struct and drop it after removing the listener.

---

## 5. Async: Promises and Futures

`wasm-bindgen-futures` bridges Rust futures and JS promises:

```rust
#[wasm_bindgen]
pub async fn load(url: String) -> Result<JsValue, JsValue> {   // exported as a function returning a Promise
    let window = web_sys::window().unwrap();
    let resp: web_sys::Response = wasm_bindgen_futures::JsFuture::from(window.fetch_with_str(&url))
        .await?                                                  // Promise -> Future
        .dyn_into()?;                                            // JsValue -> typed handle
    wasm_bindgen_futures::JsFuture::from(resp.text()?).await
}
```

- An `async fn` with `#[wasm_bindgen]` becomes a JS function returning a `Promise`.
- `JsFuture::from(promise)` awaits a JS promise in Rust.
- `wasm_bindgen_futures::spawn_local(fut)` runs a future without returning it (fire and forget). There are no threads: everything runs on the browser's event loop.

---

## 6. Errors

Return `Result<T, JsValue>`: `Ok` resolves/returns normally, `Err` **throws** in JS (or rejects the promise).

```rust
#[wasm_bindgen]
pub fn parse(json: &str) -> Result<f64, JsValue> {
    json.trim().parse::<f64>().map_err(|e| JsValue::from_str(&e.to_string()))
}
```

```ts
try { parse("abc"); } catch (e) { console.error(e); }
```

Returning a plain `bool`/status instead of throwing is also a valid design for hot paths.

---

## 7. Memory and `free()`

An exported struct lives in wasm memory; the JS object only holds a pointer. JS's garbage collector doesn't know how big it is.

```ts
const book = new Book();
book.addPrice(1.5);
book.free();          // release the Rust value now
```

Recent wasm-bindgen versions can also register a `FinalizationRegistry` so values are freed when the JS wrapper is collected, but timing is unpredictable — call `free()` (or your own `destroy()`) for anything holding real resources.

---

## 8. Panics

A Rust panic in wasm becomes a cryptic `unreachable` trap. Install the hook once at startup:

```rust
#[wasm_bindgen(start)]
pub fn main_js() {
    console_error_panic_hook::set_once();   // panics print a readable message + location to the console
}
```

After a panic, the module's state may be inconsistent; treat it as fatal for that instance.

---

## 9. wasm-pack Targets

| `--target` | Output | Use with |
|---|---|---|
| `web` | ES module, you call `await init()` | Any modern browser, Vite, no bundler |
| `bundler` (default) | ES module importing the `.wasm` directly | webpack, Vite with a wasm plugin |
| `nodejs` | CommonJS, loads `.wasm` with `fs` | Node.js |
| `no-modules` | Global script | Old-style `<script>` tags |

```bash
wasm-pack build --release --target web --out-dir pkg
```

---

## 10. Smaller Binaries

```toml
[profile.release]
opt-level = "z"        # optimise for size ("s" is a gentler option)
lto = true
codegen-units = 1
panic = "abort"        # drops unwinding machinery
```

- wasm-pack runs `wasm-opt` (Binaryen) automatically in release builds when available.
- Big contributors: `format!`-heavy code, `serde_json`, regex, and large dependency trees. `twiggy` shows what takes space.
- Serve `.wasm` with compression (gzip/brotli) and the `application/wasm` MIME type for streaming compilation.

---

## Common Mistakes

- Missing `crate-type = ["cdylib"]` → no `.wasm` produced.
- Missing `web-sys` feature flags → "method not found".
- Passing many tiny strings per frame instead of one typed array.
- Dropping a `Closure` JS still uses.
- Never calling `free()` / `destroy()` on long-lived handles.
- Using `std::time::Instant` or threads on `wasm32-unknown-unknown` — they panic or don't exist.

---

## Where This Shows Up in FlowLens

- A controller handle created by an async factory, a 32-byte binary candle format, typed arrays and JSON — [Designing a JavaScript API](./01-designing-a-js-api).
- Starting eframe on a canvas and tearing it down — [eframe on the Web](../egui/04-eframe-on-the-web).
- The chart's full JS surface and the SolidJS host — [Web Embedding & the wasm Bridge](/projects/flowlens-chart/05-web-embedding-and-wasm-bridge).

## Next

- [Designing a JavaScript API for a Rust/wasm Module](./01-designing-a-js-api)
