---
title: "Member initializer lists: the : field(value) syntax"
date: 2026-11-09
description: "What name_(std::move(name)), age_(age) means, why C++ builds fields before the constructor body, and how it compares to JS, PHP and Laravel."
tags: [cpp, class, constructor]
lang: cpp
topic: fundamentals
---

# Member initializer lists: the `: field(value)` syntax

In C++, everything between a constructor's `)` and `{` starting with `:` is the **member initializer list** — where each field is constructed directly before the constructor body runs. Unlike JavaScript or PHP where `this.field = value` assigns properties after object creation, C++ builds every member in place so an object is fully valid from the moment it exists.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ClassName</i>( <i>params</i> ) : <i>field1</i>(<i>arg1</i>), <i>field2</i>(<i>arg2</i>, <i>arg3</i>) { <i>body</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ClassName</i>( std::string <i>name</i> ) : <i>name_</i>(std::move(<i>name</i>)) { }</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>type</i> <i>field_</i> = <i>default_val</i>;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`: field1(arg1), field2(arg2, arg3)`** *(1)* — constructs each member directly before `{ body }` starts. Parentheses (or braces) can pass multiple constructor arguments, unlike `=`.
- **`name_(std::move(name))`** *(2)* — moves a by-value owning parameter (`std::string`, `std::vector`, `std::unique_ptr`) into the member without an extra copy.
- **Default member initializer** *(3)* — sets a class-wide default used whenever a constructor's initializer list does not override that field.

---

## Explanation

1. **Constructing vs. assigning:** Every member is created *before* the constructor body runs. Writing `field_(v)` in the `:` list builds `field_` once with its final value; assigning `field_ = v;` in the body default-constructs it empty first and then overwrites it.
2. **Required for `const`, references, and non-default types:** Fields that are `const`, references (`T&`), or types without a default constructor (`Engine(int hp)`) *cannot* be built empty and assigned later — the initializer list is the only way to initialize them.
3. **Moving owning types vs. copying scalars:** For heap-owning types taken by value (`std::string`), `std::move(name)` transfers ownership cheaply. For small scalars (`int`, `double`, pointers), moving is identical to copying, so just write `age_(age)`.
4. **Class defaults vs. initializer list:** Put constant defaults directly on the member declaration (`int retries_ = 3;`), and use the `:` list for values coming from constructor parameters. When both exist, the initializer list wins.

| Situation | Write |
| --- | --- |
| Field set from a constructor parameter | in the list: `x_(x)` |
| `std::string`, `std::vector`, `std::unique_ptr` taken by value | `x_(std::move(x))` |
| `int`, `double`, `bool`, `char`, pointers | `x_(x)`, no `std::move` |
| Same default for every object | in the class: `int retries_ = 3;` |
| `const` field, reference field, or type with no default ctor | the list is the only option |
| Multi-step logic | the list first, then the body |

---

## Examples

### 1. Initializer list vs. assignment in the body

Watch `WithList` construct `Tracer` once directly, while `WithAssign` default-constructs it empty and then overwrites it.

<CppRun>

```cpp
#include <fmt/core.h>

struct Tracer {
    Tracer()                 { fmt::print("  Tracer: default-constructed (empty)\n"); }
    explicit Tracer(int v)   { fmt::print("  Tracer: built with {}\n", v); }
    Tracer& operator=(int v) { fmt::print("  Tracer: assigned {}\n", v); return *this; }
};

struct WithList {
    Tracer t_;
    WithList(int v) : t_(v) {                 // member initializer list
        fmt::print("  WithList body runs\n");
    }
};

struct WithAssign {
    Tracer t_;
    WithAssign(int v) {                       // no list: t_ is built empty first...
        fmt::print("  WithAssign body runs\n");
        t_ = v;                               // ...then overwritten
    }
};

int main() {
    fmt::print("initializer list:\n");
    WithList a(7);
    fmt::print("assignment in the body:\n");
    WithAssign b(7);
}
```

</CppRun>

Output:

```text
initializer list:
  Tracer: built with 7
  WithList body runs
assignment in the body:
  Tracer: default-constructed (empty)
  WithAssign body runs
  Tracer: assigned 7
```

### 2. Passing multiple constructor arguments

Parentheses in the initializer list forward any number of arguments straight to each member's constructor.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

struct Demo {
    std::string line_;
    std::vector<int> zeros_;
    int count_;

    // () can pass SEVERAL arguments, exactly like calling a constructor
    Demo() : line_(5, '-'), zeros_(3, 0), count_(42) {}
};

int main() {
    Demo d;
    fmt::print("line_  = \"{}\"\n", d.line_);
    fmt::print("zeros_ = {} elements\n", d.zeros_.size());
    fmt::print("count_ = {}\n", d.count_);
}
```

</CppRun>

Output:

```text
line_  = "-----"
zeros_ = 3 elements
count_ = 42
```

### 3. Initializing `const` and non-default-constructible members

`Engine` has no default constructor and `wheels_` is `const`, so both *must* be initialized in the `:` list.

<CppRun>

```cpp
#include <fmt/core.h>
struct Engine {
    explicit Engine(int horsepower) : hp_(horsepower) {}
    int hp_;
};
struct Car {
    Engine engine_;
    const int wheels_;
    Car() : engine_(300), wheels_(4) {}   // built correctly, once
};
int main() {
    Car c;
    fmt::print("{} hp, {} wheels\n", c.engine_.hp_, c.wheels_);
}
```

</CppRun>

Output:

```text
300 hp, 4 wheels
```

### 4. Moving a by-value `std::string` into a member

Take `std::string` by value and `std::move` it into `name_` so callers can either pass an lvalue (1 copy + 1 move) or `std::move` an rvalue (0 copies, 2 moves).

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <utility>

class Person {
public:
    // name is a by-value parameter: our own private copy, so we may steal from it
    Person(std::string name, int age) : name_(std::move(name)), age_(age) {
        fmt::print("  inside the constructor: parameter name = \"{}\" (stolen), age = {}\n",
                   name, age);
    }

    const std::string& name() const { return name_; }   // getters: read-only access
    int age() const { return age_; }

private:
    std::string name_;   // trailing underscore: only a convention, marks "this is a member"
    int age_;
};

int main() {
    std::string who = "Kenura Ransana, a name long enough to live on the heap";

    fmt::print("passing a copy of who:\n");
    Person a(who, 20);                       // `who` is copied into the parameter
    fmt::print("  who is still \"{}...\"\n", who.substr(0, 6));

    fmt::print("passing who with std::move:\n");
    Person b(std::move(who), 21);            // `who` is moved into the parameter
    fmt::print("  who is now \"{}\" (size {})\n", who, who.size());

    fmt::print("{} is {}\n", b.name().substr(0, 6), b.age());
}
```

</CppRun>

Output:

```text
passing a copy of who:
  inside the constructor: parameter name = "" (stolen), age = 20
  who is still "Kenura..."
passing who with std::move:
  inside the constructor: parameter name = "" (stolen), age = 21
  who is now "" (size 0)
Kenura is 21
```

### 5. Combining class defaults with initializer lists

Keep shared defaults (`retries_ = 3`) in the class body and override them in the `:` list only when a constructor receives a different value.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <utility>

class Server {
public:
    Server(std::string host, int port) : host_(std::move(host)), port_(port) {}

    // a second constructor can override a default from the class
    Server(std::string host, int port, int retries)
        : host_(std::move(host)), port_(port), retries_(retries) {}

    void print() const {
        fmt::print("{}:{} retries={} running={}\n", host_, port_, retries_, running_);
    }

private:
    std::string host_;
    int port_;
    int retries_ = 3;        // default written once, in the class
    bool running_ = false;
};

int main() {
    Server a("localhost", 8080);        // keeps retries_ = 3
    Server b("db.local", 5432, 10);     // the list wins over the default
    a.print();
    b.print();
}
```

</CppRun>

Output:

```text
localhost:8080 retries=3 running=false
db.local:5432 retries=10 running=false
```

---

## Notes & gotchas

- **Declaration order always wins:** Members are always initialized in the order they are declared in the class, *not* the order written in the `:` list. Compile with `-Wall -Wextra` so `-Wreorder` catches mismatches.
- **Watch out for self-initialization typos:** Writing `Person(int age) : age_(age_) {}` compiles with uninitialized garbage unless you heed `-Winit-self` and `-Wuninitialized`. Using a trailing `_` on member names makes the mistake easier to spot.
- **Compared to JS/PHP:** PHP 8 constructor property promotion (`public function __construct(private UserRepository $users)`) achieves a similar dependency-injection style, though PHP still creates the object first and assigns properties afterward.

---

## See also

- [Constructors](/languages/cpp/basics/classes/03-constructors) — delegating constructors, `explicit`, `= default`, and `= delete`
- [Copy, move and the rule of zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — how `std::move` works under the hood
- [Declarations and initialization](/languages/cpp/basics/control-flow/02-declarations-and-initialization) — `{}`, `()`, and `=` initialization rules across C++

## Official reference

- [cppreference: Constructors and member initializer lists](https://en.cppreference.com/w/cpp/language/constructor)
- [cppreference: Default member initializer](https://en.cppreference.com/w/cpp/language/data_members#Member_initialization)
- [C++ Core Guidelines: C.48, prefer default member initializers for constant initializers](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c48-prefer-default-member-initializers-to-member-initializers-in-constructors-for-constant-initializers)
- [C++ Core Guidelines: C.49, prefer initialization to assignment in constructors](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c49-prefer-initialization-to-assignment-in-constructors)
- [PHP: Constructor promotion](https://www.php.net/manual/en/language.oop5.decon.php#language.oop5.decon.constructor.promotion)
