---
title: "The classic for loop"
date: 2026-11-09
description: "Using for (init; condition; step) to count up, count down, track two variables, and control flow with break and continue."
tags: [cpp, basics]
lang: cpp
topic: fundamentals
---

# The classic `for` loop

Repeats a statement while a condition stays `true`, putting the loop's initialization, termination test, and per-iteration step together on a single line. Use it when you need an explicit index, custom step sizes, or multiple loop variables moving together.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>for ( <i>init-statement</i> <i>condition</i> ; <i>iteration-expression</i> ) <i>statement</i></code>
    <span class="syntax-num">(1)</span>
  </div>
</div>

- **`init-statement`** — runs **once** before the loop starts. Usually a variable declaration (e.g. `int i = 0;`) or an expression statement (ends with `;`). Variables declared here stay scoped to the loop.
- **`condition`** — evaluated **before** every pass; if it converts to `false`, the loop exits. Omitting it is equivalent to `true`.
- **`iteration-expression`** — runs **after** every pass (e.g. `++i`, `i -= 2`, or comma-separated updates `++lo, --hi`). May be omitted.
- **`statement`** — the loop body (usually a `{ ... }` block). Each pass enters a fresh scope for locals declared inside.

---

## Explanation

1. Execute `init-statement` once.
2. Evaluate `condition`. If `false`, exit the loop immediately.
3. Execute `statement`.
4. Evaluate `iteration-expression`.
5. Jump back to step 2.

Inside the body, **`continue`** skips the remainder of the current pass and jumps straight to step 4 (`iteration-expression`), while **`break`** exits the loop immediately.

---

## Examples

### 1. Counting up and counting down

Because each clause can be any expression, the same loop structure handles counting up by `1`, counting down by `2`, or stepping by any stride.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    // Count up from 0 to 4
    for (int i = 0; i < 5; ++i) {
        fmt::print("{} ", i);
    }
    fmt::print("\n");

    // Count down from 10 to 0, two at a time
    for (int i = 10; i >= 0; i -= 2) {
        fmt::print("{} ", i);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
0 1 2 3 4 
10 8 6 4 2 0 
```

### 2. Moving two variables at once

You can declare multiple variables of the same type in `init-statement` and update both in `iteration-expression` with the comma operator — great for two-pointer algorithms walking inward from both ends.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    for (int lo = 0, hi = 9; lo < hi; ++lo, --hi) {
        fmt::print("({},{}) ", lo, hi);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
(0,9) (1,8) (2,7) (3,6) (4,5) 
```

### 3. Skipping and stopping with `continue` and `break`

`continue` jumps directly to `++i` for the next pass, while `break` terminates the loop on the spot.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    for (int i = 0; i < 20; ++i) {
        if (i % 2 == 0) continue;   // skip even numbers
        if (i > 9) break;           // stop once we pass 9
        fmt::print("{} ", i);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
1 3 5 7 9 
```

---

## Notes & gotchas

- **Infinite loop idiom:** All three clauses are optional — `for (;;)` is an unconditional loop equivalent to `while (true)`.
- **`continue` still runs the step:** Unlike a `while` loop where `continue` can accidentally skip a manual `++i` at the bottom of the body, `for` always executes `iteration-expression` after `continue`.
- **Watch unsigned countdowns:** Counting down with `std::size_t` (`for (size_t i = n - 1; i >= 0; --i)`) underflows past `0` into an infinite loop — use a signed type or `std::ssize` instead.

---

## See also

- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — cleaner iteration when you don't need an index
- [`while` and `do-while`](/languages/cpp/basics/loops/04-while-and-do-while) — when the number of steps isn't known up front
- [Loop pitfalls](/languages/cpp/basics/loops/07-loop-pitfalls) — unsigned underflow and safe reverse index loops

## Official reference

- [`for` loop](https://en.cppreference.com/cpp/language/for)
- [`break`](https://en.cppreference.com/cpp/language/break)
- [`continue`](https://en.cppreference.com/cpp/language/continue)
