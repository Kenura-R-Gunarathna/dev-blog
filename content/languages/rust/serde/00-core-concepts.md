---
title: "serde: Core Concepts"
date: 2026-12-02
description: "How serde works for beginners: the data model, Serialize/Deserialize vs Serializer/Deserializer, derive, field/container/variant attributes, the four enum representations with JSON examples, Option and missing fields, zero-copy borrowing with 'de and Cow, custom (de)serialize functions, flatten, skip_serializing_if, and other formats."
tags: [rust, serde, json, serialization, basics]
lang: rust
topic: serialization
---

# serde: Core Concepts

## 1. The Data Model: Two Halves That Never Meet

serde splits serialization into two independent sides joined by a small intermediate **data model** (bool, integers, floats, strings, bytes, option, unit, sequences, maps, structs, enum variants):

```mermaid
flowchart LR
    T["Your type<br/>impl Serialize / Deserialize"] <--> M["serde data model<br/>struct, seq, map, string, number"]
    M <--> F["A format crate<br/>impl Serializer / Deserializer"]
    F <--> B["Bytes / text<br/>JSON, TOML, bincode"]
```

| Trait | Implemented by | Meaning |
|---|---|---|
| `Serialize` | your types (usually derived) | "here is how I describe myself in the data model" |
| `Deserialize<'de>` | your types (usually derived) | "here is how to build me from the data model" |
| `Serializer` / `Deserializer` | format crates (`serde_json`, `toml`, `bincode`) | "here is how the data model maps to bytes" |

That's why one `#[derive(Serialize, Deserialize)]` works with every format crate, and why `serde` itself contains no format.

```toml
[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
```

---

## 2. Derive

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct Trade {
    price: f64,
    qty: f64,
    side: Side,
    tags: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
enum Side { Buy, Sell }

let t: Trade = serde_json::from_str(r#"{"price":1.5,"qty":2,"side":"Buy","tags":[]}"#)?;
let s = serde_json::to_string(&t)?;
```

Derive works for nested types as long as every field type also implements the traits (all std collections, `Option`, tuples, and most popular crates behind a `serde` feature, e.g. `chrono`, `uuid`).

---

## 3. Attributes Overview

| Level | Attribute | Effect |
|---|---|---|
| Container | `rename_all = "camelCase"` | Rename every field/variant by a rule |
| Container | `default` | Missing fields come from the type's `Default` |
| Container | `deny_unknown_fields` | Error on unexpected keys |
| Container | `tag = "type"`, `content = "data"`, `untagged` | Enum representation (section 4) |
| Field | `rename = "t"` | Different name in the data |
| Field | `alias = "ts"` | Extra accepted name when reading |
| Field | `default` / `default = "path::fn"` | Value when missing |
| Field | `skip`, `skip_serializing`, `skip_deserializing` | Leave out |
| Field | `skip_serializing_if = "Option::is_none"` | Omit conditionally |
| Field | `flatten` | Inline a nested struct's fields |
| Field | `with = "module"` | Custom (de)serialize functions |
| Variant | `rename`, `alias`, `other`, `skip` | Per enum variant |

---

## 4. The Four Enum Representations

Given:

```rust
enum Msg {
    Ping,
    Trade { price: f64, qty: f64 },
}
```

| Representation | Attribute | JSON for `Trade { price: 1.5, qty: 2.0 }` |
|---|---|---|
| Externally tagged (default) | none | `{"Trade":{"price":1.5,"qty":2.0}}` |
| Internally tagged | `#[serde(tag = "type")]` | `{"type":"Trade","price":1.5,"qty":2.0}` |
| Adjacently tagged | `#[serde(tag = "t", content = "c")]` | `{"t":"Trade","c":{"price":1.5,"qty":2.0}}` |
| Untagged | `#[serde(untagged)]` | `{"price":1.5,"qty":2.0}` |

`Ping` (a unit variant) becomes `"Ping"` externally, `{"type":"Ping"}` internally tagged, and `null` untagged.

Choosing:

- **Internally tagged** reads best for your own APIs (`{"type": ...}`), but can't hold tuple variants.
- **Untagged** is for accepting loose third-party input; serde tries variants in order and errors are vague.
- **Externally tagged** works with every format, including non-self-describing binary ones.

---

## 5. Option and Missing Fields

```rust
#[derive(Deserialize)]
struct Bar {
    close: f64,                           // required: missing -> error
    taker_buy: Option<f64>,               // missing or null -> None
    #[serde(default)] label: String,      // missing -> ""
    #[serde(default = "default_tf")] tf: String,
}
fn default_tf() -> String { "1m".into() }
```

With `serde_json`, an `Option` field is treated as optional automatically. When serializing, add `#[serde(skip_serializing_if = "Option::is_none")]` to omit `None` instead of writing `null`.

---

## 6. Borrowing Instead of Copying (`'de`)

`Deserialize<'de>` has a lifetime: the input data lives for `'de`, and your type can **borrow** from it instead of allocating.

```rust
#[derive(Deserialize)]
struct Tick<'a> {
    symbol: &'a str,          // points into the input buffer: zero-copy
    price: f64,
}

let input = String::from(r#"{"symbol":"BTCUSDT","price":97000.5}"#);
let t: Tick = serde_json::from_str(&input)?;   // t can't outlive `input`
```

Caveat: a `&str` field fails if the JSON string contains escapes (`\n`, `\"`) because the unescaped text doesn't exist in the input. Use `Cow<'a, str>` with `#[serde(borrow)]` to borrow when possible and allocate when needed:

```rust
#[derive(Deserialize)]
struct Tick<'a> {
    #[serde(borrow)]
    symbol: std::borrow::Cow<'a, str>,
}
```

If you deserialize from a reader (`from_reader`), borrowing is impossible — use owned types (`DeserializeOwned`).

---

## 7. Custom Logic: `deserialize_with` and `with`

When a value's wire form differs from your type (e.g. a price sent as a string):

```rust
mod str_f64 {
    use serde::{Deserialize, Deserializer, Serializer};
    pub fn serialize<S: Serializer>(v: &f64, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&v.to_string())
    }
    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<f64, D::Error> {
        let s = <&str>::deserialize(d)?;
        s.parse().map_err(serde::de::Error::custom)
    }
}

#[derive(Serialize, Deserialize)]
struct Level {
    #[serde(with = "str_f64")]                 // uses str_f64::serialize / str_f64::deserialize
    price: f64,
}
```

Use `deserialize_with = "path"` or `serialize_with = "path"` for one direction only. The `serde_with` crate ships many ready-made adapters (`DisplayFromStr`, timestamps, etc.).

---

## 8. Flatten

```rust
#[derive(Deserialize)]
struct Envelope {
    stream: String,
    #[serde(flatten)]
    rest: std::collections::HashMap<String, serde_json::Value>,   // every other key
}
```

`flatten` inlines a struct's fields into its parent or collects leftover keys into a map. Convenient, but slower and incompatible with `deny_unknown_fields`.

---

## 9. Typed vs Dynamic

- **Typed** (`from_str::<T>`): validated, fast, self-documenting. Default choice.
- **Dynamic** (`serde_json::Value`): for unknown or varying shapes; index with `v["key"]`, convert later with `serde_json::from_value::<T>(v)`.
- `serde_json::json!({ "a": 1 })` builds a `Value` literal.

---

## 10. Other Formats

| Crate | Format | Notes |
|---|---|---|
| `serde_json` | JSON | Self-describing, ubiquitous |
| `toml` | TOML | Config files (Cargo uses it) |
| `serde_yaml` alternatives | YAML | Check maintenance status before choosing |
| `bincode` | Compact binary | Fast Rust↔Rust; not self-describing |
| `postcard` | Tiny binary | `no_std`, embedded, wire protocols |
| `rmp-serde` | MessagePack | Binary JSON-like, cross-language |

Non-self-describing formats (bincode, postcard) can't support `untagged`, `flatten` or `Value`, because they don't record types in the bytes.

---

## Common Mistakes

- Forgetting `features = ["derive"]` → "cannot find derive macro `Serialize`".
- Expecting serde to coerce `"1.5"` into `f64` — it doesn't; use `with` or a string field.
- Using `&str` fields on JSON with escapes → runtime error; use `String` or `Cow`.
- Adding `deny_unknown_fields` to structs that read third-party APIs, which add fields over time.
- Overusing `untagged` and getting "data did not match any variant" with no detail.

---

## Where This Shows Up in FlowLens

- Renames, string prices, `default`, `untagged` + `alias`, config files and locale flattening — [JSON Patterns for Real APIs](./01-json-patterns-for-real-apis).
- The analytics snapshot contract shared by the C++ server and the wasm rules module — [Order-Flow & Market Analytics](/projects/flowlens-chart/04-order-flow-analytics).
- Why hot data skips JSON entirely — [Web Embedding & the wasm Bridge](/projects/flowlens-chart/05-web-embedding-and-wasm-bridge).

## Next

- [JSON Patterns for Real APIs](./01-json-patterns-for-real-apis)
