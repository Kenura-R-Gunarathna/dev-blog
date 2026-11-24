---
title: "Classes: private data and invariants"
date: 2026-11-09
description: "public and private, member functions, const member functions, and why a class protects its own rules."
tags: [cpp, class]
lang: cpp
topic: fundamentals
---

# Classes: private data and invariants

A `class` groups data with the operations that maintain its **invariants** — rules that must always stay true about the object (like "an account balance is never negative"). By making data `private` and exposing a `public` interface, only the class's own member functions can modify its state.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>class <i>Name</i> { public: <i>members</i> private: <i>members</i> };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ret</i> <i>func</i>( <i>params</i> ) const { <i>body</i> }</code>
    <span class="syntax-num">(2)</span>
  </div>
</div>

- **`public:`** *(1)* — members accessible from anywhere the object is visible.
- **`private:`** *(1)* — members accessible only from inside the class's own member functions (and `friend`s). This is the default for `class`.
- **`const` member function** *(2)* — promises not to modify the object's state, allowing the function to be called on `const` objects and `const&` references.

---

## Explanation

1. **Protect invariants with `private`:** If `balance_` is `public`, any caller can write `acc.balance_ = -1e9`. Making it `private` forces all updates through `deposit()` and `withdraw()`, so you only have to enforce the rule in one place.
2. **`struct` vs. `class`:** The only language difference is default access (`public` for `struct`, `private` for `class`, including default inheritance). By convention, use `struct` for plain data and `class` for types with invariants.
3. **Const-correctness:** Most C++ functions accept objects as `const T&`. Only `const`-qualified member functions can be called through a `const` reference, so mark every read-only getter or query `const`.

---

## Examples

### 1. Enforcing an invariant with `private` data

`Account` keeps `balance_` private so external code cannot break the non-negative balance rule.

<CppRun>

```cpp
#include <fmt/core.h>
#include <stdexcept>

class Account {
public:
    void deposit(double amount) {
        if (amount <= 0) throw std::invalid_argument("deposit must be positive");
        balance_ += amount;
    }

    bool withdraw(double amount) {
        if (amount <= 0 || amount > balance_) return false;
        balance_ -= amount;
        return true;
    }

    double balance() const { return balance_; }   // const: promises not to change the object

private:
    double balance_ = 0;   // only the class can touch this, so it can never go negative
};

int main() {
    Account acc;
    acc.deposit(100);
    fmt::print("balance: {}\n", acc.balance());

    fmt::print("withdraw 30: {}\n", acc.withdraw(30));
    fmt::print("withdraw 500: {}\n", acc.withdraw(500));   // refused
    fmt::print("balance: {}\n", acc.balance());

    try {
        acc.deposit(-5);
    } catch (const std::exception& e) {
        fmt::print("error: {}\n", e.what());
    }
    // acc.balance_ = -1e9;   // error: 'balance_' is private
}
```

</CppRun>

Output:

```text
balance: 100
withdraw 30: true
withdraw 500: false
balance: 70
error: deposit must be positive
```

### 2. Default access (`struct` vs `class`) and `const` member functions

Compare default member visibility and see why `const` is required to call methods on a `const Counter&`.

<CppRun>

```cpp
#include <fmt/core.h>

struct S { int v = 1; };   // default access: public
class  C { int v = 1; };   // default access: private

class Counter {
public:
    void increment() { ++n_; }
    int  get() const { return n_; }
private:
    int n_ = 0;
};

void show(const Counter& c) {      // a const reference: only const functions allowed
    fmt::print("count = {}\n", c.get());
    // c.increment();              // error: increment() is not const
}

int main() {
    S s;
    fmt::print("s.v = {}\n", s.v);
    // C c; c.v;                   // error: 'v' is private

    Counter c;
    c.increment();
    c.increment();
    show(c);
}
```

</CppRun>

Output:

```text
s.v = 1
count = 2
```

---

## Notes & gotchas

- **Access is per-class, not per-object:** Inside a member function of `Account`, you can access `private` members of *other* `Account` instances too (for example, in a `transfer(Account& other)` method or copy constructor).
- **Forgetting `const` on getters is viral:** Leaving `const` off `get()` prevents any caller holding a `const Counter&` from calling it, often forcing awkward workarounds later.
- **Access specifiers stay active until the next one:** Everything after `public:` remains public until a `private:` or `protected:` label appears (and you can repeat labels in any order).

---

## See also

- [Structs: grouping data](/languages/cpp/basics/classes/01-structs) — plain aggregate types without invariants
- [Constructors](/languages/cpp/basics/classes/03-constructors) — establishing invariants when an object is created
- [Class pitfalls](/languages/cpp/basics/classes/08-pitfalls) — common encapsulation and object-design bugs

## Official reference

- [cppreference: Classes](https://en.cppreference.com/w/cpp/language/classes)
- [cppreference: Member access control](https://en.cppreference.com/w/cpp/language/access)
- [C++ Core Guidelines: C.2, use class if the class has an invariant](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c2-use-class-if-the-class-has-an-invariant-use-struct-if-the-data-members-can-vary-independently)
