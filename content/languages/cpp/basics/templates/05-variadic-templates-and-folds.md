---
title: "Variadic templates and fold expressions"
date: 2026-11-24
description: "Accepting any number of arguments of any types with parameter packs, counting them with sizeof..., and combining them cleanly using C++17 fold expressions."
tags: [cpp, basics, templates, variadic, fold-expressions]
lang: cpp
topic: fundamentals
---

# Variadic templates and fold expressions

**Variadic templates** accept a **parameter pack** (`Args...`) representing zero or more arguments of any types — completely type-safe at compile time. Combined with C++17 **fold expressions**, you can sum, combine, or run an action on every argument in a single line without recursive templates.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;typename... <i>Args</i>&gt;<br>void <i>fn</i>(const <i>Args</i>&amp;... <i>args</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>sizeof...(<i>Args</i>)   /   sizeof...(<i>args</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>(<i>args</i> <i>op</i> ...)   /   (<i>init</i> <i>op</i> ... <i>op</i> <i>args</i>)</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code><i>callee</i>(<i>pattern</i>(<i>args</i>)...)</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`typename... Args` / `const Args&... args`** *(1)* — declares a template parameter pack of types and expands it into a function parameter pack.
- **`sizeof...(args)`** *(2)* — compile-time count of elements in the parameter pack.
- **Fold expressions** *(3)* — applies binary operator `op` (`+`, `*`, `&&`, `||`, `,`, etc.) across the pack; the outer parentheses are mandatory. Adding `init` creates a binary fold that also works on empty packs.
- **Pack expansion** *(4)* — repeats `pattern(args)` once per element in the pack, separated by commas.

---

## Explanation

1. **Where the `...` goes:** Put `...` to the *left* of the name to **declare** a pack (`typename... Args`), and to the *right* of a pattern to **expand** it (`const Args&... args`, `std::forward<Args>(args)...`).
2. **Unary vs. binary folds:** `(args + ...)` expands to `(a1 + (a2 + a3))`, while `(0 + ... + args)` starts from `0` and safely returns `0` if `args` is empty.
3. **Comma folds for side effects:** Folding over `,` — `(action(args), ...)` — runs `action` once per argument from left to right.
4. **Forwarding packs:** Combining `Args&&... args` with `std::forward<Args>(args)...` passes every argument along to another function without unnecessary copies.

---

## Examples

### 1. Parameter packs and `sizeof...`

`count_args` accepts zero, one, or many arguments of mixed types and reports the count at compile time.

<CppRun>

```cpp
#include <fmt/core.h>

template <typename... Args>
void count_args(const Args&... args) {
    fmt::print("received {} argument(s)\n", sizeof...(args));
}

int main() {
    count_args();
    count_args(42);
    count_args(1, 2.5, "hello", true);
}
```

</CppRun>

Output:

```text
received 0 argument(s)
received 1 argument(s)
received 4 argument(s)
```

### 2. Combining values with fold expressions (C++17)

Unary and binary folds apply `+` and `&&` across an entire pack in one expression.

<CppRun>

```cpp
#include <fmt/core.h>

template <typename... Args>
auto sum(Args... args) {
    return (args + ...); // unary right fold: (a1 + (a2 + a3))
}

template <typename... Args>
auto sum_or_zero(Args... args) {
    return (0 + ... + args); // binary left fold: handles empty pack too!
}

template <typename... Args>
bool all_true(Args... args) {
    return (args && ...);
}

int main() {
    fmt::print("sum(1, 2, 3, 4)    = {}\n", sum(1, 2, 3, 4));
    fmt::print("sum(1, 2.5, 3)     = {}\n", sum(1, 2.5, 3));
    fmt::print("sum_or_zero()      = {}\n", sum_or_zero());
    fmt::print("all_true(T, T, T)  = {}\n", all_true(true, true, true));
    fmt::print("all_true(T, F, T)  = {}\n", all_true(true, false, true));
}
```

</CppRun>

Output:

```text
sum(1, 2, 3, 4)    = 10
sum(1, 2.5, 3)     = 6.5
sum_or_zero()      = 0
all_true(T, T, T)  = true
all_true(T, F, T)  = false
```

### 3. Running an action on every argument (comma fold)

Folding over the comma operator `,` executes an expression for each element left to right.

<CppRun>

```cpp
#include <fmt/core.h>
#include <utility>
#include <vector>

template <typename... Args>
void print_lines(const Args&... args) {
    ((fmt::print("  - {}\n", args)), ...);
}

template <typename Vec, typename... Args>
void push_all(Vec& v, Args&&... args) {
    (v.push_back(std::forward<Args>(args)), ...);
}

int main() {
    fmt::print("Items:\n");
    print_lines("apples", 42, 3.14, true);

    std::vector<int> nums;
    push_all(nums, 10, 20, 30, 40);
    fmt::print("nums size = {}, last = {}\n", nums.size(), nums.back());
}
```

</CppRun>

Output:

```text
Items:
  - apples
  - 42
  - 3.14
  - true
nums size = 4, last = 40
```

### 4. Expanding a pack into another function call

Putting `...` after `square(args)` or `std::forward<Args>(args)` expands the pattern once per element.

<CppRun>

```cpp
#include <fmt/core.h>
#include <utility>

template <typename T>
T square(T x) {
    return x * x;
}

template <typename... Args>
auto sum_of_squares(Args... args) {
    return (square(args) + ...);
}

template <typename... Args>
void log_info(fmt::format_string<Args...> fmt_str, Args&&... args) {
    fmt::print("[INFO] ");
    fmt::print(fmt_str, std::forward<Args>(args)...);
    fmt::print("\n");
}

int main() {
    fmt::print("1^2 + 2^2 + 3^2 = {}\n", sum_of_squares(1, 2, 3));
    log_info("connected to {}:{}", "localhost", 8080);
    log_info("ready");
}
```

</CppRun>

Output:

```text
1^2 + 2^2 + 3^2 = 14
[INFO] connected to localhost:8080
[INFO] ready
```

---

## Notes & gotchas

- **Parentheses around fold expressions are required:** Writing `return args + ...;` without outer `(...)` is a syntax error.
- **Empty packs on unary folds:** Only `&&` (evaluates to `true`), `||` (evaluates to `false`), and `,` (evaluates to `void()`) are valid on an empty unary fold. For `+`, `*`, etc., use a binary fold with an identity value like `(0 + ... + args)`.
- **Avoid recursive pack peeling when a fold works:** Fold expressions compile faster, generate shallower template instantiation stacks, and produce cleaner error messages.

---

## See also

- [Function templates](/languages/cpp/basics/templates/01-function-templates) — type deduction and multiple template parameters
- [Concepts](/languages/cpp/modern-cpp/01-concepts) — constraining parameter packs in C++20
- [Template metaprogramming](/languages/cpp/modern-cpp/10-template-metaprogramming) — compile-time computation with templates

## Official reference

- [cppreference: Parameter pack](https://en.cppreference.com/w/cpp/language/parameter_pack)
- [cppreference: `sizeof...` operator](https://en.cppreference.com/w/cpp/language/sizeof...)
- [cppreference: Fold expressions](https://en.cppreference.com/w/cpp/language/fold)
