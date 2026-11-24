---
title: "Move semantics and std::move"
date: 2026-11-24
description: "How C++11 move semantics steal heap pointers in O(1) instead of deep-copying megabytes — and why std::move doesn't actually move anything."
tags: [cpp, modern-cpp, move-semantics, performance]
lang: cpp
topic: modern-cpp
---

# Move semantics and `std::move`

**Move semantics** let C++ transfer ownership of heap memory from one object to another in `O(1)` time by stealing its internal pointer instead of allocating and deep-copying every element. It eliminates both expensive unnecessary copies and C-style output pointers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>ClassName</i>( <i>ClassName</i>&amp;&amp; <i>other</i> ) noexcept;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ClassName</i>&amp; operator=( <i>ClassName</i>&amp;&amp; <i>other</i> ) noexcept;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>auto <i>dst</i> = std::move( <i>src</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Move constructor** *(1)* — takes an rvalue reference (`T&&`), steals `other`'s resources, and resets `other` to a safe empty state (e.g. `nullptr`).
- **Move assignment operator** *(2)* — releases the target's existing resource, steals `other`'s resource, and leaves `other` safe to destroy.
- **`std::move(src)`** *(3)* — a compile-time cast (`static_cast<T&&>(src)`) that marks an lvalue as movable so overload resolution selects the move constructor or move assignment operator.

---

## Explanation

Before C++11, passing around or returning large heap-backed objects meant choosing between an expensive deep copy (`malloc` + `memcpy`) or clumsy C-style output pointers (`void get_data(int** out, size_t* n)`).

Move semantics replace deep copies with pointer steals:

```text
Copy (std::vector<int> b = a):
  [ a ] ──► [ 40 MB of data ]
  [ b ] ──► [ 40 MB DUPLICATE ]   (new allocation + element-by-element copy)

Move (std::vector<int> b = std::move(a)):
  [ a ] (nullptr)                 (empty, safe to destroy)
  [ b ] ──► [ 40 MB of data ]     (pointer stolen in O(1), 0 allocations)
```

Crucially, **`std::move` does not move any data at runtime**. It is purely a cast telling the compiler: *"I'm done with `src` — you have permission to call the move constructor and steal its internals."*

---

## Examples

### 1. Copy vs move: stealing a heap pointer

A move constructor (`IntBuffer(IntBuffer&& other) noexcept`) copies the raw pointer and nulls out the source so the source's destructor won't double-free. Watch the allocation and pointer-steal counters when we copy vs move:

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>
#include <utility>

static int heap_allocations = 0;
static int pointer_steals = 0;

struct IntBuffer {
    std::size_t size;
    int* data;

    explicit IntBuffer(std::size_t n) : size(n), data(new int[n]) {
        ++heap_allocations;
        for (std::size_t i = 0; i < size; ++i) data[i] = static_cast<int>(i + 1);
    }

    ~IntBuffer() {
        delete[] data; // Safe even when data == nullptr
    }

    // Copy constructor: allocates new memory and copies every element
    IntBuffer(const IntBuffer& other) : size(other.size), data(new int[other.size]) {
        ++heap_allocations;
        for (std::size_t i = 0; i < size; ++i) data[i] = other.data[i];
    }

    // Move constructor: steals the pointer in O(1), zero allocations
    IntBuffer(IntBuffer&& other) noexcept : size(other.size), data(other.data) {
        ++pointer_steals;
        other.data = nullptr;
        other.size = 0;
    }
};

int main() {
    IntBuffer original(1000);
    fmt::print("init -> allocs = {}, steals = {}\n", heap_allocations, pointer_steals);

    IntBuffer copied = original; // Deep copy
    fmt::print("copy -> allocs = {}, steals = {}\n", heap_allocations, pointer_steals);

    int* original_ptr = original.data;
    IntBuffer moved = std::move(original); // Pointer steal
    fmt::print("move -> allocs = {}, steals = {}\n", heap_allocations, pointer_steals);

    fmt::print("moved owns original buffer? {}\n", moved.data == original_ptr);
    fmt::print("original emptied? data == nullptr: {}, size = {}\n",
               original.data == nullptr, original.size);
}
```

</CppRun>

Output:

```text
init -> allocs = 1, steals = 0
copy -> allocs = 2, steals = 0
move -> allocs = 2, steals = 1
moved owns original buffer? true
original emptied? data == nullptr: true, size = 0
```

### 2. Move-only types (`std::unique_ptr`)

Some resources — unique heap allocations, open files, network sockets — should never be copied. `std::unique_ptr` deletes its copy constructor, so ownership can only be transferred explicitly with `std::move`:

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>
#include <utility>

int main() {
    auto p1 = std::make_unique<int>(999);
    // auto p2 = p1; // Compile error: unique_ptr cannot be copied

    auto p2 = std::move(p1); // Transfers ownership to p2

    fmt::print("p1 is null? {}\n", p1 == nullptr);
    fmt::print("*p2 = {}\n", *p2);
}
```

</CppRun>

Output:

```text
p1 is null? true
*p2 = 999
```

### 3. Moving standard containers in `O(1)`

Standard containers (`std::vector`, `std::string`, `std::map`) already implement move semantics. Moving a `std::vector` hands over its internal heap pointer directly without touching any of the elements:

<CppRun>

```cpp
#include <fmt/core.h>
#include <utility>
#include <vector>

int main() {
    std::vector<int> src = {10, 20, 30, 40, 50};
    int* old_buffer = src.data();

    std::vector<int> dst = std::move(src);

    fmt::print("same backing buffer? {}\n", dst.data() == old_buffer);
    fmt::print("src.size() = {}, dst.size() = {}\n", src.size(), dst.size());
    fmt::print("dst[0] = {}, dst[4] = {}\n", dst[0], dst[4]);
}
```

</CppRun>

Output:

```text
same backing buffer? true
src.size() = 0, dst.size() = 5
dst[0] = 10, dst[4] = 50
```

---

## Notes & gotchas

- **Never rely on a moved-from object's value:** A moved-from object is guaranteed to be valid to destroy or reassign, but its contents are otherwise unspecified (typically empty or `nullptr`).
- **Mark move constructors `noexcept`:** Containers like `std::vector` will fall back to *copying* elements during reallocation unless your type's move constructor is `noexcept` (to preserve the strong exception guarantee).
- **Moving a `const` object silently copies:** Calling `std::move(c)` on a `const T` produces `const T&&`, which cannot bind to `T&&` — so overload resolution silently calls the copy constructor instead.
- **Don't `return std::move(local);`:** Returning a local variable by value already triggers NRVO (copy elision) or an implicit move; wrapping it in `std::move` actually *blocks* copy elision.

---

## See also

- [Copy, move, and Rule of Zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — when the compiler generates moves for you automatically
- [Smart pointers and RAII](/languages/cpp/modern-cpp/12-smart-pointers-and-raii) — move-only ownership with `std::unique_ptr`
- [Database engine ownership pattern](/languages/cpp/modern-cpp/16-db-engine-ownership) — transferring ownership across API boundaries

## Official reference

- [cppreference: `std::move`](https://en.cppreference.com/w/cpp/utility/move)
- [cppreference: Move constructors](https://en.cppreference.com/w/cpp/language/move_constructor)
- [cppreference: `std::unique_ptr`](https://en.cppreference.com/w/cpp/memory/unique_ptr)
