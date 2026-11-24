---
title: "Inheritance and virtual functions"
date: 2026-11-09
description: "Abstract base classes, override, virtual destructors, calling the right function through a base pointer, and slicing."
tags: [cpp, class, inheritance]
lang: cpp
topic: fundamentals
---

# Inheritance and virtual functions

Inheritance lets different derived classes share a common base interface, while `virtual` functions dispatch to the derived class's implementation **at run time** through a base pointer or reference. Always give polymorphic base classes a `virtual` destructor and mark every overriding function `override`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>class <i>Derived</i> : public <i>Base</i> { ... };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>virtual <i>ret</i> <i>func</i>( <i>params</i> ) const = 0;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>ret</i> <i>func</i>( <i>params</i> ) const override { <i>body</i> }</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>virtual ~<i>Base</i>() = default;</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`public Base`** *(1)* — derives `Derived` from `Base` while keeping `Base`'s public interface public ("is-a" relationship).
- **Pure virtual (`= 0`)** *(2)* — declares an interface method with no implementation, making the base class **abstract** (cannot be instantiated directly) and requiring derived classes to implement it.
- **`override`** *(3)* — asks the compiler to verify that this function actually overrides a `virtual` function in a base class.
- **Virtual destructor** *(4)* — ensures `delete` (or `std::unique_ptr<Base>`) invokes the derived class's destructor first.

---

## Explanation

1. **Dynamic dispatch:** Calling a `virtual` function through a `Base*`, `Base&`, or `std::unique_ptr<Base>` looks up the object's real runtime type and runs its overridden method.
2. **Avoid object slicing:** Polymorphism only works through pointers or references. Passing a `Derived` object **by value** into a `Base` parameter copies only the `Base` subobject and slices off the derived part.
3. **Always write `override`:** A tiny signature mismatch (such as forgetting `const`) silently creates a brand-new unrelated function instead of overriding the base method. `override` turns that silent bug into a compile error.
4. **Prefer composition over inheritance:** Use inheritance for "is-a" relationships that need runtime polymorphism. For "has-a" relationships (`Car` has an `Engine`), store a member variable instead.

---

## Examples

### 1. Abstract base class and runtime dispatch

Store different `Shape` subclasses in `std::vector<std::unique_ptr<Shape>>` and call virtual methods polymorphically.

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>
#include <string>
#include <vector>

class Shape {
public:
    virtual ~Shape() = default;                       // ALWAYS for a base class
    virtual double area() const = 0;                  // pure virtual: no body, must override
    virtual std::string name() const { return "shape"; }   // has a default
};

class Circle : public Shape {
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return 3.14159265 * r_ * r_; }
    std::string name() const override { return "circle"; }
private:
    double r_;
};

class Rect : public Shape {
public:
    Rect(double w, double h) : w_(w), h_(h) {}
    double area() const override { return w_ * h_; }
    // name() not overridden: uses Shape's "shape"
private:
    double w_, h_;
};

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Circle>(1.0));
    shapes.push_back(std::make_unique<Rect>(2.0, 3.0));

    for (const auto& s : shapes)                      // calls the right version at run time
        fmt::print("{}: {:.2f}\n", s->name(), s->area());

    // Shape s;   // error: Shape is abstract
}
```

</CppRun>

Output:

```text
circle: 3.14
shape: 6.00
```

### 2. Object slicing when passing by value

Compare passing `Dog` by `const Animal&` (polymorphic) versus by value `Animal` (sliced).

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>

struct Animal {
    std::string name = "animal";
    virtual std::string speak() const { return "..."; }
    virtual ~Animal() = default;
};

struct Dog : Animal {
    Dog() { name = "dog"; }
    std::string speak() const override { return "woof"; }
};

void by_value(Animal a)        { fmt::print("by value:     {} says {}\n", a.name, a.speak()); }
void by_ref(const Animal& a)   { fmt::print("by reference: {} says {}\n", a.name, a.speak()); }

int main() {
    Dog d;
    by_ref(d);
    by_value(d);    // slicing: only the Animal part is copied, the Dog part is gone
}
```

</CppRun>

Output:

```text
by reference: dog says woof
by value:     dog says ...
```

### 3. Why `override` prevents silent signature bugs

Without `override`, dropping `const` on `Derived::hello()` silently fails to override `Base::hello() const`.

<CppRun>

```cpp
#include <fmt/core.h>

struct Base {
    virtual void hello() const { fmt::print("Base\n"); }
    virtual ~Base() = default;
};

struct Derived : Base {
    // a typo in the signature (missing const) makes a NEW function instead of overriding
    void hello() { fmt::print("Derived\n"); }
};

int main() {
    Derived d;
    const Base& b = d;
    b.hello();    // prints Base, silently. Adding 'override' would be a compile error.
}
```

</CppRun>

Output:

```text
Base
```

---

## Notes & gotchas

- **Missing `virtual` destructor is UB:** Deleting a `Derived` object through a `Base*` when `~Base()` is non-virtual is undefined behavior. Make base destructors either `public` and `virtual`, or `protected` and non-virtual.
- **Default `class` inheritance is `private`:** Writing `class Derived : Base` inherits privately; always write `: public Base` when you want interface inheritance.
- **Don't call virtual functions in constructors or destructors:** During `Base`'s constructor/destructor, the dynamic type is `Base`, so virtual calls will *not* dispatch to `Derived`.

---

## See also

- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — object lifetimes and virtual destructors
- [Smart pointers](/languages/cpp/basics/memory/03-smart-pointers) — owning polymorphic objects safely with `std::unique_ptr`
- [Class pitfalls](/languages/cpp/basics/classes/08-pitfalls) — slicing, missing `override`, and other class bugs

## Official reference

- [cppreference: Virtual functions](https://en.cppreference.com/w/cpp/language/virtual)
- [cppreference: Abstract classes](https://en.cppreference.com/w/cpp/language/abstract_class)
- [C++ Core Guidelines: C.35, a base class destructor should be either public and virtual, or protected and non-virtual](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#c35-a-base-class-destructor-should-be-either-public-and-virtual-or-protected-and-non-virtual)
