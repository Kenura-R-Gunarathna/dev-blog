---
title: "Constructors"
date: 2026-11-09
description: "Member initializer lists, delegating constructors, explicit, = default and = delete, and the initialization-order rule."
tags: [cpp, class, constructor]
lang: cpp
topic: fundamentals
---

# Constructors

A constructor initializes a newly created object so its invariants hold from line one. Prefer initializing members in the **member initializer list** (after `:`) rather than assigning in the body, mark single-argument constructors `explicit` to prevent accidental conversions, and use `= default` / `= delete` to control compiler-generated constructors.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ClassName</i>( <i>params</i> ) : <i>member1</i>(<i>arg1</i>), <i>member2</i>(<i>arg2</i>) { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ClassName</i>( <i>params</i> ) : <i>ClassName</i>(<i>args</i>) { <i>body</i> }</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>explicit <i>ClassName</i>( <i>param</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>ClassName</i>( <i>params</i> ) = default; &nbsp;/&nbsp; = delete;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Member initializer list** *(1)* — constructs each member directly with its initial value before the constructor body executes.
- **Delegating constructor** *(2)* — forwards initialization to another constructor of the same class; the target constructor finishes completely before the delegating body runs.
- **`explicit`** *(3)* — disables implicit conversions from the parameter type to `ClassName`.
- **`= default` / `= delete`** *(4)* — explicitly requests the compiler-generated implementation, or forbids calling that overload at compile time.

---

## Explanation

1. **Direct initialization over assignment:** Initializing in `: name_(std::move(name)), age_(age)` constructs each member once. Assigning inside `{ ... }` default-constructs every member first and then overwrites it.
2. **Declaration order always wins:** Regardless of the order written in the member initializer list, members are always constructed in the order they are **declared in the class**, and destroyed in the reverse order.
3. **Prevent silent conversions:** Any non-`explicit` constructor callable with one argument acts as an implicit conversion. Marking it `explicit` requires callers to construct the type intentionally.
4. **Control special constructors:** Adding any custom constructor suppresses the compiler-generated default constructor; write `ClassName() = default;` to keep it, or `= delete` to ban copying.

---

## Examples

### 1. Member initializer lists, delegating constructors, and `explicit`

Watch how delegating constructors run the target constructor first, and how `explicit` blocks implicit `const char*` to `Person` conversions.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

class Person {
public:
    Person() : Person("unknown", 0) {                 // delegating constructor
        fmt::print("  default ctor\n");
    }
    Person(std::string name, int age) : name_(std::move(name)), age_(age) {
        fmt::print("  Person({}, {})\n", name_, age_);
    }
    explicit Person(std::string name) : Person(std::move(name), 18) {}

    void print() const { fmt::print("{} ({})\n", name_, age_); }

private:
    std::string name_;   // initialized in the order they are DECLARED here,
    int age_;            // not the order in the initializer list
};

void greet(const Person& p) { p.print(); }

int main() {
    fmt::print("Person a;\n");
    Person a;
    fmt::print("Person b{{\"Ana\", 30}};\n");
    Person b{"Ana", 30};
    fmt::print("Person c{{\"Bo\"}};\n");
    Person c{"Bo"};

    a.print(); b.print(); c.print();

    greet(b);
    // greet("Bo");   // error because of explicit: no silent string -> Person conversion
}
```

</CppRun>

Output:

```text
Person a;
  Person(unknown, 0)
  default ctor
Person b{"Ana", 30};
  Person(Ana, 30)
Person c{"Bo"};
  Person(Bo, 18)
unknown (0)
Ana (30)
Bo (18)
Ana (30)
```

### 2. Why `explicit` matters

Without `explicit`, passing an `int` to a function expecting `Widget` silently constructs a temporary `Widget`.

<CppRun>

```cpp
#include <fmt/core.h>

class Widget {
public:
    Widget(int v) : value_(v) {}
    int value() const { return value_; }
private:
    int value_;
};

void take(Widget w) { fmt::print("got {}\n", w.value()); }

int main() {
    take(Widget(5));
    take(7);          // compiles! the int silently becomes a Widget
}
```

</CppRun>

Output:

```text
got 5
got 7
```

### 3. Members are always built in declaration order

Even when the initializer list puts `second` before `first`, construction follows class declaration order and destruction runs in reverse.

<CppRun>

```cpp
#include <fmt/core.h>

struct Noisy {
    explicit Noisy(const char* n) : name(n) { fmt::print("  create {}\n", name); }
    ~Noisy() { fmt::print("  destroy {}\n", name); }
    const char* name;
};

struct Order {
    Noisy first{"first"};     // declared first
    Noisy second{"second"};   // declared second

    // written in the opposite order, but members are always built in DECLARATION order
    Order() : second("second (from list)"), first("first (from list)") {}
};

int main() {
    fmt::print("making Order\n");
    {
        Order o;
        fmt::print("Order is alive\n");
    }
    fmt::print("scope ended\n");
}
```

</CppRun>

Output:

```text
making Order
  create first (from list)
  create second (from list)
Order is alive
  destroy second (from list)
  destroy first (from list)
scope ended
```

### 4. `= default` and `= delete`

Keep the compiler's default constructor while forbidding copies at compile time.

<CppRun>

```cpp
#include <fmt/core.h>

class Config {
public:
    Config() = default;                       // keep the compiler's version
    Config(const Config&) = delete;           // forbid copies
    Config& operator=(const Config&) = delete;
    int value = 7;
};

int main() {
    Config a;
    // Config b = a;   // error: use of deleted function
    Config& r = a;     // references are fine
    fmt::print("{}\n", r.value);
}
```

</CppRun>

Output:

```text
7
```

---

## Notes & gotchas

- **Initializer order bugs (`-Wreorder`):** Writing `a(b + 1)` when `a` is declared before `b` reads an uninitialized `b` even if `b` appears first in the initializer list. Always compile with `-Wall -Wextra`.
- **Delegating constructors cannot mix member initializers:** A constructor that delegates to `ClassName(...)` cannot also list individual members in the same `: ...` list.
- **Default single-argument constructors to `explicit`:** Only omit `explicit` when an implicit conversion is genuinely expected (like `std::string` from `const char*`).

---

## See also

- [Member initializer lists](/languages/cpp/basics/classes/09-member-initializer-lists) — deep dive into initialization vs. assignment, `const` members, and references
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — what happens when objects leave scope
- [Copy, move and the rule of zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — special member functions for copying and moving

## Official reference

- [cppreference: Constructors and member initializer lists](https://en.cppreference.com/w/cpp/language/constructor)
- [cppreference: explicit specifier](https://en.cppreference.com/w/cpp/language/explicit)
- [cppreference: Delegating constructor](https://en.cppreference.com/w/cpp/language/constructor#Delegating_constructor)
