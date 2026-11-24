---
title: "Modifying values"
date: 2026-11-09
description: "Adding, replacing, removing, merging, and clearing elements in JSON arrays and objects."
tags: [cpp, json]
lang: cpp
topic: serialization
---

# Modifying values

Mutates JSON arrays and objects in place using familiar STL-like operations: `push_back()`, `insert()`, and `erase()` on arrays, and `[]`, `erase()`, `update()`, and `clear()` on objects.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>arr</i>.push_back(<i>val</i>);  <i>arr</i>.emplace_back(<i>val</i>);  <i>arr</i> += <i>val</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>arr</i>.insert(<i>pos</i>, <i>val</i>);  <i>arr</i>.erase(<i>pos</i>);</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>obj</i>["<i>key</i>"] = <i>val</i>;  <i>obj</i>.erase("<i>key</i>");</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>obj</i>.update(<i>other_obj</i>);  <i>j</i>.clear();</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`push_back` / `emplace_back` / `+=`** *(1)* — appends `val` to a JSON array (also turns a `null` `json` into an array automatically).
- **`insert(pos, val)` / `erase(pos)`** *(2)* — inserts or removes an element at iterator `pos` in an array.
- **`obj["key"] = val` / `obj.erase("key")`** *(3)* — inserts or overwrites a key in an object; `erase("key")` returns `1` if removed or `0` if absent.
- **`update(other_obj)` / `clear()`** *(4)* — merges all top-level keys from `other_obj` into `obj` (overwriting matches); `clear()` empties an object or array while preserving its type.

---

## Explanation

In **(1)** and **(2)**, a JSON array behaves like `std::vector<json>`: you append at the back, insert/erase by iterator, and even start from an empty `null` `json` and call `push_back()` to turn it into an array.

In **(3)** and **(4)**, a JSON object behaves like `std::map<std::string, json>`: `[]` inserts or replaces keys, `erase()` removes by key name, `update()` performs a shallow merge from another object, and `clear()` resets the container to `{}` or `[]` without changing its JSON type.

---

## Examples

### 1. Growing and shrinking arrays

Arrays support `push_back()`, `emplace_back()`, `+=` (a shorthand for `push_back`), `insert()`, and `erase()` by iterator. As a handy bonus, calling `push_back()` on a default-constructed `null` `json` turns it into an array automatically.

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json arr = {1, 2, 3};
    arr.push_back(4);
    arr.emplace_back(5);
    arr += 6;                       // += is shorthand for push_back
    fmt::print("append:    {}\n", arr.dump());

    arr.insert(arr.begin(), 0);
    fmt::print("insert:    {}\n", arr.dump());

    arr.erase(arr.begin() + 1);     // remove element at index 1
    fmt::print("erase [1]: {}\n", arr.dump());

    // Building an array starting from null
    json built;
    built.push_back("x");
    built.push_back("y");
    fmt::print("built:     {}\n", built.dump());
}
```

</CppRun>

Output:

```text
append:    [1,2,3,4,5,6]
insert:    [0,1,2,3,4,5,6]
erase [1]: [0,2,3,4,5,6]
built:     ["x","y"]
```

### 2. Adding, replacing, and removing object keys

Assigning to `obj["key"]` inserts the key if it doesn't exist and overwrites it if it does. To remove a key, call `obj.erase("key")` — it returns how many keys were removed (`1` if found, `0` if not).

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json obj = {{"a", 1}, {"b", 2}};

    obj["c"] = 3;                   // add a new key
    obj["a"] = 100;                 // replace an existing key
    fmt::print("add/replace: {}\n", obj.dump());

    auto removed = obj.erase("b");  // returns 1 if removed, 0 if missing
    fmt::print("erase b ({}): {}\n", removed, obj.dump());
}
```

</CppRun>

Output:

```text
add/replace: {"a":100,"b":2,"c":3}
erase b (1): {"a":100,"c":3}
```

### 3. Merging with `update()` and emptying with `clear()`

To merge another object into an existing one, use `update()` — any matching keys are overwritten by the incoming object, and new keys are added.

When you want to wipe all entries out of an object or array, `clear()` empties it while keeping its type (`{}` stays an object, `[]` stays an array).

<CppRun json>

```cpp
#include <fmt/core.h>
#include <nlohmann/json.hpp>

using json = nlohmann::json;

int main() {
    json obj = {{"a", 100}, {"c", 3}};

    // Merge another object in: "c" is replaced, "d" is added
    obj.update(json{{"c", 30}, {"d", 4}});
    fmt::print("update: {}\n", obj.dump());

    obj.clear();
    fmt::print("clear:  {} (still an object)\n", obj.dump());
}
```

</CppRun>

Output:

```text
update: {"a":100,"c":30,"d":4}
clear:  {} (still an object)
```

---

## Notes & gotchas

- **`update()` is shallow by default:** If both objects have a nested object under the same key, `obj.update(other)` replaces the entire nested object. Pass `true` as the second argument (`obj.update(other, true)`) or use `merge_patch()` for recursive merging.
- **`push_back()` on a non-array throws:** Calling `push_back()` on a number, string, or boolean throws `json::type_error`. Only `null` auto-converts to an array.
- **`clear()` keeps the type:** `obj.clear()` leaves `{}` and `arr.clear()` leaves `[]`, whereas assigning `j = nullptr;` resets `j` to `null`.

---

## See also

- [Creating JSON values](/languages/cpp/json/01-creating-values) — constructing arrays, objects, and nested structures
- [Iterating over JSON](/languages/cpp/json/05-iterating) — updating object values in place with `items()`
- [JSON Pointer, Patch and Merge Patch](/languages/cpp/json/09-pointer-and-patch) — recursive updates with `merge_patch()` and `patch()`

## Official reference

- [Modifying values](https://json.nlohmann.me/features/modifying_values/)
- [push_back](https://json.nlohmann.me/api/basic_json/push_back/)
- [emplace_back](https://json.nlohmann.me/api/basic_json/emplace_back/)
- [insert](https://json.nlohmann.me/api/basic_json/insert/)
- [erase](https://json.nlohmann.me/api/basic_json/erase/)
- [update](https://json.nlohmann.me/api/basic_json/update/)
- [clear](https://json.nlohmann.me/api/basic_json/clear/)
