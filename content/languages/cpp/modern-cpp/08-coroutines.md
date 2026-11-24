---
title: "Coroutines and lazy generators"
date: 2026-11-24
description: "Replace hand-written iterator state machines and manual stacks with C++20 stackless coroutines using co_yield."
tags: [cpp, modern-cpp, coroutines, generators]
lang: cpp
topic: modern-cpp
---

# Coroutines and lazy generators <span class="std-badge">since C++20</span>

Functions that can **suspend** execution mid-body and **resume** later with all local variables intact. Coroutines let you write lazy, $O(1)$-memory sequences and recursive generators as ordinary loops instead of hand-crafted iterator state machines.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>co_yield <i>expr</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>co_return <i>expr</i>;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>result</i> = co_await <i>awaitable</i>;</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::generator&lt;<i>T</i>&gt; <i>func</i>(<i>params</i>)</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **(1) `co_yield`** — produces a value to the caller and suspends the coroutine until the next `.resume()`.
- **(2) `co_return`** — finishes the coroutine (optionally returning a final value); plain `return` is forbidden inside a coroutine.
- **(3) `co_await`** — suspends execution until an awaitable operation (like async I/O or a timer) completes, then resumes with its result.
- **(4) `std::generator<T>`** — standard-library generator type added in C++23 (`<generator>`), eliminating the need to write your own `Generator<T>` boilerplate.

---

## Explanation

Any function whose body contains `co_yield`, `co_return`, or `co_await` automatically becomes a **stackless coroutine**. The compiler transforms it into a compact state machine whose local variables live in a small coroutine frame (~32–128 bytes) controlled via `std::coroutine_handle` and a `promise_type`.

Instead of building a custom `Iterator` class (or simulating a call stack with `std::stack` for tree traversal), you write a reusable `Generator<T>` once — or use C++23's `std::generator<T>` — and every generator becomes a plain loop or recursive function.

| Metric | OS thread (`std::thread`) | C++20 coroutine (`co_yield`) |
|---|---|---|
| Memory per instance | ~1–8 MB stack | ~32–128 bytes |
| Switch cost | ~1,000–2,000 ns (kernel) | ~2–10 ns (function resume) |
| Stream memory | Full `std::vector` ($O(N)$) | 1 element at a time ($O(1)$) |

---

## Examples

### 1. The old way: manual iterator state machines

Before C++20, a lazy Fibonacci sequence required a wrapper class, an inner `Iterator` struct, and manual `operator*`, `operator++`, `operator!=`, `begin()`, and `end()`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

class FibonacciGenerator {
    int count_;

public:
    explicit FibonacciGenerator(int count) : count_(count) {}

    struct Iterator {
        int a = 0, b = 1, step = 0, max_steps = 0;

        int operator*() const { return a; }

        Iterator& operator++() {
            int next = a + b;
            a = b;
            b = next;
            ++step;
            return *this;
        }

        bool operator!=(const Iterator& other) const {
            return step != other.max_steps;
        }
    };

    Iterator begin() const { return Iterator{0, 1, 0, count_}; }
    Iterator end() const   { return Iterator{0, 1, count_, count_}; }
};

int main() {
    std::vector<int> fibs;
    for (int v : FibonacciGenerator(8)) {
        fibs.push_back(v);
    }
    fmt::print("Fibonacci (old way): {}\n", fibs);
}
```

</CppRun>

Output:

```text
Fibonacci (old way): [0, 1, 1, 2, 3, 5, 8, 13]
```

### 2. The C++20 way: a reusable `Generator<T>` with `co_yield`

Write a small `Generator<T>` wrapper once using `<coroutine>`, and then every generator function is just a normal loop that pauses on `co_yield`.

<CppRun>

```cpp
#include <coroutine>
#include <exception>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <iterator>
#include <vector>

template <typename T>
struct Generator {
    struct promise_type {
        T current_value;

        Generator get_return_object() {
            return Generator{std::coroutine_handle<promise_type>::from_promise(*this)};
        }
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(T value) {
            current_value = value;
            return {};
        }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };

    std::coroutine_handle<promise_type> coro;

    explicit Generator(std::coroutine_handle<promise_type> h) : coro(h) {}
    ~Generator() { if (coro) coro.destroy(); }

    struct iterator {
        std::coroutine_handle<promise_type> coro;
        void operator++() { coro.resume(); }
        T operator*() const { return coro.promise().current_value; }
        bool operator==(std::default_sentinel_t) const { return !coro || coro.done(); }
    };

    iterator begin() {
        if (coro) coro.resume();
        return iterator{coro};
    }
    std::default_sentinel_t end() { return {}; }
};

Generator<int> fibonacci(int count) {
    int a = 0, b = 1;
    while (count-- > 0) {
        co_yield a;
        int next = a + b;
        a = b;
        b = next;
    }
}

int main() {
    std::vector<int> fibs;
    for (int v : fibonacci(8)) {
        fibs.push_back(v);
    }
    fmt::print("Fibonacci (co_yield): {}\n", fibs);
}
```

</CppRun>

Output:

```text
Fibonacci (co_yield): [0, 1, 1, 2, 3, 5, 8, 13]
```

### 3. Where coroutines truly shine: recursive tree traversal

Walking a binary tree in-order:

```text
           4
         /   \
        2     6
       / \   / \
      1   3 5   7
```

Classic iterators cannot call themselves recursively in `operator++`, forcing you to manage an explicit `std::stack<TreeNode*>`. With `co_yield`, you write 5 lines of natural recursion.

<CppRun>

```cpp
#include <coroutine>
#include <exception>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <iterator>
#include <stack>
#include <vector>

struct TreeNode {
    int value;
    TreeNode* left = nullptr;
    TreeNode* right = nullptr;
};

// Old way: manually simulate the call stack with std::stack
class TreeTraversal {
    TreeNode* root_;

public:
    explicit TreeTraversal(TreeNode* root) : root_(root) {}

    struct Iterator {
        std::stack<TreeNode*> stack;

        explicit Iterator(TreeNode* root) { push_left(root); }

        void push_left(TreeNode* node) {
            while (node != nullptr) {
                stack.push(node);
                node = node->left;
            }
        }

        int operator*() const { return stack.top()->value; }

        Iterator& operator++() {
            TreeNode* top = stack.top();
            stack.pop();
            if (top->right != nullptr) push_left(top->right);
            return *this;
        }

        bool operator!=(const Iterator&) const { return !stack.empty(); }
    };

    Iterator begin() const { return Iterator{root_}; }
    Iterator end() const   { return Iterator{nullptr}; }
};

// C++20 way: reusable Generator<T> + 5 lines of natural recursion
template <typename T>
struct Generator {
    struct promise_type {
        T current_value;
        Generator get_return_object() {
            return Generator{std::coroutine_handle<promise_type>::from_promise(*this)};
        }
        std::suspend_always initial_suspend() { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(T value) { current_value = value; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };

    std::coroutine_handle<promise_type> coro;
    explicit Generator(std::coroutine_handle<promise_type> h) : coro(h) {}
    ~Generator() { if (coro) coro.destroy(); }

    struct iterator {
        std::coroutine_handle<promise_type> coro;
        void operator++() { coro.resume(); }
        T operator*() const { return coro.promise().current_value; }
        bool operator==(std::default_sentinel_t) const { return !coro || coro.done(); }
    };

    iterator begin() { if (coro) coro.resume(); return iterator{coro}; }
    std::default_sentinel_t end() { return {}; }
};

Generator<int> in_order(TreeNode* node) {
    if (!node) co_return;
    for (int v : in_order(node->left))  co_yield v;
    co_yield node->value;
    for (int v : in_order(node->right)) co_yield v;
}

int main() {
    TreeNode n1{1}, n3{3}, n5{5}, n7{7};
    TreeNode n2{2, &n1, &n3};
    TreeNode n6{6, &n5, &n7};
    TreeNode root{4, &n2, &n6};

    std::vector<int> old_vals, new_vals;
    for (int v : TreeTraversal(&root)) old_vals.push_back(v);
    for (int v : in_order(&root))      new_vals.push_back(v);

    fmt::print("old way (std::stack): {}\n", old_vals);
    fmt::print("C++20   (co_yield):   {}\n", new_vals);
}
```

</CppRun>

Output:

```text
old way (std::stack): [1, 2, 3, 4, 5, 6, 7]
C++20   (co_yield):   [1, 2, 3, 4, 5, 6, 7]
```

---

## Notes & gotchas

- **Coroutines are move-only:** A real `Generator<T>` should delete copy operations and implement move construction/assignment (nulling out the moved-from `coro` handle) so `coro.destroy()` is never called twice.
- **Watch reference parameters:** If a coroutine takes a reference (`const std::string&`) and suspends before using it, passing a temporary at the call site creates a dangling reference. Prefer taking parameters by value in coroutines.
- **C++20 is the low-level toolkit; C++23 adds `std::generator`:** In C++20 you either write a small `Generator<T>` helper or use a library (like `cppcoro`); in C++23 you can `#include <generator>` and use `std::generator<int>` directly (which also supports `std::ranges::elements_of` for O(1) recursive yielding).

---

## See also

- [Ranges and views](/languages/cpp/modern-cpp/03-ranges-and-views) — lazy transformation pipelines that compose naturally with generators
- [Iterator loops](/languages/cpp/basics/loops/05-iterator-loops) — how `begin()`, `end()`, and custom iterators work under the hood
- [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens) — OS threads when you need true parallel execution

## Official reference

- [Coroutines (C++20)](https://en.cppreference.com/w/cpp/language/coroutines)
- [std::coroutine_handle](https://en.cppreference.com/w/cpp/coroutine/coroutine_handle)
- [std::generator (C++23)](https://en.cppreference.com/w/cpp/coroutine/generator)
