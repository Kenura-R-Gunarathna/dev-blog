---
title: "Modules (C++20)"
date: 2026-11-24
description: "Replacing #include and header guards with C++20 modules: export module, import, global module fragments, partitions, and C++23 import std."
tags: [cpp, modern-cpp, modules]
lang: cpp
topic: modern-cpp
---

# Modules <span class="std-badge">since C++20</span>

For 40 years, C++ shared code with `#include` — a preprocessor copy-paste that re-parses the same headers hundreds of times and leaks every `#define` macro into every file that includes them.

**Modules** replace textual inclusion with a real module boundary: the compiler parses a module's interface **once**, saves a binary interface (BMI), and imports only the symbols you explicitly `export`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>export module <i>module-name</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>export <i>declaration</i></code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>import <i>module-name</i>;</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>import std;</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>export module <i>module-name</i>:<i>partition-name</i>;</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Primary module interface unit** — declares a named module (typically saved as `.cppm` or `.ixx`).
- **(2) `export`** — marks a function, class, namespace, or `{ ... }` block as part of the module's public API. Anything without `export` stays private to the module.
- **(3) `import`** — brings a module's exported declarations into the current file without macro leakage or include-order bugs.
- **(4) `import std;`** — imports the entire C++ standard library in one line (C++23).
- **(5) Module partition** — splits one large module into smaller internal or re-exported sub-files.

---

## 1. Your first module (interface + consumer)

Instead of splitting code into a `.hpp` header with `#pragma once` and a `.cpp` file, you write a single **module interface unit** (`math.cppm`) and `import` it from `main.cpp`.

**`math.cppm`** (module interface):

```cpp
export module math;

// Private helper — callers cannot see or call this
int square_internal(int x) {
    return x * x;
}

// Public API — visible to anyone who writes `import math;`
export int add(int a, int b) {
    return a + b;
}

export int sum_of_squares(int a, int b) {
    return square_internal(a) + square_internal(b);
}
```

**`main.cpp`** (consumer):

```cpp
import math;
#include <iostream>

int main() {
    std::cout << "add: " << add(3, 4) << '\n';
    std::cout << "sum_of_squares: " << sum_of_squares(3, 4) << '\n';
    // square_internal(3);  // compile error: not exported!
}
```

Output:

```text
add: 7
sum_of_squares: 25
```

> You can also export multiple items at once using a block: `export { int add(int, int); struct Vec2 { double x, y; }; }` or `export namespace math { ... }`.

---

## 2. Using legacy `#include` headers inside a module

Real projects still depend on C/C++ headers (`<vector>`, `<string>`, C libraries). Place `#include` directives in the **global module fragment** — between `module;` at the very top of the file and `export module ...;`.

```cpp
module;                // Start global module fragment
#include <string>
#include <vector>

export module greeter; // Start the actual module

export std::string greet_all(const std::vector<std::string>& names) {
    std::string out = "Hello";
    for (const auto& n : names) {
        out += ", " + n;
    }
    return out + "!";
}
```

Any macros defined inside `<string>` or `<vector>` stay trapped inside `greeter.cppm` and **never leak** into files that `import greeter;`.

---

## 3. Splitting a big module with partitions

When a module grows too large for one file, split it into **partitions** (`name:part`) and re-export them from the primary interface:

**`net_tcp.cppm`** (partition):

```cpp
export module net:tcp;

export struct TcpSocket {
    int port = 80;
};
```

**`net.cppm`** (primary interface):

```cpp
export module net;
export import :tcp;   // re-exports everything from net:tcp
```

Callers simply write `import net;` — they never need to know about `:tcp` internally.

---

## 4. `import std;` and building with CMake <span class="std-badge">since C++23</span>

In C++23, you can replace a dozen `#include` lines with a single `import std;`:

```cpp
import std;

int main() {
    std::vector<int> nums{1, 2, 3, 4};
    std::println("count = {}", nums.size());
}
```

To build C++20/23 modules cleanly today, use **CMake 3.28+** with **Ninja** and `FILE_SET CXX_MODULES`:

```cmake
cmake_minimum_required(VERSION 3.28)
project(modules_demo LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(app main.cpp)
target_sources(app
    PUBLIC FILE_SET CXX_MODULES FILES
        math.cppm
)
```

---

## Notes & gotchas

- **Macros are never exported.** By design, `#define` macros do not cross module boundaries. That eliminates a huge class of accidental name collisions (like Windows `min`/`max` macros breaking `std::min`).
- **Module names are not file paths.** `import my.app.math;` uses dots purely as a naming convention — it does *not* force a directory layout.
- **Tooling requires a modern build generator.** Because modules introduce compile-order dependencies between `.cppm` files, use **Ninja** (or MSBuild) with CMake 3.28+, Clang 17+, GCC 14+, or MSVC 19.34+.
- **Separate implementation units are optional.** If you want to hide implementation details in a `.cpp` file (like classic `.hpp`/`.cpp`), write `module math;` (without `export`) at the top of `math_impl.cpp` and define the exported functions there.

---

## See also

- [Declarations and initialization](/languages/cpp/basics/control-flow/02-declarations-and-initialization) — namespaces, scope, and linkage
- [`std::print` and `std::println`](./23-std-print) — pairs naturally with C++23 `import std;`

## Official reference

- [cppreference: Modules (since C++20)](https://cppreference.com/cpp/language/modules)
- [CMake docs: C++20 Modules (`FILE_SET CXX_MODULES`)](https://cmake.org/cmake/help/latest/manual/cmake-cxxmodules.7.html)
