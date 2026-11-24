---
title: "Lambdas and callbacks"
date: 2026-11-24
description: "Writing quick inline callbacks with lambdas, choosing between explicit captures, [=], and [&], and knowing when to accept callables via templates vs std::function."
tags: [cpp, basics, functions, lambdas, callbacks]
lang: cpp
topic: fundamentals
---

# Lambdas and callbacks

A lambda expression lets you write a small anonymous function right where you pass it — ideal for sorting rules, predicates, and event handlers — while optionally capturing local variables from the surrounding scope. When writing your own callback-accepting APIs, you can choose between zero-overhead template parameters and type-erased `std::function`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>[ <i>captures</i> ] ( <i>params</i> ) [-&gt; <i>Ret</i>] { <i>body</i> } <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>Fn</i>&gt; void <i>apply</i>( <i>Fn</i> <i>callback</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::function&lt;<i>Ret</i>(<i>Args...</i>)&gt; <i>callback</i>; <span class="std-badge">since C++11</span></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Lambda expression** *(1)* — `[captures]` lists outer local variables to bring in (`[]` for none, `[x]` by copy, `[&x]` by reference, `[=]` all used by copy, `[&]` all used by reference); `(params)` is the parameter list; `-> Ret` is usually omitted and deduced automatically.
- **Template callback parameter** *(2)* — accepts any callable with its exact concrete type. Zero runtime overhead and fully inlineable; best when the callback is invoked immediately.
- **`std::function<Ret(Args...)>`** *(3)* — defined in `<functional>`. A type-erased wrapper that stores *any* callable matching the signature (lambdas, function pointers, functors), useful when storing heterogeneous callbacks in a container or class member.

---

## Explanation

1. **Start with empty `[]` for stateless predicates:** Algorithms like `std::sort` and `std::count_if` take a lambda inline so the comparison or filter rule stays right next to the call.
2. **Capture outer state explicitly:** Capturing `[x]` copies `x` when the lambda is created; capturing `[&x]` references the live local variable so reads and writes affect the original.
3. **Pick templates first, `std::function` when storing:** Every lambda has its own unique anonymous compiler-generated type. Use a template parameter when calling a callback immediately (zero overhead), and reach for `std::function` only when you need to store different callbacks in a `std::vector`, hold one as a class field, or cross a `.cpp` boundary.

---

## Examples

### 1. Quick callbacks with lambdas

Stateless `[]` lambdas work seamlessly with `<algorithm>` functions like `std::sort` and `std::count_if`.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> nums = {4, 15, 2, 9, 23, 8};

    // Sort in descending order with an inline lambda
    std::sort(nums.begin(), nums.end(), [](int a, int b) {
        return a > b;
    });

    fmt::print("sorted descending:");
    for (int n : nums) {
        fmt::print(" {}", n);
    }
    fmt::print("\n");

    // Count even numbers
    auto evens = std::count_if(nums.begin(), nums.end(), [](int n) {
        return n % 2 == 0;
    });
    fmt::print("even count: {}\n", evens);
}
```

</CppRun>

Output:

```text
sorted descending: 23 15 9 8 4 2
even count: 3
```

### 2. Capturing local variables: explicit, `[=]`, and `[&]`

`[threshold, &sum_above]` copies `threshold` while accumulating into `sum_above` by reference; `[=]` freezes a snapshot of `threshold` at lambda creation time.

<CppRun>

```cpp
#include <algorithm>
#include <fmt/core.h>
#include <vector>

int main() {
    std::vector<int> prices = {5, 18, 12, 30, 7, 25};
    int threshold = 10;
    int sum_above = 0;

    // Explicit capture: threshold by value, sum_above by reference
    std::for_each(prices.begin(), prices.end(), [threshold, &sum_above](int p) {
        if (p > threshold) {
            sum_above += p;
        }
    });
    fmt::print("sum of prices > {}: {}\n", threshold, sum_above);

    // [=] captures everything used by value (copy)
    auto is_expensive = [=](int p) { return p > threshold; };
    threshold = 100; // does NOT affect is_expensive's saved copy (still 10)

    fmt::print("is_expensive(25) after threshold changed to 100: {}\n", is_expensive(25));
}
```

</CppRun>

Output:

```text
sum of prices > 10: 85
is_expensive(25) after threshold changed to 100: true
```

### 3. Accepting callbacks: templates vs `std::function`

Use a template parameter (`repeat`) for immediate zero-overhead calls, and `std::function` (`listeners`) when storing multiple different lambdas together.

<CppRun>

```cpp
#include <fmt/core.h>
#include <functional>
#include <vector>

// 1. Template callback: zero overhead, great for immediate execution
template <typename Fn>
void repeat(int times, Fn callback) {
    for (int i = 0; i < times; ++i) {
        callback(i);
    }
}

int main() {
    repeat(3, [](int i) {
        fmt::print("tick {}\n", i);
    });

    // 2. std::function: store heterogeneous callbacks in one container
    std::vector<std::function<void(int)>> listeners;
    listeners.push_back([](int x) { fmt::print("logger:  got {}\n", x); });
    listeners.push_back([](int x) { fmt::print("doubler: {}\n", x * 2); });

    for (const auto& fn : listeners) {
        fn(21);
    }
}
```

</CppRun>

Output:

```text
tick 0
tick 1
tick 2
logger:  got 21
doubler: 42
```

---

## Notes & gotchas

- **Prefer explicit captures over `[=]` and `[&]`:** Writing `[threshold, &sum_above]` makes dependencies obvious and prevents accidentally capturing a local variable by reference inside a stored callback that outlives the current function (a classic dangling-reference bug).
- **By-value captures are `const` by default:** A lambda cannot modify a value-captured variable unless you mark the lambda `mutable` (`[count]() mutable { ++count; }`).
- **`std::function` overhead:** `std::function` performs an indirect call and may heap-allocate when captures exceed its small-buffer optimization. Prefer templates (or C++20 `auto` parameters) on hot paths.

---

## See also

- [Lambdas and closures (deep dive)](/languages/cpp/modern-cpp/15-lambdas-and-closures) — how the compiler turns lambdas into anonymous structs, `mutable`, and replacing C's `void*`
- [Function templates](/languages/cpp/basics/templates/01-function-templates) — accepting arbitrary callables with zero overhead
- [Vector algorithms](/languages/cpp/vector/04-algorithms) — common `<algorithm>` functions paired with lambdas

## Official reference

- [Lambda expressions](https://en.cppreference.com/w/cpp/language/lambda)
- [`std::function`](https://en.cppreference.com/w/cpp/utility/functional/function)
- [`std::sort`](https://en.cppreference.com/w/cpp/algorithm/sort)
- [`std::count_if`](https://en.cppreference.com/w/cpp/algorithm/count_if)
- [`std::for_each`](https://en.cppreference.com/w/cpp/algorithm/for_each)
