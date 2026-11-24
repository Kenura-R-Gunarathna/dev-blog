---
title: "JSON Pointer, Patch and Merge Patch"
date: 2026-11-09
description: "Address nested values by path with JSON Pointer, flatten documents, and apply updates with JSON Patch, diff, and Merge Patch."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# JSON Pointer, Patch and Merge Patch

Addresses deeply nested fields by slash-separated path using **JSON Pointer** (RFC 6901), flattens/unflattens nested documents, and computes or applies structured updates with **JSON Patch** (RFC 6902) and **Merge Patch** (RFC 7386).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>j</i>["/<i>a</i>/<i>b</i>/0"_json_pointer]  /  <i>j</i>.at("/<i>a</i>/<i>b</i>"_json_pointer)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>json flat = <i>j</i>.flatten();  json nested = flat.unflatten();</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>json patched = <i>j</i>.patch(<i>ops</i>);  json ops = json::diff(<i>a</i>, <i>b</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>j</i>.merge_patch(<i>partial_doc</i>);</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`"/a/b/0"_json_pointer`** *(1)* — RFC 6901 path literal (from `using namespace nlohmann::literals;`) that indexes nested objects and arrays in one step.
- **`flatten()` / `unflatten()`** *(2)* — converts between a nested JSON tree and a flat object keyed by JSON Pointers.
- **`patch(ops)` / `json::diff(a, b)`** *(3)* — RFC 6902: `patch()` returns a new document with `add`/`replace`/`remove` operations applied; `diff()` computes the patch from `a` to `b`.
- **`merge_patch(partial_doc)`** *(4)* — RFC 7386: mutates `j` in place by recursively merging `partial_doc`; keys set to `null` are deleted.

---

## Explanation

**JSON Pointer** **(1)** replaces long `j["meta"]["fees"][1]` chains with a single string path (which can also be built at runtime via `json::json_pointer(str)`), and **(2)** `flatten()`/`unflatten()` uses those same pointers to turn any nested tree into flat key-value pairs.

For updates, **(3) JSON Patch** is an explicit list of operations (ideal for audit logs, undo/redo, and `json::diff`), while **(4) Merge Patch** is a concise partial JSON object for everyday config overrides and PATCH APIs.

---

## Examples

### 1. Reaching deep values with JSON Pointer

A **JSON Pointer** is a slash-separated path into a document, like `/meta/venue` or `/meta/fees/1`. With the `_json_pointer` literal, you can read or update a deeply nested field in a single step instead of chaining multiple `[]` lookups:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;
using namespace nlohmann::literals;

int main() {
    json j = {
        {"meta", {{"venue", "binance"}, {"fees", {0.1, 0.2}}}},
        {"symbol", "BTCUSDT"},
    };

    fmt::print("venue   = {}\n", j["/meta/venue"_json_pointer].dump());
    fmt::print("fees[1] = {}\n", j.at("/meta/fees/1"_json_pointer).dump());

    j["/meta/venue"_json_pointer] = "bybit";
    fmt::print("changed = {}\n", j["meta"]["venue"].dump());
}
```

</CppRun>

Output:

```text
venue   = "binance"
fees[1] = 0.2
changed = "bybit"
```

### 2. Flattening and unflattening a document

`flatten()` collapses a nested document into a single-level object whose keys are JSON Pointers. `unflatten()` reconstructs the original nested structure from those pointer/value pairs — handy for logging, diffing, or storing structured settings as flat key-value pairs.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {
        {"meta", {{"venue", "bybit"}, {"fees", {0.1, 0.2}}}},
        {"symbol", "BTCUSDT"},
    };

    json flat = j.flatten();
    fmt::print("flatten:   {}\n", flat.dump());
    fmt::print("unflatten: {}\n", flat.unflatten().dump());
}
```

</CppRun>

Output:

```text
flatten:   {"/meta/fees/0":0.1,"/meta/fees/1":0.2,"/meta/venue":"bybit","/symbol":"BTCUSDT"}
unflatten: {"meta":{"fees":[0.1,0.2],"venue":"bybit"},"symbol":"BTCUSDT"}
```

### 3. JSON Patch and `diff()`

A **JSON Patch** is a JSON array of explicit operations (`add`, `replace`, `remove`, `move`, `copy`, `test`). Call `j.patch(ops)` to produce a new patched document without mutating the original.

Going the other way, `json::diff(a, b)` computes the exact patch that transforms `a` into `b`:

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {
        {"meta", {{"venue", "bybit"}, {"fees", {0.1, 0.2}}}},
        {"symbol", "BTCUSDT"},
    };

    json patch = json::parse(R"([
        {"op": "replace", "path": "/symbol", "value": "ETHUSDT"},
        {"op": "add",     "path": "/meta/live", "value": true},
        {"op": "remove",  "path": "/meta/fees"}
    ])");

    json patched = j.patch(patch);
    fmt::print("patched: {}\n", patched.dump());
    fmt::print("diff:    {}\n", json::diff(j, patched).dump());
}
```

</CppRun>

Output:

```text
patched: {"meta":{"live":true,"venue":"bybit"},"symbol":"ETHUSDT"}
diff:    [{"op":"remove","path":"/meta/fees"},{"op":"add","path":"/meta/live","value":true},{"op":"replace","path":"/symbol","value":"ETHUSDT"}]
```

### 4. Merge Patch for simpler updates

If you don't need full operation lists, **Merge Patch** is the simpler cousin: pass a partial JSON document describing only the fields you want to change. Matching keys are replaced, new keys are added, and setting a key to `null` deletes it.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json j = {
        {"meta", {{"venue", "bybit"}, {"fees", {0.1, 0.2}}}},
        {"symbol", "BTCUSDT"},
    };

    json merge = {{"symbol", "SOLUSDT"}, {"meta", {{"venue", nullptr}}}};
    j.merge_patch(merge);
    fmt::print("merged: {}\n", j.dump());
}
```

</CppRun>

Output:

```text
merged: {"meta":{"fees":[0.1,0.2]},"symbol":"SOLUSDT"}
```

---

## Notes & gotchas

- **`patch()` returns a copy; `merge_patch()` mutates in place:** Use `patch_inplace()` if you want in-place RFC 6902 patching without copying `j`.
- **Escaping `/` and `~` in JSON Pointers:** Per RFC 6901, a literal `~` in a key name is written `~0` and a literal `/` is written `~1`.
- **Merge Patch cannot set a field to `null`:** Because RFC 7386 uses `null` to mean "delete this key", use JSON Patch (`{"op": "replace", "path": "...", "value": null}`) whenever you need to store an explicit `null`.

---

## See also

- [Reading values: [], at, value and contains](/languages/cpp/json/03-reading-values) — direct key access with `[]`, `at()`, and `contains()`
- [Modifying values](/languages/cpp/json/06-modifying-values) — `update()`, `erase()`, and array mutations
- [Creating JSON values](/languages/cpp/json/01-creating-values) — building nested JSON objects and arrays

## Official reference

- [JSON Pointer](https://json.nlohmann.me/features/json_pointer/)
- [json_pointer](https://json.nlohmann.me/api/json_pointer/)
- [JSON Patch and Diff](https://json.nlohmann.me/features/json_patch/)
- [JSON Merge Patch](https://json.nlohmann.me/features/merge_patch/)
- [patch](https://json.nlohmann.me/api/basic_json/patch/)
- [diff](https://json.nlohmann.me/api/basic_json/diff/)
- [merge_patch](https://json.nlohmann.me/api/basic_json/merge_patch/)
- [flatten](https://json.nlohmann.me/api/basic_json/flatten/)
- [unflatten](https://json.nlohmann.me/api/basic_json/unflatten/)
