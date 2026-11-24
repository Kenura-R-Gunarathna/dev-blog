---
title: "if, switch, and the ternary operator"
date: 2026-11-24
description: "Making decisions in C++ with if/else, C++17 init-statements, switch with break and [[fallthrough]], and the ternary ?: operator."
tags: [cpp, basics, control-flow]
lang: cpp
topic: fundamentals
---

# `if`, `switch`, and the ternary operator

Branching statements choose which code runs based on runtime conditions. Use `if`/`else` for general boolean checks, `switch` for matching one integral or `enum` value against compile-time constants, and `?:` when you want a compact expression that picks between two values inline.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>if ( <i>condition</i> ) <i>statement</i> else <i>statement</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>if ( <i>init</i>; <i>condition</i> ) <i>statement</i> else <i>statement</i></code>
    <span class="std-badge">since C++17</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>switch ( <i>init</i>; <i>expr</i> ) { case <i>val</i>: ... break; default: ... }</code>
    <span class="std-badge">init since C++17</span>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>condition</i> ? <i>expr_if_true</i> : <i>expr_if_false</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`if (condition)`** *(1)* — evaluates `condition` as `bool` and executes the first matching branch in an `if` / `else if` / `else` chain.
- **`if (init; condition)`** *(2)* — declares a variable scoped strictly to the `if` and `else` branches, preventing accidental reuse afterward.
- **`switch (init; expr)`** *(3)* — jumps directly to the matching integral or `enum` `case` label; execution falls through into subsequent cases until `break` or `return`.
- **Ternary operator `?:`** *(4)* — an expression (not a statement) that evaluates to `expr_if_true` or `expr_if_false`; both branches must have compatible types.

---

## Explanation

1. **`if` / `else if` / `else`:** Conditions are checked top-to-bottom; only the first branch whose condition is `true` executes, and `else` handles the fallback.
2. **Tight variable scopes with C++17 init-statements:** Writing `if (auto it = stock.find("apples"); it != stock.end())` keeps `it` visible in both `if` and `else` and destroys it immediately when the statement ends.
3. **`switch` fallthrough:** Once a `case` matches, execution keeps running into the next `case` until a `break` (or `return`). When fallthrough is intentional, write `[[fallthrough]];` (C++17) to silence compiler warnings and document intent.
4. **Ternary `?:` for inline values:** Use `?:` to initialize a `const` variable or choose between two simple expressions, but switch to `if`/`else` rather than nesting multiple `?:` expressions.

---

## Examples

### 1. Branching with `if`, `else if`, and `else`

Check conditions top-to-bottom and fall back to `else` when none match.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int temp_c = 24;

    if (temp_c < 10) {
        fmt::print("{}°C: grab a coat\n", temp_c);
    } else if (temp_c < 22) {
        fmt::print("{}°C: light jacket weather\n", temp_c);
    } else {
        fmt::print("{}°C: t-shirt weather\n", temp_c);
    }
}
```

</CppRun>

Output:

```text
24°C: t-shirt weather
```

### 2. Scoping lookup variables with C++17 `if (init; condition)`

Keep the map iterator `it` strictly scoped to the `if`/`else` statement.

<CppRun>

```cpp
#include <fmt/core.h>
#include <map>
#include <string>

int main() {
    std::map<std::string, int> stock{
        {"apples", 12},
        {"bananas", 0},
    };

    if (auto it = stock.find("apples"); it != stock.end() && it->second > 0) {
        fmt::print("In stock: {} ({} left)\n", it->first, it->second);
    } else {
        fmt::print("Out of stock\n");
    }

    // `it` is out of scope here — no accidental reuse!
}
```

</CppRun>

Output:

```text
In stock: apples (12 left)
```

### 3. Multi-way branching with `switch`, `break`, and `[[fallthrough]]`

Use `switch (init; expr)` with `enum class` and `[[fallthrough]];` for intentionally layered permissions.

<CppRun>

```cpp
#include <fmt/core.h>

enum class Role { Guest, Member, Admin };

Role lookup_role(int user_id) {
    return user_id == 1 ? Role::Admin : Role::Member;
}

int main() {
    switch (Role role = lookup_role(1); role) {
        case Role::Admin:
            fmt::print("- manage users\n");
            [[fallthrough]];
        case Role::Member:
            fmt::print("- post comments\n");
            [[fallthrough]];
        case Role::Guest:
            fmt::print("- read articles\n");
            break;
        default:
            fmt::print("- unknown role\n");
            break;
    }
}
```

</CppRun>

Output:

```text
- manage users
- post comments
- read articles
```

### 4. Short conditional expressions with `?:`

Choose between two values inline without mutating a variable across an `if`/`else`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string_view>

int main() {
    int items = 1;
    std::string_view label = (items == 1) ? "item" : "items";
    fmt::print("Cart has {} {}\n", items, label);

    int a = 14, b = 27;
    int larger = (a > b) ? a : b;
    fmt::print("Larger of {} and {} is {}\n", a, b, larger);
}
```

</CppRun>

Output:

```text
Cart has 1 item
Larger of 14 and 27 is 27
```

---

## Notes & gotchas

- **Always brace `if` / `else` bodies:** Wrapping even single-line branches in `{ ... }` prevents dangling-`else` bugs and mistakes when adding a second statement later.
- **Declaring variables inside a `case` requires braces:** If you declare a variable with an initializer inside a `case:`, wrap that case in `{ ... }` so jumping past the declaration to another `case` isn't a compile error.
- **`switch` only accepts integral and enum types:** You cannot `switch` on `std::string` or `double` — use `if`/`else if` or a lookup map instead.
- **Don't nest ternary operators:** Both branches of `?:` must convert to a common type, and nested `?:` expressions quickly become unreadable.

---

## See also

- [Declarations, initialization, and scope](/languages/cpp/basics/control-flow/02-declarations-and-initialization) — block scope, initialization rules, and `constexpr`
- [while and do-while loops](/languages/cpp/basics/loops/04-while-and-do-while) — repeating statements while a condition holds
- [Specialization and `if constexpr`](/languages/cpp/basics/templates/04-specialization-and-if-constexpr) — compile-time branching inside templates

## Official reference

- [cppreference: `if` statement](https://en.cppreference.com/w/cpp/language/if)
- [cppreference: `switch` statement](https://en.cppreference.com/w/cpp/language/switch)
- [cppreference: C++ attribute: `fallthrough`](https://en.cppreference.com/w/cpp/language/attributes/fallthrough)
- [cppreference: Conditional operator (`?:`)](https://en.cppreference.com/w/cpp/language/operator_other#Conditional_operator)
