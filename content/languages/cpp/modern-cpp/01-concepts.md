---
title: "Concepts and constraints"
date: 2026-11-24
description: "Replacing cryptic SFINAE and std::enable_if template hacks with readable C++20 concepts and requires expressions."
tags: [cpp, modern-cpp, cpp20, concepts]
lang: cpp
topic: modern-cpp
---

# Concepts and constraints <span class="std-badge">since C++20</span>

Named compile-time predicates that restrict which types a template accepts. Concepts replace cryptic `std::enable_if` SFINAE tricks with readable signatures and short, clear compiler errors.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;<i>concept-name</i> T&gt; <i>declaration</i></code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>return-type</i> <i>func</i>(<i>concept-name</i> auto <i>param</i>)</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename T&gt; concept <i>name</i> = <i>constraint-expr</i>;</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>requires ( <i>params</i> ) { <i>requirements</i> }</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Type-constraint in `template <...>`** — replaces `typename` with a concept like `std::integral` or a custom concept; every use of `T` in the signature must be the same type.
- **(2) Abbreviated function template** — constrains an `auto` parameter directly; each `auto` parameter deduces its own independent type.
- **(3) `concept` definition** — gives a name to a compile-time `bool` expression combining type traits, other concepts (`&&`, `||`), or a `requires` expression.
- **(4) `requires` expression** — checks that specific operations and return-type constraints are valid for a type without actually running them.

---

## Explanation

By default, a C++ function template accepts *any* type. If someone passes a `std::string` to a function meant for integers, the compiler only fails deep inside the template body and prints a 200-line wall of instantiation errors.

Before C++20, constraining templates meant hiding `std::enable_if` inside a dummy template parameter (SFINAE) or writing verbose `std::void_t` detection structs. C++20 **concepts** (from `<concepts>`, inspired by Haskell typeclasses and Rust traits) move those rules directly into the function signature so the compiler checks them at the call site and tells you *which* constraint failed.

---

## Examples

### 1. The old way: SFINAE and `std::enable_if`

Before C++20, restricting `sum_integers(a, b)` to integer types meant smuggling a type trait into a default template argument.

<CppRun>

```cpp
#include <iostream>
#include <type_traits>

template <typename T,
          typename std::enable_if<std::is_integral<T>::value, int>::type = 0>
T sum_integers(T a, T b) {
    return a + b;
}

int main() {
    std::cout << sum_integers(15, 25) << "\n";
    std::cout << sum_integers(100L, 200L) << "\n";
    // sum_integers(1.5, 2.5); // compile error: no matching function
}
```

</CppRun>

Output:

```text
40
300
```

### 2. The C++20 way: built-in concepts

The `<concepts>` header provides ready-made constraints such as `std::integral`, `std::floating_point`, `std::same_as`, and `std::convertible_to`.

<CppRun>

```cpp
#include <concepts>
#include <iostream>

// Explicit template syntax with a concept
template <std::integral T>
T sum_integers(T a, T b) {
    return a + b;
}

// Even shorter: abbreviated function template with constrained auto
auto multiply_integers(std::integral auto a, std::integral auto b) {
    return a * b;
}

int main() {
    std::cout << "sum: " << sum_integers(15, 25) << "\n";
    std::cout << "product: " << multiply_integers(6, 7) << "\n";
    // sum_integers(1.5, 2.5); // clean error: constraint 'std::integral<double>' not satisfied
}
```

</CppRun>

Output:

```text
sum: 40
product: 42
```

### 3. Writing your own concept with `requires`

A `requires` expression lets you specify the exact operations and return-type constraints a type must support — here, any type with a `.size()` method returning something convertible to `std::size_t`.

<CppRun>

```cpp
#include <concepts>
#include <cstddef>
#include <iostream>
#include <string>
#include <vector>

template <typename T>
concept HasSize = requires(T t) {
    { t.size() } -> std::convertible_to<std::size_t>;
};

template <HasSize T>
std::size_t get_length(const T& container) {
    return container.size();
}

int main() {
    std::string text = "Hello C++20";
    std::vector<int> nums = {1, 2, 3, 4, 5};

    std::cout << "text length: " << get_length(text) << "\n";
    std::cout << "nums length: " << get_length(nums) << "\n";
    // get_length(42); // compile error: int does not satisfy HasSize
}
```

</CppRun>

Output:

```text
text length: 11
nums length: 5
```

---

## Notes & gotchas

- **Same type vs. independent types:** `template <std::integral T> T f(T a, T b)` forces `a` and `b` to have the *same* type, whereas `auto f(std::integral auto a, std::integral auto b)` lets you mix types like `int` and `long`.
- **Compound requirement return type:** In `{ t.size() } -> std::convertible_to<std::size_t>;`, the right-hand side must be a *concept*, not a raw type. The expression's type is automatically passed as the concept's first template argument.
- **Usable anywhere a compile-time `bool` is expected:** You can evaluate a concept directly in `static_assert(HasSize<std::string>)` or `if constexpr (std::integral<T>)`.
- **Overload subsumption:** When two constrained overloads both match, the compiler automatically picks the *more constrained* one (for example, `std::random_access_iterator` beats `std::forward_iterator`) without ambiguity.

---

## See also

- [Function templates](/languages/cpp/basics/templates/01-function-templates) — template argument deduction and basics
- [Specialization and `if constexpr`](/languages/cpp/basics/templates/04-specialization-and-if-constexpr) — compile-time branching with type traits and concepts
- [Template metaprogramming](/languages/cpp/modern-cpp/10-template-metaprogramming) — how C++20 concepts modernize classic TMP

## Official reference

- [Constraints and concepts (cppreference)](https://en.cppreference.com/w/cpp/language/constraints)
- [Standard library `<concepts>` (cppreference)](https://en.cppreference.com/w/cpp/header/concepts)
