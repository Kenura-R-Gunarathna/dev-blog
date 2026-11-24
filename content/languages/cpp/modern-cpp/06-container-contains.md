---
title: "Checking keys with .contains()"
date: 2026-11-24
description: "Replacing verbose .find() != .end() checks and avoiding the accidental map[k] insertion trap with C++20 .contains()."
tags: [cpp, modern-cpp, cpp20, containers, map, set]
lang: cpp
topic: modern-cpp
---

# Checking keys with `.contains()` <span class="std-badge">since C++20</span>

Member function on standard associative and unordered containers that returns a plain `bool` indicating whether a key exists — without verbose iterator comparisons or the accidental insertion trap of `operator[]`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>container</i>.contains(<i>key</i>)</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>str</i>.contains(<i>substr</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **(1) Associative & unordered containers** — available on `std::map`, `std::set`, `std::multimap`, `std::multiset`, `std::unordered_map`, `std::unordered_set`, `std::unordered_multimap`, and `std::unordered_multiset`. Marked `const` and returns `bool`.
- **(2) Strings and string views** — C++23 extended `.contains(...)` to `std::string` and `std::string_view` for substring and character checks.

---

## Explanation

Before C++20, asking *"does this key exist?"* meant picking between three awkward options:
1. **`m.find(k) != m.end()`** — safe and fast, but noisy just to get a `bool`.
2. **`m.count(k) > 0`** — shorter, but on `std::multimap` / `std::multiset` it keeps scanning to count every duplicate instead of stopping at the first hit.
3. **`if (m[k])` (the trap)** — reading a missing key with `operator[]` **silently inserts a new default-constructed entry** (like `0`) into the map.

C++20's `.contains(key)` reads like English, works on `const` containers, never mutates the map, and short-circuits on the first match even for `multimap` and `multiset`.

---

## Examples

### 1. The old way: `.find() != .end()`, `.count()`, and the `map[k]` trap

Notice how checking `scores["David"] > 0` silently grows the map from 2 entries to 3.

<CppRun>

```cpp
#include <iostream>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> scores = {
        {"Alice", 95},
        {"Bob", 82}
    };

    // Old idiomatic check (safe, but verbose)
    bool has_alice = (scores.find("Alice") != scores.end());
    std::cout << std::boolalpha << "has Alice: " << has_alice << "\n";
    std::cout << "size before map[\"David\"]: " << scores.size() << "\n";

    // The trap: reading a missing key with operator[] mutates the map!
    if (scores["David"] > 0) {
        std::cout << "David has a positive score\n";
    }
    std::cout << "size after  map[\"David\"]: " << scores.size() << "\n";
}
```

</CppRun>

Output:

```text
has Alice: true
size before map["David"]: 2
size after  map["David"]: 3
```

### 2. The C++20 way: `.contains()`

Works identically on `const` `std::map`, `std::set`, and `std::unordered_map` with zero mutation risk.

<CppRun>

```cpp
#include <iostream>
#include <map>
#include <set>
#include <string>
#include <unordered_map>

int main() {
    const std::map<std::string, int> scores = {
        {"Alice", 95},
        {"Bob", 82},
        {"Charlie", 88}
    };
    const std::set<int> permissions = {101, 202, 303};
    const std::unordered_map<std::string, std::string> roles = {
        {"Alice", "admin"}
    };

    std::cout << std::boolalpha;
    std::cout << "Alice in scores: " << scores.contains("Alice") << "\n";
    std::cout << "David in scores: " << scores.contains("David") << "\n";
    std::cout << "perm 202:        " << permissions.contains(202) << "\n";
    std::cout << "perm 999:        " << permissions.contains(999) << "\n";
    std::cout << "Alice has role:  " << roles.contains("Alice") << "\n";
}
```

</CppRun>

Output:

```text
Alice in scores: true
David in scores: false
perm 202:        true
perm 999:        false
Alice has role:  true
```

---

## Notes & gotchas

- **Don't double-lookup:** If you need to *read* the value right after checking existence, use `if (auto it = scores.find(key); it != scores.end()) { use(it->second); }` instead of calling `.contains(key)` followed by `scores.at(key)` (which searches twice).
- **Not on `std::vector` or `std::array`:** Sequence containers don't have `.contains()` (to keep O(N) linear scans explicit); use `std::ranges::contains(vec, val)` in C++23 or `std::ranges::find(vec, val) != vec.end()` in C++20.
- **Heterogeneous lookup:** With a transparent comparator (such as `std::map<std::string, int, std::less<>>`), `.contains("Alice")` avoids constructing a temporary `std::string` just to check membership.

---

## See also

- [Flat containers (`std::flat_map` / `std::flat_set`)](/languages/cpp/modern-cpp/27-flat-containers) — C++23 cache-friendly associative containers that also support `.contains()`
- [Formatting sets and maps](/languages/cpp/fmt/02-sets-and-maps) — printing associative containers cleanly with `{fmt}`
- [Searching strings](/languages/cpp/string/02-searching) — substring checks including C++23 `std::string::contains`

## Official reference

- [`std::map::contains` (cppreference)](https://en.cppreference.com/w/cpp/container/map/contains)
- [`std::set::contains` (cppreference)](https://en.cppreference.com/w/cpp/container/set/contains)
- [`std::unordered_map::contains` (cppreference)](https://en.cppreference.com/w/cpp/container/unordered_map/contains)
