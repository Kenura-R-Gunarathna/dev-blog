---
title: "Monadic operations on std::optional"
date: 2026-11-24
description: "Flatten nested null and has_value() checks into readable pipelines using C++23 .and_then(), .transform(), and .or_else()."
tags: [cpp, modern-cpp, cpp23, optional, functional]
lang: cpp
topic: modern-cpp
---

# Monadic operations on `std::optional` <span class="std-badge">since C++23</span>

C++23 adds three monadic member functions to `std::optional` — `.and_then()`, `.transform()`, and `.or_else()` — letting you flatten deeply nested `if (opt.has_value())` pyramids into clean, short-circuiting pipelines.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>opt</i>.and_then( <i>fn</i> )</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>.transform( <i>fn</i> )</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>.or_else( <i>fn</i> )</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **`.and_then(fn)`** *(1)* — if `opt` holds a value, invokes `fn(*opt)` where `fn` **returns a `std::optional<U>`**; otherwise returns an empty `std::optional<U>`. Prevents nested `optional<optional<U>>`.
- **`.transform(fn)`** *(2)* — if `opt` holds a value, invokes `fn(*opt)` where `fn` **returns a plain value `U`** and wraps the result in `std::optional<U>`; otherwise returns `std::nullopt`.
- **`.or_else(fn)`** *(3)* — if `opt` holds a value, returns `opt` untouched without calling `fn`; if empty, lazily invokes `fn()` (which must return `std::optional<T>`).

---

## Explanation

C++17's `std::optional<T>` replaced raw nullable pointers with a stack-allocated, type-safe wrapper. However, chaining several optional lookups still required a nested pyramid of `if (opt.has_value())` checks.

With C++23's monadic operations, data flows top-to-bottom in a single expression:
1. If any step produces `std::nullopt`, every subsequent `.and_then()` and `.transform()` is skipped automatically.
2. `.or_else()` only runs when the pipeline is currently empty — making fallback lookups (like cache → disk → default) completely lazy.
3. `.value_or(fallback)` at the end unwraps the final result or supplies a default.

---

## Examples

### 1. Escaping the optional pyramid of doom

Suppose a `User` optionally has an `Account`, which optionally has an `ApiKey`. Compare C++17 nested `has_value()` checks with a C++23 monadic pipeline:

<CppRun std="c++23">

```cpp
#include <iostream>
#include <optional>
#include <string>
#include <string_view>

struct ApiKey  { std::string token; };
struct Account { std::string id; std::optional<ApiKey> key; };
struct User    { std::string name; std::optional<Account> account; };

// C++17 way: nested has_value() pyramid
std::string get_token_old(const std::optional<User>& user, std::string_view fallback) {
    if (user.has_value()) {
        if (user->account.has_value()) {
            if (user->account->key.has_value()) {
                return user->account->key->token;
            }
        }
    }
    return std::string(fallback);
}

// Modern C++23 way: flat monadic pipeline
std::string get_token_modern(const std::optional<User>& user, std::string_view fallback) {
    return user
        .and_then([](const User& u)    { return u.account; })
        .and_then([](const Account& a) { return a.key; })
        .transform([](const ApiKey& k) { return k.token; })
        .value_or(std::string(fallback));
}

int main() {
    User alice{"Alice", Account{"acc-99", ApiKey{"secret-xyz-123"}}};
    User bob{"Bob", Account{"acc-100", std::nullopt}};

    std::cout << "Alice (old):    " << get_token_old(alice, "anonymous") << "\n";
    std::cout << "Alice (modern): " << get_token_modern(alice, "anonymous") << "\n";
    std::cout << "Bob   (modern): " << get_token_modern(bob, "anonymous") << "\n";
    std::cout << "Empty (modern): " << get_token_modern(std::nullopt, "anonymous") << "\n";
}
```

</CppRun>

Output:

```text
Alice (old):    secret-xyz-123
Alice (modern): secret-xyz-123
Bob   (modern): anonymous
Empty (modern): anonymous
```

### 2. `.and_then()` vs `.transform()`

Use `.and_then()` when your callback returns a `std::optional<U>` (a step that can fail), and `.transform()` when your callback returns a plain value `U` (a step that always succeeds):

<CppRun std="c++23">

```cpp
#include <iostream>
#include <optional>
#include <string>

std::optional<int> parse_positive(const std::string& s) {
    try {
        int v = std::stoi(s);
        return v > 0 ? std::optional<int>{v} : std::nullopt;
    } catch (...) {
        return std::nullopt;
    }
}

int main() {
    auto process = [](std::optional<std::string> input) {
        return input
            .and_then(parse_positive)                  // returns std::optional<int>
            .transform([](int n) { return n * 10; })   // returns plain int -> wrapped
            .value_or(-1);
    };

    std::cout << "\"42\"   -> " << process("42") << "\n";
    std::cout << "\"-5\"   -> " << process("-5") << "\n";
    std::cout << "\"oops\" -> " << process("oops") << "\n";
    std::cout << "empty  -> " << process(std::nullopt) << "\n";
}
```

</CppRun>

Output:

```text
"42"   -> 420
"-5"   -> -1
"oops" -> -1
empty  -> -1
```

### 3. Lazy fallback recovery with `.or_else()`

Unlike `.value_or(expr)` — which eagerly evaluates `expr` even when the optional already has a value — `.or_else(fn)` only invokes `fn()` when the optional is empty:

<CppRun std="c++23">

```cpp
#include <iostream>
#include <optional>
#include <string>

std::optional<std::string> fetch_backup_token() {
    std::cout << "  [fetching backup token...]\n";
    return "FALLBACK_TOKEN_RECOVERED";
}

int main() {
    std::optional<std::string> present = "PRIMARY_TOKEN";
    std::optional<std::string> missing = std::nullopt;

    auto first = present.or_else(fetch_backup_token);
    std::cout << "first:  " << first.value_or("NONE") << "\n";

    auto second = missing.or_else(fetch_backup_token);
    std::cout << "second: " << second.value_or("NONE") << "\n";
}
```

</CppRun>

Output:

```text
first:  PRIMARY_TOKEN
  [fetching backup token...]
second: FALLBACK_TOKEN_RECOVERED
```

---

## Notes & gotchas

- **`.and_then()` requires returning a `std::optional`:** Returning a plain `int` from `.and_then()` is a compile error — use `.transform()` for plain return values.
- **`.or_else()` requires returning the exact same `std::optional<T>`:** Its callback takes no arguments and must return `std::optional<T>` (not a raw `T`).
- **Move semantics are preserved:** Calling `.and_then()` / `.transform()` on an rvalue `std::optional<T>` forwards `*this` as an rvalue, avoiding unnecessary copies of strings or containers inside the pipeline.
- **Need to know *why* a step failed?** Switch from `std::optional<T>` to C++23 `std::expected<T, E>`, which supports the exact same monadic API plus error payloads.

---

## See also

- [Error handling with `std::expected`](/languages/cpp/modern-cpp/22-std-expected) — monadic pipelines that also carry typed error details
- [Enums, `std::optional`, and `std::variant`](/languages/cpp/basics/data-types/04-enums-optional-and-variant) — fundamentals of `std::optional`
- [Lambdas and closures](/languages/cpp/modern-cpp/15-lambdas-and-closures) — writing concise inline callbacks for monadic chains

## Official reference

- [cppreference: `std::optional`](https://en.cppreference.com/w/cpp/utility/optional)
- [cppreference: `std::optional::and_then`](https://en.cppreference.com/w/cpp/utility/optional/and_then)
- [cppreference: `std::optional::transform`](https://en.cppreference.com/w/cpp/utility/optional/transform)
- [cppreference: `std::optional::or_else`](https://en.cppreference.com/w/cpp/utility/optional/or_else)
