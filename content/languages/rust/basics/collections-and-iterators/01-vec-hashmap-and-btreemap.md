---
title: "Vec, HashMap & BTreeMap"
date: 2026-12-02
description: "Rust's core collections: Vec for ordered lists, VecDeque for queues, HashMap and HashSet for lookups, BTreeMap for sorted keys — creating, reading safely with get, updating with the entry API, and choosing the right one."
tags: [rust, basics, collections, vec, hashmap, btreemap]
lang: rust
topic: fundamentals
---

# `Vec`, `HashMap` & `BTreeMap`

All standard collections live in `std::collections` (except `Vec` and `String`, which are in the prelude). They **own** their elements and free them when dropped.

| Need | Use |
|---|---|
| Ordered list, push at the end, index by position | `Vec<T>` |
| Queue / ring buffer (push/pop at both ends) | `VecDeque<T>` |
| Key → value lookup, order doesn't matter | `HashMap<K, V>` |
| Key → value, **sorted by key**, range queries, min/max | `BTreeMap<K, V>` |
| Unique values | `HashSet<T>` / `BTreeSet<T>` |
| Priority queue | `BinaryHeap<T>` |

---

## 1. `Vec<T>`

```rust
let mut candles: Vec<Candle> = Vec::new();
let mut prices = vec![97_000.0, 97_100.0];        // vec! macro
let mut big = Vec::with_capacity(1500);           // pre-allocate when you know the size

prices.push(97_050.0);
let last = prices.pop();                          // Option<f64>
prices.insert(0, 96_900.0);                       // O(n): shifts everything
prices.remove(0);                                 // O(n)
prices.truncate(10);
prices.clear();
```

### Reading

```rust
let first = candles[0];             // panics if empty — use only when you KNOW it exists
let first = candles.get(0);         // Option<&Candle> — safe
let newest = candles.last();        // Option<&Candle>
if let Some(c) = candles.last_mut() { c.close_price = 97_080.2; }

candles.len(); candles.is_empty();
candles.contains(&x);               // needs PartialEq
```

### Bulk operations

```rust
candles.extend(more_candles);                       // append another collection
candles.splice(0..0, older);                        // insert a whole batch at the front
candles.retain(|c| c.open_time_milliseconds < first_ms);   // keep matching items
candles.sort_by_key(|c| c.open_time_milliseconds);
candles.dedup_by_key(|c| c.open_time_milliseconds);  // remove CONSECUTIVE duplicates (sort first)
let removed: Vec<_> = candles.drain(..100).collect(); // remove a range, get the items
candles.resize_with(n, Candle::default);             // grow/shrink, filling with a closure
```

### Binary search on sorted data

```rust
// candles sorted by time: find the index for a timestamp in O(log n)
match candles.binary_search_by_key(&time_ms, |c| c.open_time_milliseconds) {
    Ok(i) => { /* exact match at i */ }
    Err(i) => { /* not found; i is where it would be inserted */ }
}
```

That `Ok`/`Err` pair is the basis of an "upsert" into a sorted vector:

```rust
match points.binary_search_by_key(&p.time_ms, |q| q.time_ms) {
    Ok(i) => points[i] = p,          // replace same time
    Err(i) => points.insert(i, p),   // insert in order
}
```

### Capacity

A `Vec` has a **length** (items) and a **capacity** (allocated slots). `push` beyond capacity reallocates (amortised O(1) by doubling). `with_capacity` and `reserve(n)` avoid repeated reallocations in hot paths.

---

## 2. `VecDeque<T>`

A growable ring buffer — O(1) at both ends. The right tool for "keep the last N items":

```rust
use std::collections::VecDeque;

let mut history: VecDeque<Snapshot> = VecDeque::with_capacity(600);
history.push_back(snap);
if history.len() > 600 { history.pop_front(); }
```

(With a plain `Vec`, `remove(0)` would shift every element each time.)

---

## 3. `HashMap<K, V>`

```rust
use std::collections::HashMap;

let mut locale: HashMap<String, String> = HashMap::new();
locale.insert("status.connected".to_string(), "Connected".to_string());

let text = locale.get("status.connected");          // Option<&String>; &str key works for String keys
let has = locale.contains_key("status.connected");
locale.remove("status.connected");

for (key, value) in &locale { println!("{key} = {value}"); }   // order is unspecified!
```

Keys must implement `Eq + Hash` — so `String`, integers, tuples, enums with `#[derive(PartialEq, Eq, Hash)]`… but **not** `f64`.

### The entry API: insert-or-update in one lookup

```rust
let mut volume_at_price: HashMap<i64, f64> = HashMap::new();
for trade in trades {
    let bucket = (trade.price / 5.0).round() as i64;
    *volume_at_price.entry(bucket).or_insert(0.0) += trade.qty;   // get or create, then add
}

let list = groups.entry(key).or_insert_with(Vec::new);   // lazily create expensive defaults
list.push(item);
let counter = counts.entry(word).or_default();          // uses Default (0 for numbers)
*counter += 1;
```

---

## 4. `BTreeMap<K, V>`: Sorted Keys

Same API as `HashMap`, plus ordering — keys need `Ord`.

```rust
use std::collections::BTreeMap;

let mut bids: BTreeMap<i64, f64> = BTreeMap::new();   // price (scaled to i64) → quantity
bids.insert(9_700_000_000_000, 1.5);
bids.insert(9_699_000_000_000, 3.0);

let best_bid = bids.keys().next_back();     // highest key
let lowest  = bids.keys().next();           // lowest key
let (k, v) = bids.first_key_value().unwrap();
for (price, qty) in bids.range(lo..=hi) { }  // range query in key order
for (price, qty) in &bids { }                // iterates sorted ascending
```

This is exactly how FlowLens keeps a live order book: two `BTreeMap`s, best prices at the ends. Why prices are `i64` keys: [Rust Patterns §10](../01-patterns-from-a-real-codebase).

`HashMap` vs `BTreeMap`: hashing is usually faster for pure lookups; the B-tree wins when you need order, ranges, min/max, or deterministic iteration (handy in tests and snapshots).

---

## 5. Sets

```rust
use std::collections::HashSet;
let mut seen: HashSet<u64> = HashSet::new();
if !seen.insert(open_time_ms) { /* was already present → duplicate */ }

let a: HashSet<_> = [1, 2, 3].into_iter().collect();
let b: HashSet<_> = [2, 3, 4].into_iter().collect();
let both: Vec<_> = a.intersection(&b).collect();
```

---

## 6. Ownership and Collections

- `push(x)` **moves** `x` into the collection; afterwards you can't use `x` (unless it's `Copy`).
- `get` returns a **reference**; it's valid only while the collection isn't modified:

```rust
let first = candles.first();          // borrows candles
candles.push(new_candle);             // error: cannot borrow `candles` as mutable...
println!("{:?}", first);              // ...because `first` is still used here
```

```text
error[E0502]: cannot borrow `candles` as mutable because it is also borrowed as immutable
```

Fix: copy out what you need first (`let first_ms = candles[0].open_time_milliseconds;`), or finish using the reference before mutating. (Why: `push` may reallocate and move every element, which would leave `first` dangling — Rust stops that at compile time.)

---

## Common Mistakes

- `vec[i]` on possibly-missing indexes → panic. Use `.get(i)`.
- `dedup` without sorting first (it only removes *adjacent* duplicates).
- Relying on `HashMap` iteration order (it's random per process).
- Using `Vec::remove(0)` in a loop as a queue — use `VecDeque`.
- Trying to use `f64` as a key — scale to an integer or use `to_bits()`.

## Next

- [Iterators](./02-iterators)
