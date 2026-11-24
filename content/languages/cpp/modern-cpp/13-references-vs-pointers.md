---
title: "References vs pointers"
date: 2026-11-24
description: "Why C++ references replace raw pointers for everyday mutation and zero-copy reads — with no null checks and cleaner syntax."
tags: [cpp, modern-cpp, references, pointers]
lang: cpp
topic: modern-cpp
---

# References vs pointers

C++ **references** (`T&` and `const T&`) are non-null aliases to existing objects. They replace raw pointers for everyday mutation and zero-copy reads — eliminating null checks, `*`/`->` noise, and accidental reseating.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>T</i>&amp; <i>ref</i> = <i>object</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>const <i>T</i>&amp; <i>cref</i> = <i>expr</i>;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>* <i>ptr</i> = &amp;<i>object</i>;</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1) Mutable lvalue reference (`T&`)** — binds directly to an existing object so a function can modify it with clean `.` syntax; cannot be null or reseated.
- **(2) Const reference (`const T&`)** — read-only, zero-copy alias; can also bind to temporaries (rvalues).
- **(3) Raw pointer (`T*`)** — stores a memory address; can be `nullptr`, left uninitialized, or reassigned to point elsewhere.

---

## Explanation

In C, modifying a caller's variable or avoiding a struct copy meant passing a pointer (`T*`), forcing every function to check `if (ptr != nullptr)` and dereference with `->` or `*`.

C++ references give you the exact same zero-copy performance as a pointer while encoding *"this object always exists"* in the type system:

| Feature | Pointer (`T*`) | Reference (`T&`) |
| --- | --- | --- |
| Can be `nullptr`? | Yes (needs null checks) | No |
| Can be uninitialized? | Yes | No (must bind on creation) |
| Can be reseated? | Yes (`ptr = &other`) | No (bound for life) |
| Member access | `ptr->field` or `*ptr` | `ref.field` |
| Memory address | Has its own address | Shares the target's address |

---

## Examples

### 1. Mutating an object: pointers vs references

With a reference parameter, the `nullptr` guard disappears and callers pass `p2` directly instead of `&p1`.

<CppRun>

```cpp
#include <fmt/core.h>

struct Player {
    int id;
    int score;
};

namespace old_way {
    // Must guard against nullptr and use arrow syntax
    void add_score(Player* player, int points) {
        if (player != nullptr) {
            player->score += points;
        }
    }
}

namespace modern {
    // Guaranteed non-null; clean dot syntax
    void add_score(Player& player, int points) {
        player.score += points;
    }
}

int main() {
    Player p1{1, 100};
    Player p2{2, 100};

    old_way::add_score(&p1, 50); // C way: pass address explicitly
    modern::add_score(p2, 50);   // C++ way: pass object directly

    fmt::print("p1.score = {}, p2.score = {}\n", p1.score, p2.score);
}
```

</CppRun>

Output:

```text
p1.score = 150, p2.score = 150
```

### 2. Swapping values without pointer noise

Compare a classic C pointer-based `swap` against a reference-based `swap`.

<CppRun>

```cpp
#include <fmt/core.h>

namespace old_way {
    void swap(int* a, int* b) {
        if (a && b) {
            int temp = *a;
            *a = *b;
            *b = temp;
        }
    }
}

namespace modern {
    void swap(int& a, int& b) {
        int temp = a;
        a = b;
        b = temp;
    }
}

int main() {
    int x1 = 10, y1 = 20;
    int x2 = 10, y2 = 20;

    old_way::swap(&x1, &y1);
    modern::swap(x2, y2);

    fmt::print("old_way: x1 = {}, y1 = {}\n", x1, y1);
    fmt::print("modern:  x2 = {}, y2 = {}\n", x2, y2);
}
```

</CppRun>

Output:

```text
old_way: x1 = 20, y1 = 10
modern:  x2 = 20, y2 = 10
```

### 3. Read-only, zero-copy parameters with `const T&`

Passing by `const Player&` avoids copying while letting the compiler reject accidental writes — and `&player` has the exact same address as the caller's object.

<CppRun>

```cpp
#include <fmt/core.h>

struct Player {
    int id;
    int score;
};

int get_score(const Player& player, const Player* original_addr) {
    // player.score = 999; // Compile error: read-only reference
    fmt::print("same address as caller? {}\n", &player == original_addr);
    return player.score;
}

int main() {
    Player p{1, 150};
    int score = get_score(p, &p);
    fmt::print("score = {}\n", score);
}
```

</CppRun>

Output:

```text
same address as caller? true
score = 150
```

---

## Notes & gotchas

- **Rule of thumb for parameters:** Pass cheap primitives (`int`, `double`, `std::string_view`, `std::span`) **by value**; pass larger read-only objects by **`const T&`**; pass in/out parameters by **`T&`**; use a **pointer** (`T*`) only when `nullptr` ("optional / absent") is an intentional state.
- **Never return a reference to a local variable:** Once the function returns, local stack variables are destroyed and any returned reference immediately dangles (undefined behavior).
- **References don't own memory:** Neither `T&` nor raw `T*` should ever own heap memory in modern C++ — use `std::unique_ptr<T>` for ownership.

---

## See also

- [Pointers and lifetimes](/languages/cpp/basics/memory/02-pointers-and-lifetimes) — dangling pointers, stack frames, and lifetime rules
- [Parameters and return values](/languages/cpp/basics/functions/01-parameters-and-return-values) — value vs reference parameter passing guidelines
- [Smart pointers and RAII](/languages/cpp/modern-cpp/12-smart-pointers-and-raii) — owning heap objects safely with `std::unique_ptr`

## Official reference

- [Reference declaration (cppreference)](https://en.cppreference.com/w/cpp/language/reference)
- [Pointer declaration (cppreference)](https://en.cppreference.com/w/cpp/language/pointer)
