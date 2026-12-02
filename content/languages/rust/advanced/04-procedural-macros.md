---
title: "Procedural Macros"
date: 2026-12-02
description: "Derive, attribute and function-like procedural macros with syn, quote and proc-macro2: crate layout, a working derive, and compiler errors that point at the right span."
tags: [rust, advanced, macros]
lang: rust
topic: advanced
---

# Procedural Macros

A procedural macro is a Rust function that runs **inside the compiler**: it receives a `TokenStream`, and returns a new one. Where [`macro_rules!`](./03-macros-declarative) matches token patterns, a proc macro can parse the input into a full syntax tree, inspect field types and attributes, and emit anything. `#[derive(Serialize)]`, `#[tokio::main]` and `sqlx::query!` are all proc macros.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>#[proc_macro_derive(Name, attributes(helper))] pub fn f(input: TokenStream) -&gt; TokenStream</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>#[proc_macro_attribute] pub fn f(attr: TokenStream, item: TokenStream) -&gt; TokenStream</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>#[proc_macro] pub fn f(input: TokenStream) -&gt; TokenStream</code><span class="syntax-num">(3)</span></div>
</div>

1. **Derive** — used as `#[derive(Name)]`. Receives the struct/enum/union; output is **appended** (the original item is kept). `attributes(helper)` registers inert helper attributes like `#[helper(skip)]` on fields.
2. **Attribute** — used as `#[f(args)]` on an item. Receives the arguments and the item; output **replaces** the item.
3. **Function-like** — used as `f!(…)`. Receives whatever is inside the delimiters.

All three must live in a crate with `proc-macro = true`, which can export **only** proc macros.

---

## Explanation

```mermaid
flowchart LR
    A["source tokens"] --> B["proc_macro TokenStream"]
    B --> C["syn parse to AST (DeriveInput, ItemFn)"]
    C --> D["your logic"]
    D --> E["quote! builds proc_macro2 TokenStream"]
    E --> F["into() back to compiler"]
    F --> G["normal type checking"]
```

| Crate | Role |
|---|---|
| `proc_macro` | Compiler-provided; types only usable inside a proc-macro crate |
| `proc-macro2` | A wrapper usable anywhere (including unit tests); `syn` and `quote` speak it |
| `syn` | Parser: `DeriveInput`, `ItemFn`, `Expr`, `Type`, plus `syn::Error` |
| `quote` | `quote! { … }` templating: `#var` interpolates, `#(#items),*` repeats |

Proc macros are **unhygienic** for identifiers by default (`Span::call_site()`): an identifier you emit resolves as if the user wrote it. Always emit absolute paths like `::core::fmt::Debug` and avoid introducing locals that could collide (or create them with `Span::mixed_site()`, which gives `macro_rules!`-style hygiene for locals).

---

## Examples

### 1. Crate layout

```text
describe/                      # workspace root
├── Cargo.toml                 # [workspace] members = ["describe-derive", "app"]
├── describe-derive/
│   ├── Cargo.toml
│   └── src/lib.rs
└── app/
    ├── Cargo.toml             # describe-derive = { path = "../describe-derive" }
    └── src/main.rs
```

```toml
# describe-derive/Cargo.toml
[package]
name = "describe-derive"
version = "0.1.0"
edition = "2024"

[lib]
proc-macro = true

[dependencies]
syn = { version = "2", features = ["full"] }
quote = "1"
proc-macro2 = "1"
```

### 2. A working derive

`#[derive(Describe)]` generates an associated function listing the field names, and honours a `#[describe(skip)]` helper attribute.

```rust
// describe-derive/src/lib.rs
use proc_macro::TokenStream;
use quote::quote;
use syn::{parse_macro_input, Data, DeriveInput, Fields};

#[proc_macro_derive(Describe, attributes(describe))]
pub fn derive_describe(input: TokenStream) -> TokenStream {
    let input = parse_macro_input!(input as DeriveInput);
    match expand(&input) {
        Ok(ts) => ts.into(),
        Err(e) => e.to_compile_error().into(),
    }
}

fn expand(input: &DeriveInput) -> syn::Result<proc_macro2::TokenStream> {
    let Data::Struct(data) = &input.data else {
        return Err(syn::Error::new_spanned(&input.ident, "Describe only supports structs"));
    };
    let Fields::Named(named) = &data.fields else {
        return Err(syn::Error::new_spanned(&data.fields, "Describe needs named fields"));
    };

    let mut names = Vec::new();
    for field in &named.named {
        let mut skip = false;
        for attr in &field.attrs {
            if attr.path().is_ident("describe") {
                attr.parse_nested_meta(|meta| {
                    if meta.path.is_ident("skip") {
                        skip = true;
                        Ok(())
                    } else {
                        Err(meta.error("unknown describe option, expected `skip`"))
                    }
                })?;
            }
        }
        if !skip {
            names.push(field.ident.as_ref().unwrap().to_string());
        }
    }

    let name = &input.ident;
    let name_str = name.to_string();
    let (impl_generics, ty_generics, where_clause) = input.generics.split_for_impl();

    Ok(quote! {
        impl #impl_generics #name #ty_generics #where_clause {
            pub fn describe() -> ::std::string::String {
                let fields: &[&str] = &[#(#names),*];
                ::std::format!("{} with fields: {}", #name_str, fields.join(", "))
            }
        }
    })
}
```

```rust
// app/src/main.rs
use describe_derive::Describe;

#[derive(Describe)]
struct Candle {
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    #[describe(skip)]
    cached_range: f64,
}

#[derive(Describe)]
struct Wrapper<T> { inner: T }

fn main() {
    println!("{}", Candle::describe());
    println!("{}", Wrapper::<u8>::describe());
}
```

```text
Candle with fields: open, high, low, close
Wrapper with fields: inner
```

`split_for_impl` is what makes generic structs work: it produces `<T>`, `<T>` and the `where` clause in the right places.

### 3. Errors that point at the user's code

Because the error is built with `new_spanned`, `rustc` underlines the offending token, not the macro:

```rust
use describe_derive::Describe;
#[derive(Describe)]
enum Side { Bid, Ask }

#[derive(Describe)]
struct Tick {
    #[describe(hide)]
    price: f64,
}
```

```text
error: Describe only supports structs
 --> app/src/main.rs:3:6
  |
3 | enum Side { Bid, Ask }
  |      ^^^^

error: unknown describe option, expected `skip`
 --> app/src/main.rs:7:16
  |
7 |     #[describe(hide)]
  |                ^^^^
```

Never `panic!` in a proc macro: the user gets "proc-macro derive panicked" pointing at the whole `#[derive(...)]` rather than the offending token. Collect errors and return `to_compile_error()`; `syn::Error::combine` lets you report several at once.

### 4. An attribute macro: `#[timed]`

```rust
// in the proc-macro crate
use syn::ItemFn;

#[proc_macro_attribute]
pub fn timed(_attr: TokenStream, item: TokenStream) -> TokenStream {
    let ItemFn { attrs, vis, sig, block } = parse_macro_input!(item as ItemFn);
    let name = sig.ident.to_string();
    quote! {
        #(#attrs)* #vis #sig {
            let __start = ::std::time::Instant::now();
            let __result = (|| #block)();
            ::std::eprintln!("{} took {:?}", #name, __start.elapsed());
            __result
        }
    }
    .into()
}
```

```rust
// usage
#[timed]
fn load_history() -> usize {
    std::thread::sleep(std::time::Duration::from_millis(25));
    500
}
```

```text
load_history took 25.1ms
```

(The exact duration is machine-dependent.) Wrapping the body in a closure means an early `return` or `?` still flows through the timing code, because the closure's return type is unified with the function's. It would not work for `async fn` (the `.await` would end up inside a non-async closure), which real crates handle by inspecting `sig.asyncness`.

### 5. A function-like macro

```rust
#[proc_macro]
pub fn upper_ident(input: TokenStream) -> TokenStream {
    let ident = parse_macro_input!(input as syn::Ident);
    let upper = syn::Ident::new(&ident.to_string().to_uppercase(), ident.span());
    quote!(const #upper: &str = stringify!(#ident);).into()
}
// upper_ident!(bid_color);  =>  const BID_COLOR: &str = "bid_color";
```

Function-like proc macros are for when the input is not valid Rust (SQL, HTML, shader source) or needs real parsing; for simple repetition prefer `macro_rules!`.

### 6. Testing

- **Unit-test the logic** by making `expand` take and return `proc_macro2::TokenStream`, then call it from `#[test]` with `quote!`-built input and compare `to_string()` output.
- **Test compile errors** with the `trybuild` crate: it compiles `tests/ui/*.rs` and diffs the error output against `.stderr` snapshots.

---

## Pitfalls

- **Compile time.** `syn` with `features = ["full"]` is heavy; enable only `derive` if you only parse `DeriveInput`.
- **Relative paths in output.** Emitting `String` or `Result` breaks if the user shadowed them; use `::std::string::String` or `::core::result::Result`.
- **Re-exports.** If your main crate re-exports the derive, the generated code should refer to runtime items via a path that downstream crates can actually name (common trick: `::your_crate::…` with a documented requirement, or the `proc-macro-crate` crate to find the renamed name).
- **Attribute macros only see tokens.** If `syn` cannot parse the item (a syntax error, or syntax newer than your `syn` version), `parse_macro_input!` returns only an error, the item vanishes, and the user gets your error on top of rustc's plus follow-on "cannot find function" errors; consider returning the original item plus the error.
- **Proc macros must be deterministic** and should not do I/O; incremental compilation assumes the same input yields the same output.

---

## See also

- [Declarative Macros](./03-macros-declarative) — try these first
- [Cargo, Dependencies, Features & Workspaces](/languages/rust/basics/modules-and-cargo/02-cargo-dependencies-features-and-workspaces) — workspace layout used above
- [Serde core concepts](/languages/rust/serde/00-core-concepts) — the most widely used derive macros

---

Next: [Unsafe Rust](./05-unsafe-rust)
