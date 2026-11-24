---
title: "Pitfalls"
date: 2026-11-09
description: "Getters that break encapsulation, dangling references to temporaries, and a checklist of other class mistakes worth avoiding."
tags: [cpp, class]
lang: cpp
topic: fundamentals
---

# Pitfalls

Classes exist to protect invariants and manage lifetimes cleanly, yet a handful of subtle C++ habits can quietly undo both. Here are the two most common getter traps — leaking mutable references and dangling references to temporaries — plus a quick checklist of other class bugs to watch for.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>const <i>T</i>&amp; <i>getter</i>() const { return <i>member_</i>; }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>T</i> <i>copy</i> = <i>TempObj</i>().<i>getter</i>();</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>Obj</i> <i>owner</i>{...}; const <i>T</i>&amp; <i>ref</i> = <i>owner</i>.<i>getter</i>();</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Read-only `const&` getter** *(1)* — avoids copying a member while preventing callers from mutating private state directly.
- **Copy out of a temporary** *(2)* — safe when calling a `const&` getter on a temporary object that dies at the semicolon.
- **Bind `const&` only to a named owner** *(3)* — keeps the owning object alive for as long as `ref` is in use.

---

## Explanation

1. **Non-const reference getters break encapsulation:** Returning `std::vector<int>&` hands callers direct write access to private members, letting them bypass validation rules like `add_grade()`.
2. **Temporaries die at the semicolon:** Writing `const std::string& bad = Student("Temp").name();` binds `bad` to a member of a temporary `Student` that is destroyed immediately at `;`, creating a dangling reference (undefined behavior).
3. **Keep a safe lifetime or copy by value:** Either store the result by value (`std::string copied = ...;`) or bind the owning object to a named local variable first (`Student s("Ana");`).

---

## Examples

### 1. Non-const getters break your invariants

Because `grades_unsafe()` returns a mutable reference, external code pushes `-1000` straight past `add_grade()` and corrupts the average.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <vector>

class Student {
public:
    Student(std::string name) : name_(std::move(name)) {}

    // Safe: read-only access without copying
    const std::string& name() const { return name_; }

    void add_grade(int g) {
        if (g >= 0 && g <= 100) grades_.push_back(g);
    }

    // Unsafe: exposes internal vector directly to callers
    std::vector<int>& grades_unsafe() { return grades_; }

    double average() const {
        if (grades_.empty()) return 0;
        int sum = 0;
        for (int g : grades_) sum += g;
        return static_cast<double>(sum) / grades_.size();
    }

private:
    std::string name_;
    std::vector<int> grades_;
};

int main() {
    Student s("Ana");
    s.add_grade(80);
    s.add_grade(90);
    fmt::print("{}: {}\n", s.name(), s.average());

    // Bypasses the 0..100 check in add_grade()
    s.grades_unsafe().push_back(-1000);
    fmt::print("{}: {}\n", s.name(), s.average());
}
```

</CppRun>

Output:

```text
Ana: 85
Ana: -276.6666666666667
```

### 2. Avoiding dangling references to temporaries

Never bind `const std::string& bad = Student("Temp").name();`. Copy the returned value or keep the `Student` alive in a named variable first.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

class Student {
public:
    Student(std::string name) : name_(std::move(name)) {}
    const std::string& name() const { return name_; }

private:
    std::string name_;
};

int main() {
    // Safe option 1: copy the string out of the temporary
    std::string copied = Student("Temp").name();

    // Safe option 2: keep the Student alive while you hold a reference
    Student s("Ana");
    const std::string& ref = s.name();

    fmt::print("copied: {}, ref: {}\n", copied, ref);
}
```

</CppRun>

Output:

```text
copied: Temp, ref: Ana
```

---

## Notes & gotchas

- **Enable compiler warnings (`-Wall -Wextra -Wdangling-reference`):** Modern GCC and Clang catch many dangling references, initializer-order bugs (`-Wreorder`), and hidden virtual overloads at compile time.
- **Quick encapsulation & lifetime checklist:**
  - Make fields with invariants `private`, mark read-only methods `const`, and mark single-argument constructors `explicit`.
  - Give polymorphic base classes a `virtual` destructor, put `override` on derived methods, and pass polymorphic types by reference or pointer (never by value) to avoid slicing.
  - Prefer the Rule of Zero (`std::string`, `std::vector`, `std::unique_ptr`) over hand-writing the Rule of Five, and don't read from an object after `std::move` without reassigning it first.

---

## See also

- [Classes: private data and invariants](/languages/cpp/basics/classes/02-classes-and-access) — protecting state with `private` and `const`
- [Inheritance and virtual functions](/languages/cpp/basics/classes/07-inheritance-and-virtual) — `override`, virtual destructors, and slicing
- [Pointers and lifetimes](/languages/cpp/basics/memory/02-pointers-and-lifetimes) — dangling pointers, dangling references, and object lifetime rules

## Official reference

- [C++ Core Guidelines: Classes and class hierarchies](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c-classes-and-class-hierarchies)
