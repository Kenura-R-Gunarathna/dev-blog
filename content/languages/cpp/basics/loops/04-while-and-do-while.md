---
title: "while and do-while"
date: 2026-11-09
description: "Syntax, rules, runnable examples, and gotchas for while and do-while loops in C++."
tags: [cpp, basics, loops]
lang: cpp
topic: fundamentals
---

# `while` and `do-while` loops

Repeats a statement as long as a condition evaluates to `true`. Use `while` when you want to check the condition **before** each pass (so the body may run zero times), and `do ... while` when you want the body to run **at least once** before checking.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>while ( <i>condition</i> ) <i>statement</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>do <i>statement</i> while ( <i>expression</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`condition`** *(1)* — either an expression that converts to `bool`, or a **variable declaration with an initializer** (e.g. `while (int x = next())`). Re-evaluated before every iteration.
- **`expression`** *(2)* — an expression that converts to `bool`. Evaluated **after** each iteration (cannot be a variable declaration).
- **`statement`** — the loop body (usually a `{ ... }` block). Every pass enters a fresh scope, so local variables declared inside are created and destroyed on each iteration.

---

## Explanation

In **(1) `while`**:
1. Evaluate `condition`. If it is `false`, exit the loop immediately.
2. Execute `statement`.
3. Jump back to step 1.

In **(2) `do-while`**:
1. Execute `statement`.
2. Evaluate `expression`. If it is `true`, jump back to step 1; otherwise exit.

Inside either body, **`break`** exits the loop immediately and **`continue`** jumps straight to the next condition check.

---

## Examples

### 1. Basic `while` countdown

Update the loop state inside the body so the condition eventually becomes `false`.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int n = 5;
    while (n > 0) {
        fmt::print("{} ", n);
        --n;
    }
    fmt::print("liftoff\n");
}
```

</CppRun>

Output:

```text
5 4 3 2 1 liftoff
```

### 2. Unknown step count (Collatz sequence)

`while` is the natural choice when you don't know ahead of time how many iterations it will take to finish.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int x = 6;
    while (x != 1) {
        x = (x % 2 == 0) ? x / 2 : 3 * x + 1;
        fmt::print("{} ", x);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
3 10 5 16 8 4 2 1 
```

### 3. Declaring a variable in the `while` condition

A handy C++ feature straight from the grammar: you can declare a variable right inside `while (...)`. Its scope stays neatly confined to the loop, and the loop stops as soon as its value converts to `false` (for example, `0`, `nullptr`, or an exhausted stream).

<CppRun>

```cpp
#include <fmt/core.h>
#include <sstream>
#include <string>

int main() {
    std::istringstream input("alpha beta gamma");
    std::string word;

    while (input >> word) {
        fmt::print("[{}] ", word);
    }
    fmt::print("\n");
}
```

</CppRun>

Output:

```text
[alpha] [beta] [gamma] 
```

### 4. `while` vs. `do-while` when the condition starts `false`

When the condition is already `false` on entry, `while` runs zero times while `do ... while` runs once.

<CppRun>

```cpp
#include <fmt/core.h>

int main() {
    int a = 100;

    while (a < 10) {
        fmt::print("while body ran\n");          // never prints
    }

    do {
        fmt::print("do-while body ran once, a = {}\n", a);
    } while (a < 10);
}
```

</CppRun>

Output:

```text
do-while body ran once, a = 100
```

---

## Notes & gotchas

- **Semicolon on `do-while`:** The trailing `;` after `while (expression);` is required — forgetting it is a syntax error.
- **Variables declared in `do` aren't visible in `while(...)`:** A variable declared inside the `do { int x = ...; }` block goes out of scope *before* the `while (x > 0);` check. Declare it before the `do` instead.
- **Infinite loops with no side effects** <span class="std-badge">changed in C++26</span>: Before C++26, an empty loop like `while (true) {}` with no I/O or atomics was technically undefined behavior (compilers could optimize it away). In C++26, trivial empty infinite loops became well-defined.

---

## See also

- [for loop](/languages/cpp/basics/loops/01-for-loop) — when you have a clear init, condition, and step
- [Range-based for](/languages/cpp/basics/loops/02-range-based-for) — iterating over every element in a container
- [Loop pitfalls](/languages/cpp/basics/loops/07-loop-pitfalls) — unsigned underflow and common loop bugs

## Official reference

- [cppreference: `while` loop](https://cppreference.com/cpp/language/while)
- [cppreference: `do-while` loop](https://cppreference.com/cpp/language/do)
- [cppreference: Statements](https://cppreference.com/cpp/language/statements)
