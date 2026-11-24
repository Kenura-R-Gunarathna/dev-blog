---
title: "Allocators and arenas"
date: 2026-11-24
description: "Why frequent heap allocations slow programs down, how a bump/arena allocator works, and how to use std::pmr::monotonic_buffer_resource."
tags: [cpp, basics, memory, allocators, arena, pmr]
lang: cpp
topic: fundamentals
---

# Allocators and arenas

General-purpose heap allocation (`new` / `delete`) has to handle every possible pattern: tiny objects, huge arrays, random deallocation order, and multiple threads calling it at once. That flexibility is great, but it isn't free.

When you allocate lots of short-lived objects that all die together — like scratch data for a single HTTP request or one game frame — you can do much better with an **arena allocator** or C++17 **polymorphic memory resources** (`<memory_resource>`).

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::pmr::monotonic_buffer_resource arena{<i>buf</i>, <i>size</i>, <i>upstream</i>};</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>std::pmr::vector&lt;T&gt; v{&amp;arena};</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **`buf`, `size`** — optional initial buffer (often on the stack) used before touching the heap.
- **`upstream`** — fallback `std::pmr::memory_resource*` if the initial buffer fills up (defaults to `std::pmr::get_default_resource()`, or pass `std::pmr::null_memory_resource()` to forbid heap fallback).
- **`std::pmr::vector<T>`** — a standard `std::vector` using `std::pmr::polymorphic_allocator<T>` so any `pmr` resource can back it at runtime.

---

## 1. Why frequent heap allocations cost time

Every time you allocate on the default heap, the allocator has to:

1. Search its free lists for a block of the right size.
2. Update internal bookkeeping metadata (and often synchronize across threads).
3. Hand back memory that may be scattered far away from your previous allocation, hurting CPU cache locality.

Doing that occasionally is invisible. Doing it thousands of times inside a hot loop can easily dominate your runtime.

The **arena** (or **bump allocator**) insight is simple: grab one contiguous block of memory up front, hand out slices from it by bumping a single offset forward, and when the whole batch of work is done, **reset the offset to zero** in one step.

---

## 2. How a bump allocator works

Let's build a tiny, self-contained bump allocator so you can see how little machinery it actually needs. Each allocation aligns the current offset, returns a pointer into the buffer, and advances the offset.

<CppRun>

```cpp
#include <cstddef>
#include <iostream>

class BumpArena {
public:
    BumpArena(std::byte* buffer, std::size_t capacity)
        : buf_(buffer), cap_(capacity), offset_(0) {}

    void* allocate(std::size_t bytes, std::size_t align) {
        // Round offset up to the required alignment
        std::size_t aligned = (offset_ + align - 1) & ~(align - 1);
        if (aligned + bytes > cap_) {
            return nullptr; // out of space
        }
        offset_ = aligned + bytes;
        return buf_ + aligned;
    }

    void reset() { offset_ = 0; }
    std::size_t used() const { return offset_; }

private:
    std::byte* buf_;
    std::size_t cap_;
    std::size_t offset_;
};

int main() {
    alignas(64) std::byte storage[256];
    BumpArena arena{storage, sizeof(storage)};

    auto* a = static_cast<int*>(arena.allocate(sizeof(int), alignof(int)));
    *a = 42;

    auto* b = static_cast<double*>(arena.allocate(sizeof(double), alignof(double)));
    *b = 3.14;

    std::cout << "*a = " << *a << ", *b = " << *b << '\n';
    std::cout << "bytes used: " << arena.used() << '\n';

    arena.reset(); // frees everything at once in O(1)
    std::cout << "bytes used after reset: " << arena.used() << '\n';
}
```

</CppRun>

Output:

```text
*a = 42, *b = 3.14
bytes used: 16
bytes used after reset: 0
```

Notice `used()` is 16 bytes (4 bytes for `int`, 4 bytes of alignment padding, 8 bytes for `double`), and `reset()` reclaims everything in a single assignment.

---

## 3. Standard arenas with `std::pmr::monotonic_buffer_resource`

You don't have to roll your own arena to use one with standard containers. C++17 added `<memory_resource>`, which includes **`std::pmr::monotonic_buffer_resource`** — a ready-to-use bump allocator that plugs straight into `std::pmr::vector`, `std::pmr::string`, `std::pmr::unordered_map`, and more.

You hand it a stack buffer for the common case. If your containers ever need more space than the buffer holds, it automatically falls back to the upstream heap allocator — so it is both fast and safe.

<CppRun>

```cpp
#include <array>
#include <cstddef>
#include <iostream>
#include <memory_resource>
#include <string>
#include <vector>

int main() {
    // 1 KB scratch buffer on the stack — zero heap allocations for small data
    std::array<std::byte, 1024> buffer;
    std::pmr::monotonic_buffer_resource arena{buffer.data(), buffer.size()};

    std::pmr::vector<std::pmr::string> tags{&arena};
    tags.emplace_back("cpp");
    tags.emplace_back("memory");
    tags.emplace_back("arena-allocator");

    for (const auto& t : tags) {
        std::cout << "- " << t << '\n';
    }
}
```

</CppRun>

Output:

```text
- cpp
- memory
- arena-allocator
```

Because `std::pmr::vector<std::pmr::string>` propagates its allocator to every element, both the vector's array *and* any dynamically allocated string buffers come right out of `arena`.

---

## 4. Reusing an arena across frames or requests

The real superpower of a monotonic arena is the **per-frame / per-request** pattern. You keep one scratch buffer alive, construct a fresh `monotonic_buffer_resource` over it at the start of each iteration, and let it wipe clean at the end of the loop body.

<CppRun>

```cpp
#include <array>
#include <cstddef>
#include <iostream>
#include <memory_resource>
#include <vector>

int main() {
    std::array<std::byte, 2048> scratch;

    for (int frame = 1; frame <= 3; ++frame) {
        // Fresh arena reusing the exact same stack memory every frame
        std::pmr::monotonic_buffer_resource arena{scratch.data(), scratch.size()};
        std::pmr::vector<int> values{&arena};

        int sum = 0;
        for (int i = 1; i <= frame * 5; ++i) {
            values.push_back(i);
            sum += i;
        }

        std::cout << "frame " << frame << ": count = " << values.size()
                  << ", sum = " << sum << '\n';
    }
}
```

</CppRun>

Output:

```text
frame 1: count = 5, sum = 15
frame 2: count = 10, sum = 55
frame 3: count = 15, sum = 120
```

> `monotonic_buffer_resource` never frees individual allocations — it only reclaims memory when `.release()` is called or when the resource is destroyed. That makes it ideal for short-lived scratch work, and a poor fit for long-lived containers that constantly insert and erase elements.

---

## Official docs

- [Memory resources (`<memory_resource>`)](https://en.cppreference.com/w/cpp/header/memory_resource)
- [std::pmr::monotonic_buffer_resource](https://en.cppreference.com/w/cpp/memory/monotonic_buffer_resource)
- [std::pmr::polymorphic_allocator](https://en.cppreference.com/w/cpp/memory/polymorphic_allocator)
- [std::pmr::vector](https://en.cppreference.com/w/cpp/container/vector)
