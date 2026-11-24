---
title: "Memory management library"
date: 2026-11-24
description: "Overview of C++ memory management: stack vs heap, smart pointers (<memory>), allocators, and C++17 polymorphic memory resources (<memory_resource>)."
tags: [cpp, basics, memory]
lang: cpp
topic: fundamentals
---

# Memory management library

The C++ memory management library spans **`<memory>`** (smart pointers, allocators, pointer utilities) and **`<memory_resource>`** <span class="std-badge">since C++17</span> (polymorphic arenas and pools). Together they let you write leak-free, cache-friendly code without manual `new` and `delete`.

---

## Library map

### 1. Smart pointers `<memory>` <span class="std-badge">since C++11</span>

Automatic RAII wrappers that free heap objects when their owning scope ends.

| Type | Ownership | Overhead vs raw pointer | Read more |
|---|---|---|---|
| `std::unique_ptr<T>` | Sole owner (move-only) | Zero | [Smart pointers](./03-smart-pointers) |
| `std::shared_ptr<T>` | Shared (reference-counted) | 2 pointers + atomic control block | [Smart pointers](./03-smart-pointers) |
| `std::weak_ptr<T>` | Non-owning observer of `shared_ptr` | Breaks reference cycles | [Smart pointers](./03-smart-pointers) |

### 2. Allocators `<memory>`

Policy objects that tell standard containers (`std::vector`, `std::map`, `std::string`) *how* to request and release raw memory.

- **`std::allocator<T>`** — the default heap allocator used by every STL container.
- **`std::allocator_traits<Alloc>`** <span class="std-badge">since C++11</span> — the uniform interface containers call so custom allocators only need to provide `value_type`, `allocate()`, and `deallocate()`.

### 3. Memory resources `<memory_resource>` <span class="std-badge">since C++17</span>

Runtime-swappable allocators (`std::pmr`) that plug into `std::pmr::vector`, `std::pmr::string`, and `std::pmr::unordered_map` **without changing the container's type**.

| Resource | Strategy | Best for |
|---|---|---|
| `std::pmr::monotonic_buffer_resource` | Bump/arena (frees all at once on destroy/reset) | Per-request or per-frame scratch data |
| `std::pmr::unsynchronized_pool_resource` | Size-classed pools (single-threaded) | Many small, same-sized allocations |
| `std::pmr::synchronized_pool_resource` | Thread-safe size-classed pools | Multi-threaded pools |
| `std::pmr::null_memory_resource()` | Always throws `std::bad_alloc` | Enforcing strict fixed-buffer caps (no hidden heap fallback) |

---

## Posts in this section

1. [Stack vs heap](./01-stack-vs-heap) — how stack frames work, why the heap exists, and object lifetimes
2. [Pointers and lifetimes](./02-pointers-and-lifetimes) — raw pointers, `nullptr`, dangling pointers, owning vs observing
3. [Smart pointers](./03-smart-pointers) — `unique_ptr`, `shared_ptr`, `weak_ptr`, `make_unique`, `make_shared`
4. [Alignment and padding](./04-alignment-and-padding) — `sizeof`, `alignof`, reordering struct fields, `alignas`
5. [Allocators and arenas](./05-allocators-and-arenas) — bump allocators, `std::allocator`, and `std::pmr::monotonic_buffer_resource`

---

## Official reference

- [cppreference: Memory management library](https://cppreference.com/cpp/memory)
- [cppreference: Smart pointers](https://cppreference.com/cpp/memory#Smart_pointers)
- [cppreference: Allocators](https://cppreference.com/cpp/memory#Allocators)
- [cppreference: Memory resources (C++17)](https://cppreference.com/cpp/memory#Memory_resources)
