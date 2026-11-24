---
title: "Class templates"
date: 2026-11-24
description: "Building generic structs and classes like Box<T> and Pair<K, V>, adding default template arguments, and letting CTAD deduce types for you."
tags: [cpp, basics, templates, classes, ctad]
lang: cpp
topic: fundamentals
---

# Class templates

A **class template** lets you define a generic `struct` or `class` — just like `std::vector<T>` or `std::optional<T>` — so the compiler generates a distinct, type-safe class for every type argument you instantiate it with.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>&gt;<br>struct <i>Name</i> { <i>T</i> <i>member</i>; };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>K</i>, typename <i>V</i> = <i>DefaultType</i>&gt;<br>struct <i>Pair</i> { <i>K</i> key; <i>V</i> value; };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>Name</i> <i>obj</i>{<i>args...</i>};</code>
    <span class="syntax-num">(3) <span class="std-badge">CTAD since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>&gt;<br><i>Ret</i> <i>Name</i>&lt;<i>T</i>&gt;::<i>method</i>(<i>params...</i>) { ... }</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`template <typename T>`** *(1)* — makes `T` available for member variables, method parameters, and return types inside the class.
- **Default template arguments** *(2)* — lets callers omit trailing template arguments (e.g. `Pair<std::string>` uses `V = int`).
- **CTAD** *(3)* — Class Template Argument Deduction infers `<T>` directly from constructor or aggregate initializers (aggregate CTAD added in C++20).
- **Out-of-line member definition** *(4)* — repeats `template <...>` and qualifies the class name as `Name<T>::method`.

---

## Explanation

1. **Each instantiation is a distinct type:** `Box<int>` and `Box<std::string>` are completely separate types and cannot be implicitly assigned to one another.
2. **Default type parameters:** Just like default function arguments, trailing template parameters can specify defaults so common cases stay concise.
3. **CTAD cuts repetition:** Since C++17 (and for plain aggregate `struct`s since C++20), writing `Box a{123};` or `std::vector nums{10, 20, 30};` deduces the template arguments automatically.
4. **Header-only definitions:** Unlike regular classes, class template member definitions usually live in header files (`.hpp`) so every translation unit that instantiates a new type can see the full definition.

---

## Examples

### 1. Your first generic struct: `Box<T>`

`Box<int>` and `Box<std::string>` share one template definition while staying strictly type-safe.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <utility>

template <typename T>
struct Box {
    T value;

    const T& get() const { return value; }
    void set(T new_value) { value = std::move(new_value); }
};

int main() {
    Box<int> number{42};
    Box<std::string> label{"ready"};

    number.set(99);

    fmt::print("number = {}\n", number.get());
    fmt::print("label  = {}\n", label.get());
}
```

</CppRun>

Output:

```text
number = 99
label  = ready
```

### 2. Multiple parameters and default types: `Pair<K, V>`

Giving `V` a default of `int` lets callers write `Pair<std::string>` when the value is an `int`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

template <typename K, typename V = int>
struct Pair {
    K key;
    V value;

    void print() const {
        fmt::print("{} = {}\n", key, value);
    }
};

int main() {
    Pair<std::string, double> price{"BTC", 68500.5};
    Pair<std::string> retries{"max_retries", 3}; // V defaults to int

    price.print();
    retries.print();
}
```

</CppRun>

Output:

```text
BTC = 68500.5
max_retries = 3
```

### 3. Class Template Argument Deduction (CTAD)

The compiler deduces `<int>`, `<std::string>`, and `<std::string, bool>` straight from the initializers.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

template <typename T>
struct Box {
    T value;
};

template <typename K, typename V>
struct Pair {
    K key;
    V value;
};

int main() {
    Box a{123};                                  // deduced as Box<int>
    Box b{std::string("hello")};                 // deduced as Box<std::string>
    Pair p{std::string("ok"), true};             // deduced as Pair<std::string, bool>
    std::vector nums{10, 20, 30};                // deduced as std::vector<int>

    fmt::print("a = {}, b = {}\n", a.value, b.value);
    fmt::print("p = ({}, {})\n", p.key, p.value);
    fmt::print("nums.size() = {}\n", nums.size());
}
```

</CppRun>

Output:

```text
a = 123, b = hello
p = (ok, true)
nums.size() = 3
```

### 4. Defining member functions outside the class

Repeat `template <typename T>` and qualify each out-of-line method with `Stack<T>::`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <utility>
#include <vector>

template <typename T>
class Stack {
public:
    void push(const T& item);
    T pop();
    bool empty() const { return items_.empty(); }

private:
    std::vector<T> items_;
};

template <typename T>
void Stack<T>::push(const T& item) {
    items_.push_back(item);
}

template <typename T>
T Stack<T>::pop() {
    T top = std::move(items_.back());
    items_.pop_back();
    return top;
}

int main() {
    Stack<int> s;
    s.push(10);
    s.push(20);

    fmt::print("popped: {}\n", s.pop());
    fmt::print("popped: {}\n", s.pop());
    fmt::print("empty:  {}\n", s.empty());
}
```

</CppRun>

Output:

```text
popped: 20
popped: 10
empty:  true
```

---

## Notes & gotchas

- **String literals with CTAD:** `Box{"hello"}` deduces `Box<const char*>`, not `Box<std::string>`. Pass `std::string("hello")` or `"hello"s` (from `std::string_literals`) if you want owning storage.
- **Lazy member instantiation:** Member functions of a class template are only instantiated if you actually call them, so a class can still compile for a type `T` that doesn't support an unused method.
- **Keep definitions in headers:** Putting out-of-line template method definitions in a `.cpp` file leads to linker errors unless you explicitly instantiate every needed type.

---

## See also

- [Function templates](/languages/cpp/basics/templates/01-function-templates) — generic functions and argument deduction
- [Non-type template parameters](/languages/cpp/basics/templates/03-non-type-parameters) — baking compile-time values like `Capacity` into a class template
- [Structs](/languages/cpp/basics/classes/01-structs) — plain structs and aggregate initialization

## Official reference

- [cppreference: Class template](https://en.cppreference.com/w/cpp/language/class_template)
- [cppreference: Class template argument deduction (CTAD)](https://en.cppreference.com/w/cpp/language/class_template_argument_deduction)
- [cppreference: Template parameters and template arguments](https://en.cppreference.com/w/cpp/language/template_parameters)
