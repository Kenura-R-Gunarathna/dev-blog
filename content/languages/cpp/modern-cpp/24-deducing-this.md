---
title: "Deducing this (Explicit Object Parameters)"
date: 2026-11-24
description: "Write one member function instead of four, build zero-overhead recursive lambdas, and simplify CRTP with C++23 explicit object parameters."
tags: [cpp, modern-cpp, cpp23, deducing-this, crtp]
lang: cpp
topic: modern-cpp
---

# Deducing `this` (Explicit Object Parameters) <span class="std-badge">since C++23</span>

C++23 lets you declare the receiver of a member function or lambda explicitly as its first parameter using `this Self&& self` (much like `self` in Python or Rust). That single feature collapses repetitive `const`/`&`/`&&` overloads into one template, enables zero-overhead recursive lambdas, and removes template boilerplate from CRTP.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;typename Self&gt; auto&amp;&amp; <i>method</i>( this Self&amp;&amp; <i>self</i>, <i>args</i>... );</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>fn</i> = []( this auto <i>self</i>, <i>args</i>... ) -&gt; <i>Ret</i> { ... <i>self</i>(...); };</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename Self&gt; auto <i>describe</i>( this const Self&amp; <i>self</i> );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **`this Self&& self`** *(1)* — explicit object parameter that deduces both `const`ness and value category (`&` vs `&&`) of the object at the call site.
- **Recursive lambda** *(2)* — `this auto self` gives a lambda access to its own concrete closure type so it can call itself without `std::function`.
- **Deducing derived types** *(3)* — in a base class, `Self` automatically deduces to the derived class type without CRTP templates or `static_cast`.

---

## Explanation

For forty years, every non-static C++ member function received an invisible `this` pointer. Whenever a getter needed to preserve `const`ness and move out of temporary rvalues, you had to write four nearly identical overloads (`&`, `const&`, `&&`, `const&&`). Similarly, lambdas had no clean way to name themselves for recursion, and CRTP (`struct Dog : Printable<Dog>`) required a templated base class plus `static_cast<const Derived*>(this)` in every base method.

An explicit object parameter makes the receiver an ordinary deduced parameter:
1. Inside the function body, access members through `self.member` (or `std::forward<Self>(self).member`) rather than implicit `this`.
2. Calling `box.get()` works identically at the call site — callers never pass `self` manually.
3. Because `Self` is deduced to the exact derived or closure type, the compiler gets full static dispatch and inlining with zero runtime overhead.

---

## Examples

### 1. Collapsing four overloads into one

With `this Self&& self`, a single template handles `&`, `const&`, `&&`, and `const&&` — and `std::forward<Self>(self).data_` moves `data_` automatically when called on a temporary:

<CppRun std="c++23">

```cpp
#include <iostream>
#include <string>
#include <utility>

// Old way: 4 separate overloads for &, const&, &&, const&&
class OldDataBox {
    std::string data_;
public:
    explicit OldDataBox(std::string s) : data_(std::move(s)) {}
    std::string&        get() &       { return data_; }
    const std::string&  get() const&  { return data_; }
    std::string&&       get() &&      { return std::move(data_); }
    const std::string&& get() const&& { return std::move(data_); }
};

// Modern C++23: 1 template handles all 4 cases
class DataBox {
    std::string data_;
public:
    explicit DataBox(std::string s) : data_(std::move(s)) {}

    template <typename Self>
    auto&& get(this Self&& self) {
        return std::forward<Self>(self).data_;
    }
};

int main() {
    DataBox box("Hello");
    box.get() += ", C++23!";               // non-const lvalue -> std::string&

    const DataBox cbox("Read-only");
    std::string moved = DataBox("Temp").get(); // rvalue -> moves out of temporary

    std::cout << "lvalue: " << box.get() << "\n";
    std::cout << "const:  " << cbox.get() << "\n";
    std::cout << "moved:  " << moved << "\n";
}
```

</CppRun>

Output:

```text
lvalue: Hello, C++23!
const:  Read-only
moved:  Temp
```

### 2. Zero-overhead recursive lambdas

Adding `this auto self` lets a lambda call itself naturally — no `std::function` type erasure and no passing the lambda to itself at every call site:

<CppRun std="c++23">

```cpp
#include <iostream>
#include <memory>

struct TreeNode {
    int value;
    std::unique_ptr<TreeNode> left{};
    std::unique_ptr<TreeNode> right{};
};

int main() {
    // Clean recursive Fibonacci — no std::function, no self-passing
    auto fib = [](this auto self, int n) -> int {
        if (n <= 1) return n;
        return self(n - 1) + self(n - 2);
    };

    // Recursive tree traversal inline
    auto root = std::make_unique<TreeNode>(10);
    root->left = std::make_unique<TreeNode>(5);
    root->right = std::make_unique<TreeNode>(15);
    root->left->left = std::make_unique<TreeNode>(2);

    auto sum_tree = [](this auto self, const TreeNode* node) -> int {
        if (!node) return 0;
        return node->value + self(node->left.get()) + self(node->right.get());
    };

    std::cout << "fib(10)  = " << fib(10) << "\n";
    std::cout << "tree sum = " << sum_tree(root.get()) << "\n";
}
```

</CppRun>

Output:

```text
fib(10)  = 55
tree sum = 32
```

### 3. CRTP without template boilerplate

With deducing `this`, the base class is an ordinary non-template `struct`, and `self` is automatically deduced as the derived type (`Dog` or `Cat`):

<CppRun std="c++23">

```cpp
#include <iostream>
#include <string>

// Old CRTP: templated base + static_cast
template <typename Derived>
struct OldPrintable {
    std::string describe() const {
        return "Object: " + static_cast<const Derived*>(this)->name();
    }
};

struct OldDog : OldPrintable<OldDog> {
    std::string name() const { return "Canine"; }
};

// Modern C++23: ordinary non-template base, no casts
struct Printable {
    template <typename Self>
    std::string describe(this const Self& self) {
        return "Object: " + self.name();
    }
};

struct Dog : Printable {
    std::string name() const { return "Canine"; }
};

struct Cat : Printable {
    std::string name() const { return "Feline"; }
};

int main() {
    OldDog old_dog;
    Dog dog;
    Cat cat;

    std::cout << "Old CRTP:   " << old_dog.describe() << "\n";
    std::cout << "C++23 Dog:  " << dog.describe() << "\n";
    std::cout << "C++23 Cat:  " << cat.describe() << "\n";
}
```

</CppRun>

Output:

```text
Old CRTP:   Object: Canine
C++23 Dog:  Object: Canine
C++23 Cat:  Object: Feline
```

---

## Notes & gotchas

- **No `this` keyword or trailing qualifiers inside:** A member function with an explicit object parameter cannot use `this` in its body and cannot have trailing `const`, `volatile`, `&`, `&&`, `virtual`, or `static` qualifiers.
- **Fluent builders preserve the derived type:** Returning `Self&` from a base-class setter (`template <typename Self> Self& set_id(this Self& self, int id)`) lets derived builders chain base and derived setters seamlessly.
- **Pass small lambdas by value (`this auto self`), heavy ones by ref (`this auto&& self`):** If a recursive lambda captures large objects by value, use `this auto const& self` to avoid copying the closure on every recursive call.

---

## See also

- [Lambdas and closures](/languages/cpp/modern-cpp/15-lambdas-and-closures) — how lambdas work under the hood
- [Move semantics and `std::move`](/languages/cpp/modern-cpp/17-move-semantics) — forwarding rvalue references cleanly
- [Template metaprogramming](/languages/cpp/modern-cpp/10-template-metaprogramming) — static polymorphism and compile-time dispatch

## Official reference

- [cppreference: Explicit object parameter (Deducing `this`)](https://en.cppreference.com/w/cpp/language/member_functions#Explicit_object_parameter)
- [cppreference: Lambda expressions](https://en.cppreference.com/w/cpp/language/lambda)
- [P0847: Deducing `this`](https://wg21.link/p0847)
