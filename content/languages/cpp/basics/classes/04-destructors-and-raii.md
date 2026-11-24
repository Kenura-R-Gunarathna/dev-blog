---
title: "Destructors and RAII"
date: 2026-11-09
description: "When destructors run, in what order, and how RAII ties a resource's lifetime to an object so cleanup can't be forgotten."
tags: [cpp, class, raii]
lang: cpp
topic: fundamentals
---

# Destructors and RAII

A destructor runs automatically when an object's lifetime ends, destroying objects in the **reverse** order they were created. Pairing a constructor that acquires a resource with a destructor that releases it is **RAII** (*Resource Acquisition Is Initialization*) — C++'s core pattern for leak-free cleanup across normal returns and exceptions alike.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>~<i>ClassName</i>() { <i>cleanup</i> }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>~<i>ClassName</i>() = default;</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>virtual ~<i>ClassName</i>() = default;</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`~ClassName()`** *(1)* — takes no parameters, has no return type, and cannot be overloaded. Runs automatically when an object goes out of scope or is deleted.
- **`= default`** *(2)* — uses the compiler-generated destructor, which destroys every member and base class in reverse order.
- **`virtual ~ClassName()`** *(3)* — required on polymorphic base classes so deleting through a base pointer invokes the derived destructor.

---

## Explanation

1. **Deterministic lifetime (LIFO):** Local variables are destroyed at the closing `}` of their scope in exact reverse order of construction.
2. **RAII ties resources to scope:** Acquire a resource (file handle, mutex lock, socket, heap buffer) in the constructor and release it in the destructor.
3. **Automatic cleanup on exceptions:** When an exception unwinds the stack, C++ runs the destructor of every already-constructed local object on the way out — no manual `close()` or `finally` block needed.
4. **Prefer standard RAII types:** Reach for `std::string`, `std::vector`, `std::unique_ptr`, `std::lock_guard`, and `std::ifstream` instead of writing raw resource wrappers by hand.

---

## Examples

### 1. Reverse destruction order across nested scopes

Watch `a`, `b`, `c`, and `d` get created and destroyed as each scope ends.

<CppRun>

```cpp
#include <fmt/core.h>

struct T {
    explicit T(int id) : id(id) { fmt::print("create {}\n", id); }
    ~T() { fmt::print("destroy {}\n", id); }
    int id;
};

int main() {
    T a(1);
    T b(2);
    {
        T c(3);
    }                  // c dies here
    T d(4);
    fmt::print("end of main\n");
}                      // d, b, a: reverse order of creation
```

</CppRun>

Output:

```text
create 1
create 2
create 3
destroy 3
create 4
end of main
destroy 4
destroy 2
destroy 1
```

### 2. RAII file wrapper surviving an exception

`File` opens the `FILE*` in its constructor and closes it in `~File()`, guaranteeing cleanup even when `work()` throws mid-function.

<CppRun>

```cpp
#include <cstdio>
#include <fmt/core.h>
#include <stdexcept>

// RAII: the constructor acquires, the destructor releases. No manual close().
class File {
public:
    File(const char* path, const char* mode) : f_(std::fopen(path, mode)) {
        if (!f_) throw std::runtime_error("cannot open file");
        fmt::print("  opened {}\n", path);
    }
    ~File() {
        std::fclose(f_);
        fmt::print("  closed\n");
    }
    File(const File&) = delete;              // two owners would close it twice
    File& operator=(const File&) = delete;

    void write(const char* text) { std::fputs(text, f_); }

private:
    std::FILE* f_;
};

void work(bool fail) {
    File f("rai.txt", "w");
    f.write("hello\n");
    if (fail) throw std::runtime_error("something went wrong");
    fmt::print("  work finished normally\n");
}   // f is closed here, no matter how we leave

int main() {
    fmt::print("normal:\n");
    work(false);

    fmt::print("with an exception:\n");
    try {
        work(true);
    } catch (const std::exception& e) {
        fmt::print("  caught: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
normal:
  opened rai.txt
  work finished normally
  closed
with an exception:
  opened rai.txt
  closed
  caught: something went wrong
```

---

## Notes & gotchas

- **Never let an exception escape a destructor:** Destructors are implicitly `noexcept` since C++11. If an exception leaves a destructor, the runtime immediately calls `std::terminate`.
- **Disable or implement copying on raw-resource wrappers:** Deleting copy constructor and copy assignment on `File` prevents two objects from closing the same `FILE*` twice (double-close).
- **Partially constructed objects don't run their own destructor:** If a constructor throws, C++ destroys every member that *already* finished constructing, but does not invoke the class's own `~ClassName()`.

---

## See also

- [Copy, move and the rule of zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — why composing RAII members eliminates manual destructors
- [Smart pointers](/languages/cpp/basics/memory/03-smart-pointers) — standard RAII wrappers for heap memory
- [noexcept and RAII exception safety](/languages/cpp/basics/exceptions/02-noexcept-and-raii-safety) — exception safety guarantees and stack unwinding

## Official reference

- [cppreference: Destructors](https://en.cppreference.com/w/cpp/language/destructor)
- [cppreference: RAII](https://en.cppreference.com/w/cpp/language/raii)
- [C++ Core Guidelines: E.6, use RAII to prevent leaks](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#e6-use-raii-to-prevent-leaks)
