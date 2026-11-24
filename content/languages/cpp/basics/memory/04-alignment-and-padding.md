---
title: "Alignment and padding"
date: 2026-11-24
description: "Why structs are often larger than the sum of their fields — exploring sizeof, alignof, member ordering, and alignas."
tags: [cpp, basics, memory, alignment, padding]
lang: cpp
topic: fundamentals
---

# Alignment and padding

A `struct` holding a 1-byte `char` and a 4-byte `int` is almost never 5 bytes — on modern machines it is **8 bytes**. That extra space comes from **alignment** and **padding**, and understanding how the compiler lays out fields lets you shrink structs and improve cache locality for free.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>sizeof(<i>type</i>)   /   alignof(<i>type</i>)</code>
    <span class="syntax-num">(1) <span class="std-badge">alignof since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>offsetof(<i>Type</i>, <i>member</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>struct alignas(<i>N</i>) <i>Name</i> { ... };</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`sizeof(type)` / `alignof(type)`** *(1)* — compile-time operators returning a type's size and alignment requirement in bytes (`std::size_t`).
- **`offsetof(Type, member)`** *(2)* — macro in `<cstddef>` giving the byte offset of `member` inside a standard-layout `Type`.
- **`alignas(N)`** *(3)* — specifier requesting a stricter alignment of `N` bytes (a power of two at least as large as the natural alignment).

---

## Explanation

1. **Every type has an alignment requirement:** CPUs load word-sized chunks efficiently only at aligned addresses, so an object's memory address must be a multiple of `alignof(T)`.
2. **Members stay in declaration order:** The compiler cannot reorder fields inside a `struct`. Whenever the next member wouldn't land on a multiple of its alignment, the compiler inserts invisible **padding** bytes.
3. **Tail padding keeps arrays aligned:** The struct's overall alignment is the maximum alignment of its members, and `sizeof(S)` is rounded up to a multiple of `alignof(S)` so consecutive elements in an array `S[N]` stay aligned.
4. **Order largest-to-smallest:** Listing members from largest alignment to smallest minimizes internal padding with zero runtime cost. Use `alignas` when you intentionally want *stricter* alignment (such as 64-byte cache-line isolation or SIMD buffers).

---

## Examples

### 1. Inspecting size and alignment with `sizeof` and `alignof`

For built-in scalar types, natural alignment typically matches the type's size.

<CppRun>

```cpp
#include <cstdint>
#include <iostream>

int main() {
    std::cout << "char:   sizeof = " << sizeof(char)   << ", alignof = " << alignof(char)   << '\n';
    std::cout << "int16:  sizeof = " << sizeof(std::int16_t) << ", alignof = " << alignof(std::int16_t) << '\n';
    std::cout << "int32:  sizeof = " << sizeof(std::int32_t) << ", alignof = " << alignof(std::int32_t) << '\n';
    std::cout << "double: sizeof = " << sizeof(double) << ", alignof = " << alignof(double) << '\n';
}
```

</CppRun>

Output:

```text
char:   sizeof = 1, alignof = 1
int16:  sizeof = 2, alignof = 2
int32:  sizeof = 4, alignof = 4
double: sizeof = 8, alignof = 8
```

### 2. How the compiler inserts padding

`offsetof` reveals the gaps inserted before aligned members and at the tail of the struct.

<CppRun>

```cpp
#include <cstddef>
#include <cstdint>
#include <iostream>

struct Padded {
    char a;         // offset 0 (1 byte) + 3 bytes padding
    std::int32_t b; // offset 4 (4 bytes)
    char c;         // offset 8 (1 byte) + 3 bytes tail padding
};

int main() {
    std::cout << "offsetof(a) = " << offsetof(Padded, a) << '\n';
    std::cout << "offsetof(b) = " << offsetof(Padded, b) << '\n';
    std::cout << "offsetof(c) = " << offsetof(Padded, c) << '\n';
    std::cout << "sizeof(Padded)  = " << sizeof(Padded)  << '\n';
    std::cout << "alignof(Padded) = " << alignof(Padded) << '\n';
}
```

</CppRun>

Output:

```text
offsetof(a) = 0
offsetof(b) = 4
offsetof(c) = 8
sizeof(Padded)  = 12
alignof(Padded) = 4
```

### 3. Shrinking structs by reordering members

Declaring the exact same four fields from largest alignment to smallest cuts the struct size by 33%.

<CppRun>

```cpp
#include <cstdint>
#include <iostream>

struct LooseOrder {
    char flag;       // 1 + 7 padding
    double price;    // 8
    char side;       // 1 + 3 padding
    std::int32_t qty;// 4
};

struct TightOrder {
    double price;    // 8
    std::int32_t qty;// 4
    char flag;       // 1
    char side;       // 1 + 2 tail padding
};

int main() {
    std::cout << "LooseOrder: sizeof = " << sizeof(LooseOrder) << '\n';
    std::cout << "TightOrder: sizeof = " << sizeof(TightOrder) << '\n';
}
```

</CppRun>

Output:

```text
LooseOrder: sizeof = 24
TightOrder: sizeof = 16
```

### 4. Requesting stricter alignment with `alignas`

`alignas(64)` places each counter on its own 64-byte cache line to prevent false sharing across CPU cores.

<CppRun>

```cpp
#include <cstdint>
#include <iostream>

struct alignas(64) CacheLineCounter {
    std::int64_t count = 0;
};

int main() {
    CacheLineCounter c;
    auto addr = reinterpret_cast<std::uintptr_t>(&c);

    std::cout << "alignof(CacheLineCounter) = " << alignof(CacheLineCounter) << '\n';
    std::cout << "sizeof(CacheLineCounter)  = " << sizeof(CacheLineCounter)  << '\n';
    std::cout << "address is 64-byte aligned? " << (addr % 64 == 0 ? "yes" : "no") << '\n';
}
```

</CppRun>

Output:

```text
alignof(CacheLineCounter) = 64
sizeof(CacheLineCounter)  = 64
address is 64-byte aligned? yes
```

---

## Notes & gotchas

- **`alignas` can only increase alignment:** Specifying a smaller value than the type's natural alignment is a compile error; `alignas` never packs or under-aligns a type.
- **Padding bytes are unspecified:** Never compare structs with `std::memcmp` — two structs with identical field values can hold different garbage bits in their padding bytes.
- **Over-aligned `new` support** <span class="std-badge">since C++17</span>: Since C++17, `new` automatically respects alignments larger than `alignof(std::max_align_t)` (such as `alignas(64)`).

---

## See also

- [Structs](/languages/cpp/basics/classes/01-structs) — defining aggregate data types in C++
- [Allocators and arenas](/languages/cpp/basics/memory/05-allocators-and-arenas) — aligned bump allocation in custom arenas
- [Stack vs. heap](/languages/cpp/basics/memory/01-stack-vs-heap) — where objects live in memory

## Official reference

- [cppreference: `sizeof` operator](https://en.cppreference.com/w/cpp/language/sizeof)
- [cppreference: `alignof` operator](https://en.cppreference.com/w/cpp/language/alignof)
- [cppreference: `alignas` specifier](https://en.cppreference.com/w/cpp/language/alignas)
- [cppreference: `offsetof`](https://en.cppreference.com/w/cpp/types/offsetof)
- [cppreference: Object alignment](https://en.cppreference.com/w/cpp/language/object#Alignment)
