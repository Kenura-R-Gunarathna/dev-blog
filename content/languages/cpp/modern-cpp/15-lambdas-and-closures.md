---
title: "Lambdas and closures"
date: 2026-11-24
description: "Replacing C function pointers and unsafe void* user_data casts with inline, type-safe, inlinable C++ lambdas."
tags: [cpp, modern-cpp, lambdas, closures]
lang: cpp
topic: modern-cpp
---

# Lambdas and closures

A **lambda** is an anonymous, inline function object that can **capture** variables from its surrounding scope with full type safety. It replaces C-style function pointers paired with `void* user_data` casts — and is often faster because the compiler can inline it directly at the call site.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>[ <i>captures</i> ] ( <i>params</i> ) { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>[ <i>captures</i> ] ( <i>params</i> ) -&gt; <i>return-type</i> { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>[ <i>captures</i> ] &lt;typename T&gt; ( T <i>param</i> ) { <i>body</i> }</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **`captures`** — controls which surrounding local variables the lambda can see: `[]` (none), `[x]` (by value), `[&x]` (by reference), `[=]` (all referenced by value), `[&]` (all referenced by reference), or `[y = std::move(x)]` (init-capture).
- **`params`** — regular parameter list (can use `auto` since C++14 for generic lambdas; optional if empty and there are no specifiers).
- **`-> return-type`** *(2)* — optional explicit trailing return type; otherwise deduced from `return` statements.
- **`<typename T>`** *(3)* — explicit template parameter list for constraining or naming deduced types (C++20).

---

## Explanation

In C, callbacks are passed as function pointers. That breaks down the moment a callback needs local state — such as filtering a list against a runtime `threshold`. Because a C function pointer cannot see local variables from the calling function, APIs have to thread a `void* user_data` parameter through and cast it back inside the callback.

Under the hood, the compiler turns each C++ lambda into a tiny, unique anonymous struct (a **closure**) with the captured variables as data members and an `operator()`:

```cpp
struct __UniqueLambda {
    int threshold;
    bool operator()(int val) const { return val > threshold; }
};
```

Because every lambda has its own exact compile-time type, passing it to a template algorithm (like `std::count_if` or a templated helper) lets the compiler **inline** the lambda body straight into the loop — eliminating the indirect function-pointer call completely.

---

## Examples

### 1. Capturing state: `void* user_data` vs a lambda

In the old C style, the filter callback lives in a separate function and casts `void*` back to `int*` (if anyone passes the wrong pointer type, the compiler won't catch it). With a C++ lambda, `[threshold]` captures the local variable right where you use it.

<CppRun>

```cpp
#include <fmt/core.h>
#include <vector>

namespace old_way {
    using PredicateFunc = bool (*)(int value, void* user_data);

    std::vector<int> filter_numbers(const std::vector<int>& input,
                                    PredicateFunc predicate,
                                    void* user_data) {
        std::vector<int> result;
        for (int val : input) {
            if (predicate(val, user_data)) {
                result.push_back(val);
            }
        }
        return result;
    }

    bool is_greater_than(int value, void* user_data) {
        int threshold = *static_cast<int*>(user_data); // Unchecked void* cast
        return value > threshold;
    }
}

namespace modern {
    template <typename Predicate>
    std::vector<int> filter_numbers(const std::vector<int>& input, Predicate predicate) {
        std::vector<int> result;
        for (int val : input) {
            if (predicate(val)) {
                result.push_back(val);
            }
        }
        return result;
    }
}

void print_vec(const char* label, const std::vector<int>& v) {
    fmt::print("{}: [", label);
    for (std::size_t i = 0; i < v.size(); ++i) {
        fmt::print("{}{}", i ? ", " : "", v[i]);
    }
    fmt::print("]\n");
}

int main() {
    std::vector<int> numbers = {5, 12, 8, 25, 3, 19, 30};
    int threshold = 10;

    auto old_filtered = old_way::filter_numbers(numbers, old_way::is_greater_than, &threshold);
    auto new_filtered = modern::filter_numbers(numbers, [threshold](int val) {
        return val > threshold;
    });

    print_vec("old_way", old_filtered);
    print_vec("modern ", new_filtered);
}
```

</CppRun>

Output:

```text
old_way: [12, 25, 19, 30]
modern : [12, 25, 19, 30]
```

### 2. Capture modes: by value vs by reference

Mixing `[threshold, &match_count]` lets the callback read a snapshot of `threshold` while accumulating results into `match_count`:

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> numbers = {5, 12, 8, 25, 3, 19, 30};
    int threshold = 10;
    int match_count = 0;

    // Capture `threshold` by value and `match_count` by reference
    std::for_each(numbers.begin(), numbers.end(), [threshold, &match_count](int val) {
        if (val > threshold) {
            ++match_count;
        }
    });

    fmt::print("values > {}: {}\n", threshold, match_count);
}
```

</CppRun>

Output:

```text
values > 10: 4
```

### 3. Inlining lambdas with STL algorithms

Passing a lambda directly to `std::count_if` gives the compiler full visibility into the predicate so it can inline the check inside the loop:

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> prices = {95, 102, 110, 88, 125};
    int min_price = 100;

    auto above_min = std::count_if(prices.begin(), prices.end(), [min_price](int p) {
        return p >= min_price;
    });

    fmt::print("prices >= {}: {}\n", min_price, above_min);
}
```

</CppRun>

Output:

```text
prices >= 100: 3
```

---

## Notes & gotchas

- **Prefer explicit captures over `[&]`:** Writing `[threshold, &match_count]` makes it obvious which variables are read or mutated and prevents accidental dangling references if the lambda outlives the current scope.
- **By-value captures are `const` by default:** A lambda's generated `operator()` is `const`, so you cannot modify a by-value captured variable unless you add the `mutable` specifier (`[x]() mutable { ++x; }`).
- **Captureless lambdas convert to function pointers:** A lambda with `[]` can implicitly convert to a plain C function pointer, making it easy to interoperate with C APIs.
- **Watch out for `[=]` inside member functions:** Before C++20, `[=]` implicitly captured `this` by pointer (not by value). In C++20, implicit `this` capture via `[=]` is deprecated — write `[=, this]` or `[=, *this]` explicitly.

---

## See also

- [Lambdas and callbacks](/languages/cpp/basics/functions/03-lambdas-and-callbacks) — fundamentals of passing functions and lambdas
- [Deducing `this`](/languages/cpp/modern-cpp/24-deducing-this) — recursive lambdas without `std::function` overhead in C++23
- [Ranges and views](/languages/cpp/modern-cpp/03-ranges-and-views) — pairing lambdas with C++20 range pipelines

## Official reference

- [cppreference: Lambda expressions](https://en.cppreference.com/w/cpp/language/lambda)
- [cppreference: `std::for_each`](https://en.cppreference.com/w/cpp/algorithm/for_each)
- [cppreference: `std::count_if`](https://en.cppreference.com/w/cpp/algorithm/count_if)
