---
title: "Iterators"
date: 2026-12-02
description: "How Rust iterators work: iter vs iter_mut vs into_iter, lazy adapters (map, filter, filter_map, enumerate, zip, windows, rev, take, skip), consumers (collect, sum, fold, min_by, any, find, position), collecting into different types, and why iterator chains are as fast as hand-written loops."
tags: [rust, basics, iterators, closures, functional]
lang: rust
topic: fundamentals
---

# Iterators

An iterator is anything that implements the `Iterator` trait — essentially one method:

```rust
pub trait Iterator {
    type Item;
    fn next(&mut self) -> Option<Self::Item>;   // Some(item) until exhausted, then None
    // ... plus ~70 provided methods built on next()
}
```

A `for` loop is just sugar for calling `next()` until `None`.

---

## 1. Three Ways to Iterate a Collection

| Call | Yields | Collection afterwards |
|---|---|---|
| `v.iter()` / `for x in &v` | `&T` (shared borrow) | unchanged, still usable |
| `v.iter_mut()` / `for x in &mut v` | `&mut T` | modified in place |
| `v.into_iter()` / `for x in v` | `T` (owned) | **consumed** — gone |

```rust
let closes: Vec<f64> = candles.iter().map(|c| c.close_price).collect();   // candles still usable
for c in candles.iter_mut() { c.high_price = c.high_price.max(c.close_price); }
let owned: Vec<Candle> = candles.into_iter().filter(|c| c.base_volume > 0.0).collect(); // candles moved
```

---

## 2. Adapters Are Lazy

Adapters like `map` and `filter` build a new iterator **without doing anything**. Work happens only when something consumes it:

```rust
let it = candles.iter().map(|c| { println!("visit"); c.close_price });  // prints nothing yet
let total: f64 = it.sum();                                               // now it runs
```

```text
warning: unused `Map` that must be used
  = note: iterators are lazy and do nothing unless consumed
```

### The everyday adapters

```rust
let v = vec![3, 1, 4, 1, 5, 9, 2, 6];

v.iter().map(|x| x * 2);                    // transform
v.iter().filter(|&&x| x > 2);               // keep matching (note: item is &&i32 here)
v.iter().filter_map(|x| (x % 2 == 0).then_some(x * 10));  // map + drop Nones in one step
v.iter().enumerate();                        // (index, item)
v.iter().zip(other.iter());                  // pairs from two iterators
v.iter().rev();                              // backwards (double-ended iterators)
v.iter().skip(2).take(3);                    // paging
v.iter().step_by(2);                         // every 2nd
v.iter().chain(more.iter());                 // concatenate
v.iter().flat_map(|x| vec![*x; 2]);          // map to many, flatten
v.iter().copied();                           // &i32 → i32 (for Copy types)
v.iter().cloned();                           // &T → T via Clone
v.iter().peekable();                         // look at next without consuming
v.iter().take_while(|&&x| x < 5);
v.windows(2);                                // slice method: overlapping pairs
v.chunks(3);                                 // slice method: groups of 3
```

`filter_map` is the workhorse for parsing messy input — parse each item, keep only the ones that worked:

```rust
let levels: Vec<[f64; 2]> = raw_levels
    .into_iter()
    .filter_map(|[p, q]| Some([p.parse().ok()?, q.parse().ok()?]))
    .collect();
```

---

## 3. Consumers

```rust
let sum: f64 = closes.iter().sum();
let n = closes.iter().count();
let max = closes.iter().copied().fold(f64::NEG_INFINITY, f64::max);   // floats: no .max()
let low = candles.iter().map(|c| c.low_price).fold(f64::INFINITY, f64::min);

let biggest = candles.iter().max_by(|a, b| a.base_volume.total_cmp(&b.base_volume));
let newest_up = candles.iter().rev().find(|c| c.is_bullish());       // Option<&Candle>
let idx = candles.iter().position(|c| c.open_time_milliseconds == t); // Option<usize>
let any_big = candles.iter().any(|c| c.base_volume > 1_000.0);
let all_closed = candles.iter().all(|c| c.close_price > 0.0);
let (ups, downs): (Vec<&Candle>, Vec<&Candle>) = candles.iter().partition(|c| c.is_bullish());
candles.iter().for_each(|c| println!("{}", c.close_price));
let last = candles.iter().last();
```

Why `fold(f64::NEG_INFINITY, f64::max)` instead of `.max()`? `Iterator::max` needs `Ord`, which floats don't implement. `max_by` with `total_cmp` is the other option.

---

## 4. `collect` Into Anything

`collect` builds whatever type you ask for (via `FromIterator`):

```rust
let v: Vec<f64> = it.collect();
let v = it.collect::<Vec<_>>();                    // turbofish form, `_` = infer the item type
let s: String = chars.collect();
let set: HashSet<u64> = times.collect();
let map: HashMap<String, f64> = pairs.collect();    // from (K, V) tuples
let joined = names.collect::<Vec<_>>().join(", ");

// Collecting Results/Options short-circuits on the first failure
let parsed: Result<Vec<f64>, _> = strings.iter().map(|s| s.parse::<f64>()).collect();
let all_some: Option<Vec<f64>> = opts.into_iter().collect();
```

That last trick turns "a list of `Result`s" into "a `Result` of a list" — the first error wins.

---

## 5. Iterators Are Zero-Cost

An iterator chain compiles to the same machine code as the equivalent hand-written loop (often better: no bounds checks). Use whichever reads best:

```rust
// loop version
let mut total = 0.0;
for i in 0..candles.len() {
    if candles[i].is_bullish() { total += candles[i].base_volume; }
}

// iterator version — same speed, no indexing, no mutable accumulator
let total: f64 = candles.iter().filter(|c| c.is_bullish()).map(|c| c.base_volume).sum();
```

---

## 6. Writing Your Own Iterator

Implement `next`, and you get every adapter for free:

```rust
struct Fib { a: u64, b: u64 }

impl Iterator for Fib {
    type Item = u64;
    fn next(&mut self) -> Option<u64> {
        let r = self.a;
        (self.a, self.b) = (self.b, self.a + self.b);
        Some(r)                                   // infinite: never returns None
    }
}

let first10: Vec<u64> = Fib { a: 0, b: 1 }.take(10).collect();
```

Functions can return iterators without naming their complicated types: `fn bullish(c: &[Candle]) -> impl Iterator<Item = &Candle> { c.iter().filter(|c| c.is_bullish()) }`.

---

## Common Mistakes

- Forgetting a consumer (lazy adapters do nothing).
- `filter(|x| ...)` on `iter()` gives `&&T`; destructure with `|&&x|` or use `.copied()` first.
- Calling `.collect()` just to iterate again — chain instead.
- Using `into_iter()` and being surprised the collection is gone (or `iter()` and getting references when you wanted values).
- `.max()`/`.min()`/`.sum()` on floats: `sum` works, `max`/`min` need `fold` or `max_by(total_cmp)`.

## Where This Shows Up in FlowLens

Indicator maths (`compute_sma`, CVD, volume profiles), parsing exchange arrays with `filter_map`, `chunks_exact(32)` to decode binary candles, and `binary_search_by_key` to place open interest on the candle axis — see [Order-Flow Analytics](/projects/flowlens-chart/04-order-flow-analytics).

## Next

- [Smart Pointers: Box, Rc, Arc & RefCell](../smart-pointers/01-box-rc-arc-and-refcell)
