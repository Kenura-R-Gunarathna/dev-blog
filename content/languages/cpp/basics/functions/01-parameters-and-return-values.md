---
title: "Parameters and return values"
date: 2026-11-24
description: "Passing arguments by value, reference, or const reference, setting default arguments, and returning multiple values cleanly with structs and structured bindings."
tags: [cpp, basics, functions, references, structured-bindings]
lang: cpp
topic: fundamentals
---

# Parameters and return values

Functions let you break a C++ program into focused, reusable building blocks, with explicit control over whether arguments are copied or shared. Using `const T&` for large read-only inputs, trailing default arguments, and small return `struct`s with structured bindings keeps call sites clean and fast.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ReturnType</i> <i>name</i>( <i>T</i> <i>by_val</i>, <i>T</i>&amp; <i>by_ref</i>, const <i>T</i>&amp; <i>by_cref</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ReturnType</i> <i>name</i>( <i>T1</i> <i>p1</i>, <i>T2</i> <i>p2</i> = <i>default2</i>, <i>T3</i> <i>p3</i> = <i>default3</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>auto [<i>a</i>, <i>b</i>, <i>c</i>] = <i>func</i>( <i>args</i> ); <span class="std-badge">since C++17</span></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Parameter passing modes** *(1)* — `T` copies the argument; `T&` aliases the caller's object so mutations affect it directly; `const T&` aliases without copying and forbids modification.
- **Default arguments** *(2)* — optional parameter values supplied automatically when callers omit trailing arguments. Once a parameter has a default, every parameter to its right must also have one.
- **Structured bindings** *(3)* — unpacks the public data members of a returned `struct` (or `std::pair`/`std::tuple`) directly into named local variables.

---

## Explanation

1. **Choose how inputs go in:** Pass cheap built-ins (`int`, `double`, `bool`, small views like `std::string_view`) **by value**. Pass larger read-only objects (`std::string`, `std::vector`) **by `const T&`** to avoid copies. Reserve non-const **`T&`** for functions that intentionally modify the caller's variable.
2. **Simplify common calls with defaults:** Give trailing parameters sensible defaults so callers only specify what differs from the common case.
3. **Return multiple results as a `struct`:** Instead of hard-to-read "out parameters" (`int& out_min, int& out_max`) or cryptic `std::pair` (`.first` / `.second`), return a tiny named `struct` and unpack it with `auto [min_val, max_val, avg_val] = ...` at the call site.

---

## Examples

### 1. By value, by reference, and by const reference

Comparing how `int`, `int&`, and `const std::vector<int>&` behave when passed into functions.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

// By value: works on a copy, caller's variable is untouched
void add_ten_copy(int x) {
    x += 10;
}

// By reference: modifies the caller's variable directly
void add_ten_in_place(int& x) {
    x += 10;
}

// By const reference: reads a potentially large vector without copying it
int sum_values(const std::vector<int>& nums) {
    int total = 0;
    for (int n : nums) {
        total += n;
    }
    return total;
}

int main() {
    int score = 50;

    add_ten_copy(score);
    fmt::print("after add_ten_copy:     {}\n", score);

    add_ten_in_place(score);
    fmt::print("after add_ten_in_place: {}\n", score);

    std::vector<int> scores = {10, 20, 30, 40};
    fmt::print("sum_values:             {}\n", sum_values(scores));
}
```

</CppRun>

Output:

```text
after add_ten_copy:     50
after add_ten_in_place: 60
sum_values:             100
```

### 2. Default arguments

Callers can omit any number of trailing defaulted arguments from right to left.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string_view>

void connect(std::string_view host, int port = 443, bool use_tls = true) {
    fmt::print("connecting to {}:{} (tls={})\n", host, port, use_tls);
}

int main() {
    connect("api.example.com");                  // uses port=443, use_tls=true
    connect("api.example.com", 8443);            // uses use_tls=true
    connect("localhost", 8080, false);           // overrides everything
}
```

</CppRun>

Output:

```text
connecting to api.example.com:443 (tls=true)
connecting to api.example.com:8443 (tls=true)
connecting to localhost:8080 (tls=false)
```

### 3. Returning multiple values with structs and structured bindings

A small `Stats` struct gives every field a clear name, and callers can either unpack it with structured bindings or keep the struct.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

struct Stats {
    int min;
    int max;
    double average;
};

Stats compute_stats(const std::vector<int>& values) {
    int lo = values[0];
    int hi = values[0];
    int sum = 0;

    for (int v : values) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        sum += v;
    }

    return Stats{lo, hi, static_cast<double>(sum) / values.size()};
}

int main() {
    std::vector<int> readings = {12, 7, 25, 19, 17};

    // Unpack directly into named local variables
    auto [min_val, max_val, avg_val] = compute_stats(readings);
    fmt::print("min = {}, max = {}, avg = {:.1f}\n", min_val, max_val, avg_val);

    // Or keep the struct and access fields by name
    Stats s = compute_stats(readings);
    fmt::print("spread = {}\n", s.max - s.min);
}
```

</CppRun>

Output:

```text
min = 7, max = 25, avg = 16.0
spread = 18
```

---

## Notes & gotchas

- **Default arguments belong in the header only:** When a function is declared in a header and defined in a `.cpp` file, specify default arguments in the declaration only — repeating them in the definition is a compile error.
- **Never return a reference to a local variable:** Local variables are destroyed when the function returns, leaving a dangling reference (undefined behavior). Return by value instead — compilers eliminate the copy via Return Value Optimization (RVO).
- **Prefer a named `struct` over `std::pair` / `std::tuple`:** `s.min` and `s.max` document themselves at every call site, whereas `p.first` and `p.second` force readers to check the function definition.

---

## See also

- [Overloading and inline functions](/languages/cpp/basics/functions/02-overloading-and-inline) — multiple signatures with the same name and header `inline` rules
- [References vs. pointers](/languages/cpp/modern-cpp/13-references-vs-pointers) — choosing between `T&`, `const T&`, and `T*`
- [Structs](/languages/cpp/basics/classes/01-structs) — grouping related fields cleanly

## Official reference

- [Function declaration](https://en.cppreference.com/w/cpp/language/function)
- [Reference declaration](https://en.cppreference.com/w/cpp/language/reference)
- [Default arguments](https://en.cppreference.com/w/cpp/language/default_arguments)
- [Structured binding declaration](https://en.cppreference.com/w/cpp/language/structured_binding)
