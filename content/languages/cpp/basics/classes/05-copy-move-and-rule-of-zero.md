---
title: "Copy, move and the rule of zero"
date: 2026-11-09
description: "Watch copies and moves happen with a tracing class, then learn why the best rule is to write none of them."
tags: [cpp, class, move]
lang: cpp
topic: fundamentals
---

# Copy, move and the rule of zero

C++ objects can be **copied** (creating an independent duplicate) or **moved** (transferring ownership from a temporary or expiring object). While it helps to understand all five special member functions, the best practice in modern C++ is the **Rule of Zero**: compose self-managing members so you write none of them yourself.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>T</i>( const <i>T</i>&amp; <i>other</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>&amp; operator=( const <i>T</i>&amp; <i>other</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>( <i>T</i>&amp;&amp; <i>other</i> ) noexcept;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i>&amp; operator=( <i>T</i>&amp;&amp; <i>other</i> ) noexcept;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **Copy constructor** *(1)* — initializes a new object as an independent duplicate of `other`.
- **Copy assignment** *(2)* — replaces an existing object's contents with a copy of `other` and returns `*this`.
- **Move constructor** *(3)* — steals resources from an rvalue `other`, leaving `other` in a valid, destructible state.
- **Move assignment** *(4)* — releases current resources, steals from `other`, and returns `*this`.

---

## Explanation

1. **Copy vs. move:** `Tracer b = a;` duplicates `a` and leaves it untouched. `Tracer c = std::move(a);` casts `a` to an rvalue reference, inviting the move constructor to steal `a`'s internals.
2. **Pass by `const&` to avoid copies:** Passing by value invokes the copy constructor on every call; passing by `const T&` binds directly with zero copies.
3. **Guaranteed copy elision** <span class="std-badge">since C++17</span>: Returning a prvalue like `return Tracer("temp");` constructs the object directly in the caller's storage — neither copy nor move runs.
4. **Rule of Zero vs. Rule of Five:** If your class only holds RAII members (`std::string`, `std::vector`, `std::unique_ptr`), write **no** destructor, copy, or move operations (**Rule of Zero**). Only classes directly owning a raw resource need to define or delete all five (**Rule of Five**).

---

## Examples

### 1. Tracing every copy, move, and elision

Run a `Tracer` class that logs every constructor, assignment, and destructor call so you can see exactly when copies and moves happen.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <utility>

struct Tracer {
    std::string name;
    Tracer(std::string n) : name(std::move(n)) { fmt::print("  ctor {}\n", name); }
    Tracer(const Tracer& o) : name(o.name + "-copy") { fmt::print("  COPY of {}\n", o.name); }
    Tracer(Tracer&& o) noexcept : name(std::move(o.name)) { fmt::print("  move (was {})\n", name); }
    Tracer& operator=(const Tracer& o) { name = o.name + "-assigned"; fmt::print("  copy-assign\n"); return *this; }
    Tracer& operator=(Tracer&& o) noexcept { name = std::move(o.name); fmt::print("  move-assign\n"); return *this; }
    ~Tracer() { fmt::print("  dtor {}\n", name); }
};

Tracer make() { return Tracer("temp"); }   // returned directly: no copy, no move

void by_value(Tracer t) { fmt::print("  in by_value\n"); }
void by_ref(const Tracer& t) { fmt::print("  in by_ref\n"); }

int main() {
    fmt::print("create a:\n");
    Tracer a("a");

    fmt::print("copy:\n");
    Tracer b = a;

    fmt::print("move:\n");
    Tracer c = std::move(a);     // a is now an empty shell

    fmt::print("pass by value:\n");
    by_value(b);

    fmt::print("pass by reference:\n");
    by_ref(b);

    fmt::print("from a function:\n");
    Tracer d = make();

    fmt::print("end of main\n");
}
```

</CppRun>

Output:

```text
create a:
  ctor a
copy:
  COPY of a
move:
  move (was a)
pass by value:
  COPY of a-copy
  in by_value
  dtor a-copy-copy
pass by reference:
  in by_ref
from a function:
  ctor temp
end of main
  dtor temp
  dtor a
  dtor a-copy
  dtor 
```

### 2. The Rule of Zero in practice

`Playlist` writes no destructor, copy, or move operations — `std::string` and `std::vector` give it deep copy and fast move for free.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

// Rule of zero: let std::string and std::vector do the work.
// No destructor, no copy, no move written, and all of them just work.
class Playlist {
public:
    Playlist(std::string name) : name_(std::move(name)) {}
    void add(std::string song) { songs_.push_back(std::move(song)); }
    void print() const {
        fmt::print("{}: {} songs, first = {}\n", name_, songs_.size(),
                   songs_.empty() ? "-" : songs_.front());
    }
private:
    std::string name_;
    std::vector<std::string> songs_;
};

int main() {
    Playlist a("Road trip");
    a.add("Song A");
    a.add("Song B");

    Playlist b = a;                 // deep copy for free
    b.add("Song C");
    Playlist c = std::move(a);      // cheap move for free

    b.print();
    c.print();
}
```

</CppRun>

Output:

```text
Road trip: 3 songs, first = Song A
Road trip: 2 songs, first = Song A
```

---

## Notes & gotchas

- **Mark move operations `noexcept`:** `std::vector` only moves elements during reallocation if the move constructor is `noexcept`; otherwise it falls back to copying to preserve the strong exception guarantee.
- **`std::move` does not move anything:** It is just a cast to `T&&` signaling "you may steal from this object." The actual transfer happens in the move constructor or move assignment operator.
- **Declaring a destructor suppresses generated moves:** Writing even an empty `~MyClass() {}` stops the compiler from auto-generating move operations, silently turning moves into copies.

---

## See also

- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — managing raw resources safely
- [Move semantics](/languages/cpp/modern-cpp/17-move-semantics) — rvalue references, forwarding, and value categories in depth
- [Class pitfalls](/languages/cpp/basics/classes/08-pitfalls) — accidental copies, slicing, and rule-of-five mistakes

## Official reference

- [cppreference: Copy constructors](https://en.cppreference.com/w/cpp/language/copy_constructor)
- [cppreference: Move constructors](https://en.cppreference.com/w/cpp/language/move_constructor)
- [cppreference: The rule of three/five/zero](https://en.cppreference.com/w/cpp/language/rule_of_three)
- [C++ Core Guidelines: C.20, if you can avoid defining default operations, do](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c20-if-you-can-avoid-defining-any-default-operations-do)
