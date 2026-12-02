---
title: "Type-Driven Design"
date: 2026-12-02
description: "Using the type system to make invalid states unrepresentable: validated newtypes, the typestate pattern, builders checked at compile time, sealed traits, and From/TryFrom at the boundaries."
tags: [rust, advanced, design]
lang: rust
topic: advanced
---

# Type-Driven Design

The cheapest bug is the one that cannot compile. Rust's enums, zero-sized types and ownership let you encode rules ("a price is positive", "you must connect before sending", "a request needs a URL") in **types**, so the checks happen once at the edge of the program and never again inside it. The motto: **parse, don't validate** — turn untrusted input into a type that *proves* it is valid, then pass that type around.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>pub struct Price(f64);</code> + <code>impl TryFrom&lt;f64&gt; for Price</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>struct Conn&lt;S&gt; { …, _state: PhantomData&lt;S&gt; }</code> + <code>impl Conn&lt;Open&gt; { fn send(…) }</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>mod private { pub trait Sealed {} }</code> + <code>pub trait Api: private::Sealed {}</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>#[non_exhaustive] pub enum Error { … }</code><span class="syntax-num">(4)</span></div>
</div>

1. **Validated newtype** — private field, so the only way in is through a checked constructor.
2. **Typestate** — a generic marker parameter records which state the value is in; methods exist only for the states where they are legal.
3. **Sealed trait** — public to use, impossible to implement outside your crate.
4. **Non-exhaustive** — downstream `match` must have a wildcard arm, so you can add variants without a breaking change.

---

## Explanation

| Technique | Prevents | Runtime cost |
|---|---|---|
| Newtype with private field | Mixing up `user_id` and `order_id`, unvalidated values | None (same layout as the inner type) |
| Enum instead of flags + `Option`s | Contradictory combinations (`connected && error.is_some()`) | Same as or smaller than the struct |
| Typestate | Calling methods in the wrong order | None (marker is zero-sized) |
| Compile-time builder | Forgetting a required field | None |
| Sealed trait | Downstream impls you'd have to support forever | None |
| `TryFrom` at the boundary | Validation scattered across the codebase | One check, at parse time |

The trade-off is API surface: each type is something users must learn. Use these where a mistake is expensive (money, protocols, resources), not for every `String`.

---

## Examples

### 1. Validated newtypes with `TryFrom`

```rust
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, PartialOrd)]
pub struct Price(f64); // private field: can't build Price(-1.0) outside this module

#[derive(Debug, PartialEq)]
pub enum PriceError { NotFinite, NotPositive }

impl TryFrom<f64> for Price {
    type Error = PriceError;
    fn try_from(v: f64) -> Result<Self, PriceError> {
        if !v.is_finite() { return Err(PriceError::NotFinite); }
        if v <= 0.0 { return Err(PriceError::NotPositive); }
        Ok(Price(v))
    }
}

impl Price {
    pub fn get(self) -> f64 { self.0 }
}

impl fmt::Display for Price {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { write!(f, "{:.2}", self.0) }
}

// Downstream code takes Price, not f64: no re-checking needed
fn spread(bid: Price, ask: Price) -> f64 { ask.get() - bid.get() }

fn main() {
    println!("{:?}", Price::try_from(-3.0));
    println!("{:?}", Price::try_from(f64::NAN));
    let (bid, ask) = (Price::try_from(100.0).unwrap(), Price::try_from(100.5).unwrap());
    println!("{bid} / {ask}, spread {}", spread(bid, ask));
}
```

```text
Err(NotPositive)
Err(NotFinite)
100.00 / 100.50, spread 0.5
```

The same idea distinguishes identifiers: `struct UserId(u64); struct OrderId(u64);` makes `cancel(user_id)` where an `OrderId` is expected a type error instead of a production incident.

### 2. Making invalid states unrepresentable

```rust
// Before: 2^3 combinations of fields, most of them nonsense
struct ConnectionBad {
    connected: bool,
    session_id: Option<String>,
    last_error: Option<String>,
}

// After: exactly the states that exist, each with exactly its data
enum Connection {
    Disconnected,
    Connecting { attempt: u32 },
    Connected { session_id: String },
    Failed { error: String, retry_in_ms: u64 },
}

fn status(c: &Connection) -> String {
    match c {
        Connection::Disconnected => "offline".into(),
        Connection::Connecting { attempt } => format!("connecting (try {attempt})"),
        Connection::Connected { session_id } => format!("online as {session_id}"),
        Connection::Failed { error, retry_in_ms } => format!("{error}; retry in {retry_in_ms} ms"),
    }
}

fn main() {
    for c in [
        Connection::Connecting { attempt: 2 },
        Connection::Connected { session_id: "s-91".into() },
        Connection::Failed { error: "timeout".into(), retry_in_ms: 500 },
    ] {
        println!("{}", status(&c));
    }
}
```

```text
connecting (try 2)
online as s-91
timeout; retry in 500 ms
```

Adding a variant later makes every non-wildcard `match` fail to compile until it handles the new state. This is the same reasoning behind the data-carrying `MarketEvent` enum in [Rust Patterns from a Real Codebase](/languages/rust/basics/01-patterns-from-a-real-codebase).

### 3. Typestate: order enforced by the compiler

```rust
use std::marker::PhantomData;

pub struct Closed;
pub struct Open;

pub struct Socket<S> { addr: String, sent: usize, _s: PhantomData<S> }

impl Socket<Closed> {
    pub fn new(addr: &str) -> Self {
        Socket { addr: addr.into(), sent: 0, _s: PhantomData }
    }
    pub fn open(self) -> Socket<Open> {          // consumes the closed socket
        println!("open {}", self.addr);
        Socket { addr: self.addr, sent: 0, _s: PhantomData }
    }
}

impl Socket<Open> {
    pub fn send(&mut self, msg: &str) {
        self.sent += msg.len();
        println!("send {msg:?}");
    }
    pub fn close(self) -> Socket<Closed> {
        println!("close after {} bytes", self.sent);
        Socket { addr: self.addr, sent: 0, _s: PhantomData }
    }
}

fn main() {
    let mut s = Socket::new("wss://feed").open();
    s.send("subscribe");
    let _closed = s.close();
    // _closed.send("late");   // see error below
    // s.send("again");        // error[E0382]: borrow of moved value: `s`
}
```

```text
open wss://feed
send "subscribe"
close after 9 bytes
```

Uncommenting the first line:

```text
error[E0599]: no method named `send` found for struct `Socket<Closed>` in the current scope
  --> src/main.rs:33:13
   |
 6 | pub struct Socket<S> { addr: String, sent: usize, _s: PhantomData<S> }
   | -------------------- method `send` not found for this struct
...
33 |     _closed.send("late");   // see error below
   |             ^^^^ method not found in `Socket<Closed>`
   |
   = note: the method was found for `Socket<Open>`
```

Because transitions take `self` by value, the old state is moved and cannot be reused. `Closed` and `Open` are zero-sized, so `Socket<S>` is the same size as `(String, usize)`.

### 4. A builder that won't build without required fields

```rust
pub struct NoUrl;
pub struct Url(String);

pub struct RequestBuilder<U> { url: U, timeout_ms: u64, retries: u8 }

pub struct Request { url: String, timeout_ms: u64, retries: u8 }

impl RequestBuilder<NoUrl> {
    pub fn new() -> Self { RequestBuilder { url: NoUrl, timeout_ms: 5_000, retries: 0 } }
}

impl<U> RequestBuilder<U> {
    pub fn url(self, url: &str) -> RequestBuilder<Url> {
        RequestBuilder { url: Url(url.into()), timeout_ms: self.timeout_ms, retries: self.retries }
    }
    pub fn timeout_ms(mut self, ms: u64) -> Self { self.timeout_ms = ms; self }
    pub fn retries(mut self, n: u8) -> Self { self.retries = n; self }
}

impl RequestBuilder<Url> {
    pub fn build(self) -> Request {                    // only exists once a URL is set
        Request { url: self.url.0, timeout_ms: self.timeout_ms, retries: self.retries }
    }
}

fn main() {
    let r = RequestBuilder::new().timeout_ms(1_500).url("https://api.example.com").retries(3).build();
    println!("{} {}ms x{}", r.url, r.timeout_ms, r.retries);
    // RequestBuilder::new().retries(3).build();
    // error[E0599]: no method named `build` found for struct `RequestBuilder<NoUrl>`
}
```

```text
https://api.example.com 1500ms x3
```

Optional settings keep `Self`; required ones change the type parameter. For many required fields, the `bon` or `typed-builder` crates generate this with a derive.

### 5. Sealed traits

```rust
pub mod feed {
    mod private { pub trait Sealed {} }

    /// Implemented only for the exchanges this crate supports.
    pub trait Exchange: private::Sealed {
        const WS_URL: &'static str;
    }

    pub struct Binance;
    impl private::Sealed for Binance {}
    impl Exchange for Binance { const WS_URL: &'static str = "wss://stream.binance.com"; }

    pub fn url<E: Exchange>() -> &'static str { E::WS_URL }
}

fn main() {
    println!("{}", feed::url::<feed::Binance>());
}

// In another crate:
// struct MyEx;
// impl feed::Exchange for MyEx { ... }
// error[E0277]: the trait bound `MyEx: feed::private::Sealed` is not satisfied
```

```text
wss://stream.binance.com
```

Users can name and use `Exchange` in bounds, but because `private::Sealed` is unreachable, adding methods to `Exchange` later is not a breaking change.

### 6. `From`/`TryFrom` at the boundaries

```rust
use serde::Deserialize;

#[derive(Deserialize)]
struct RawOrder { side: String, price: f64, qty: f64 } // wire format: anything goes

enum Side { Buy, Sell }
struct Order { side: Side, price: Price, qty: f64 }    // domain: always valid

impl TryFrom<RawOrder> for Order {
    type Error = String;
    fn try_from(r: RawOrder) -> Result<Self, String> {
        let side = match r.side.as_str() {
            "buy" => Side::Buy,
            "sell" => Side::Sell,
            other => return Err(format!("bad side {other:?}")),
        };
        let price = Price::try_from(r.price).map_err(|e| format!("{e:?}"))?;
        if r.qty <= 0.0 { return Err("qty must be positive".into()); }
        Ok(Order { side, price, qty: r.qty })
    }
}
```

With serde, `#[serde(try_from = "RawOrder")]` on `Order` runs this conversion during deserialisation, so an invalid `Order` never exists in memory. See [Serde JSON patterns](/languages/rust/serde/01-json-patterns-for-real-apis).

---

## Pitfalls

- **Public inner fields defeat the newtype.** `pub struct Price(pub f64)` lets anyone write `Price(-1.0)`. Keep fields private and expose getters.
- **`Deref` to the inner type** leaks every method, including ones that break your invariant (e.g. `DerefMut` on a `SortedVec` would allow unsorting). Implement only what you need.
- **Typestate explosion.** Four independent boolean states become 16 type combinations. Use typestate for linear protocols; use an enum for state that changes at runtime based on data.
- **Typestate across `await`/storage.** You cannot store a `Socket<Open>` and a `Socket<Closed>` in the same `Vec` or struct field; wrap them in an enum when the state is only known at runtime.
- **Over-modelling.** A newtype for every string adds friction; reserve it for values with invariants or easily-confused meanings.

---

## See also

- [Advanced Traits](./01-advanced-traits) — the orphan rule and newtypes
- [Memory Layout & repr](./08-memory-layout-and-repr) — why marker types cost nothing
- [Custom errors with thiserror and anyhow](/languages/rust/basics/error-handling/02-custom-errors-thiserror-anyhow) — error types for `TryFrom`
- [Enums & pattern matching](/languages/rust/basics/structs-and-enums/02-enums-and-pattern-matching)

---

Next: [Atomics & Memory Ordering](./11-atomics-and-memory-ordering)
