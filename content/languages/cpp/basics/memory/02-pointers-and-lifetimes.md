---
title: "Pointers and lifetimes"
date: 2026-11-24
description: "Understanding raw pointers, nullptr, how dangling pointers happen, and the vital difference between owning and non-owning pointers."
tags: [cpp, basics, memory, pointers, lifetimes]
lang: cpp
topic: fundamentals
---

# Pointers and lifetimes

A pointer is a variable that stores the memory address of another object. The syntax is small, so the real skill is tracking **lifetimes** — making sure the target object is still alive whenever you dereference the pointer.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>T</i>* <i>ptr</i> = &amp;<i>obj</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>* <i>ptr</i> = nullptr;</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>*<i>ptr</i>   /   <i>ptr</i>-&gt;<i>member</i></code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`&obj`** *(1)* — address-of operator; yields a pointer of type `T*` pointing to `obj`.
- **`nullptr`** *(2)* — null pointer literal of type `std::nullptr_t`, representing "points to no object".
- **`*ptr` / `ptr->member`** *(3)* — dereferences `ptr` to access the pointed-to object or one of its members. Only valid when `ptr` points to a live object.

---

## Explanation

1. **Direct indirection:** A pointer holds an address, not a copy. Modifying `*ptr` mutates the original object directly.
2. **Representing "nothing":** Always initialize empty pointers to `nullptr` and check `if (ptr)` before dereferencing. An uninitialized pointer holds garbage bits.
3. **Pointers do not extend lifetimes:** If the target object dies (scope exit, `delete`, or `std::vector` reallocation), the pointer becomes a **dangling pointer**. Dereferencing it is undefined behavior.
4. **Owning vs. non-owning convention:** In modern C++, raw pointers (`T*` / `const T*`) are **non-owning observers** that never call `delete`. Ownership belongs to stack variables, containers, or smart pointers.

---

## Examples

### 1. Taking an address and dereferencing

Writing through `*ptr` modifies the original `score` variable in place.

<CppRun>

```cpp
#include <iostream>

int main() {
    int score = 10;
    int* ptr = &score; // ptr stores the address of score

    std::cout << "before: score = " << score << ", *ptr = " << *ptr << '\n';

    *ptr = 42; // modifies score through the pointer
    std::cout << "after:  score = " << score << ", *ptr = " << *ptr << '\n';
}
```

</CppRun>

Output:

```text
before: score = 10, *ptr = 10
after:  score = 42, *ptr = 42
```

### 2. Representing "nothing" with `nullptr`

Returning `nullptr` cleanly signals "not found", and `if (const int* found = ...)` checks it before dereferencing.

<CppRun>

```cpp
#include <iostream>
#include <vector>

const int* find_first_even(const std::vector<int>& nums) {
    for (const int& n : nums) {
        if (n % 2 == 0) {
            return &n; // points into the caller's vector
        }
    }
    return nullptr; // nothing found
}

int main() {
    std::vector<int> a = {1, 3, 8, 9};
    std::vector<int> b = {1, 3, 5};

    if (const int* found = find_first_even(a)) {
        std::cout << "a -> first even is " << *found << '\n';
    }

    if (const int* found = find_first_even(b)) {
        std::cout << "b -> first even is " << *found << '\n';
    } else {
        std::cout << "b -> no even number found\n";
    }
}
```

</CppRun>

Output:

```text
a -> first even is 8
b -> no even number found
```

### 3. Avoiding dangling pointers when scopes end

Clear an observing pointer before its target goes out of scope so it can never dangle.

<CppRun>

```cpp
#include <iostream>

struct Item {
    int value;
    explicit Item(int v) : value(v) { std::cout << "Item(" << value << ") created\n"; }
    ~Item()                         { std::cout << "Item(" << value << ") destroyed\n"; }
};

int main() {
    Item* observer = nullptr;

    {
        Item local{99};
        observer = &local;
        std::cout << "inside scope: *observer = " << observer->value << '\n';

        // Clear the pointer before `local` dies so it cannot dangle
        observer = nullptr;
    } // `local` is destroyed here

    if (observer == nullptr) {
        std::cout << "outside scope: observer is safely null\n";
    }
}
```

</CppRun>

Output:

```text
Item(99) created
inside scope: *observer = 99
Item(99) destroyed
outside scope: observer is safely null
```

### 4. Non-owning observer parameters

Use `const T*` when a parameter is optional (nullable) and the function does not take ownership.

<CppRun>

```cpp
#include <iostream>
#include <string>

struct Config {
    std::string env;
    int retries;
};

// Non-owning observer: reads Config if provided, never deletes it
void print_status(const Config* cfg) {
    if (!cfg) {
        std::cout << "using default configuration\n";
        return;
    }
    std::cout << "env=" << cfg->env << ", retries=" << cfg->retries << '\n';
}

int main() {
    Config prod{"production", 3}; // owned on the stack by main()

    print_status(&prod);
    print_status(nullptr);
}
```

</CppRun>

Output:

```text
env=production, retries=3
using default configuration
```

---

## Notes & gotchas

- **Prefer `nullptr` over `NULL` or `0`:** `nullptr` has its own type (`std::nullptr_t`), so it never accidentally resolves to an `int` overload.
- **Two classic dangling-pointer traps:** Returning `&local_var` from a function, and holding a pointer into a `std::vector` across a `push_back()` that triggers reallocation.
- **Prefer references when null isn't allowed:** If a parameter is never optional, take `const T&` instead of `const T*` so callers cannot pass `nullptr`.

---

## See also

- [Stack vs. heap](/languages/cpp/basics/memory/01-stack-vs-heap) — automatic vs. dynamic storage lifetimes
- [Smart pointers](/languages/cpp/basics/memory/03-smart-pointers) — expressing clear heap ownership with `unique_ptr` and `shared_ptr`
- [References vs. pointers](/languages/cpp/modern-cpp/13-references-vs-pointers) — choosing between references and pointers in APIs

## Official reference

- [cppreference: Pointer declaration](https://en.cppreference.com/w/cpp/language/pointer)
- [cppreference: `nullptr`](https://en.cppreference.com/w/cpp/language/nullptr)
- [cppreference: `std::nullptr_t`](https://en.cppreference.com/w/cpp/types/nullptr_t)
- [cppreference: Lifetime](https://en.cppreference.com/w/cpp/language/lifetime)
