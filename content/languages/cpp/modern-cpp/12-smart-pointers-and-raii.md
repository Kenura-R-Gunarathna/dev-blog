---
title: "Smart pointers and RAII"
date: 2026-11-24
description: "Eliminate memory leaks and double-free bugs by tying heap allocations to stack lifetimes with RAII and std::unique_ptr."
tags: [cpp, modern-cpp, smart-pointers, raii, unique-ptr]
lang: cpp
topic: modern-cpp
---

# Smart pointers and RAII <span class="std-badge">since C++11</span>

Tie heap allocations and system resources to stack-object lifetimes with **RAII** (*Resource Acquisition Is Initialization*) and `std::unique_ptr` so cleanup happens automatically on every exit path — with zero runtime overhead over raw pointers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto <i>p</i> = std::make_unique&lt;<i>T</i>&gt;(<i>args...</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++14</span></span>
  </div>
  <div class="syntax-row">
    <code>std::unique_ptr&lt;<i>T</i>&gt; <i>p2</i> = std::move(<i>p1</i>);</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>auto <i>sp</i> = std::make_shared&lt;<i>T</i>&gt;(<i>args...</i>);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **(1) `std::make_unique<T>(args...)`** — allocates and constructs a `T` on the heap owned exclusively by a `std::unique_ptr<T>` (same 8-byte size as a raw pointer).
- **(2) Ownership transfer** — `std::unique_ptr` cannot be copied; use `std::move` (or return by value) to transfer ownership and leave the source pointer `nullptr`.
- **(3) `std::make_shared<T>(args...)`** — reference-counted shared ownership for the rarer cases where multiple owners genuinely share a resource's lifetime.

---

## Explanation

In C, calling `malloc()` makes you responsible for calling `free()` on every single exit path. Miss one early `return` or thrown exception and you leak memory; call `free()` twice and you crash.

With **RAII** and **`std::unique_ptr`** (from `<memory>`):
1. Construction acquires the heap object.
2. Leaving the enclosing `{ }` block — whether via normal return, early `return`, or exception — runs `~unique_ptr()`, which calls `delete` automatically.
3. Copying is disallowed at compile time, making accidental double-frees impossible.

---

## Examples

### 1. The old way: manual cleanup on every exit path

Even with a single early error return, manual allocation forces you to duplicate destruction and `std::free()` on every path (and exceptions bypass cleanup entirely).

<CppRun>

```cpp
#include <cstdlib>
#include <fmt/core.h>
#include <new>

int g_active_packets = 0;

struct Packet {
    int id;
    int payload[128]{};

    explicit Packet(int packet_id) : id(packet_id) { ++g_active_packets; }
    ~Packet() { --g_active_packets; }
};

bool process_packet_manual(int id, bool error_condition) {
    auto* raw = static_cast<Packet*>(std::malloc(sizeof(Packet)));
    if (!raw) return false;
    Packet* p = new (raw) Packet(id);

    if (error_condition) {
        // Must remember to destroy and free before EVERY early return!
        p->~Packet();
        std::free(p);
        return false;
    }

    // Normal exit path — cleanup duplicated again
    p->~Packet();
    std::free(p);
    return true;
}

int main() {
    process_packet_manual(101, false);
    fmt::print("after normal exit: active packets = {}\n", g_active_packets);

    process_packet_manual(102, true);
    fmt::print("after error exit:  active packets = {}\n", g_active_packets);
}
```

</CppRun>

Output:

```text
after normal exit: active packets = 0
after error exit:  active packets = 0
```

### 2. The modern way: `std::unique_ptr` and `std::make_unique`

`std::make_unique<Packet>(id)` guarantees `Packet` is destroyed and freed automatically on both normal and early returns.

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>

int g_active_packets = 0;

struct Packet {
    int id;
    int payload[128]{};

    explicit Packet(int packet_id) : id(packet_id) { ++g_active_packets; }
    ~Packet() { --g_active_packets; }
};

bool process_packet_modern(int id, bool error_condition) {
    auto p = std::make_unique<Packet>(id);

    if (error_condition) {
        return false; // No leak! `p` leaves scope and frees Packet automatically
    }

    return true; // Still freed automatically at '}'
}

int main() {
    process_packet_modern(101, false);
    fmt::print("after normal exit: active packets = {}\n", g_active_packets);

    process_packet_modern(202, true);
    fmt::print("after error exit:  active packets = {}\n", g_active_packets);
}
```

</CppRun>

Output:

```text
after normal exit: active packets = 0
after error exit:  active packets = 0
```

### 3. Exclusive ownership and transferring with `std::move`

Return `std::unique_ptr` from factory functions or transfer ownership explicitly with `std::move`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>
#include <utility>

int g_active_packets = 0;

struct Packet {
    int id;
    explicit Packet(int packet_id) : id(packet_id) { ++g_active_packets; }
    ~Packet() { --g_active_packets; }
};

// Factory function transfers ownership to the caller (no copy)
std::unique_ptr<Packet> create_packet(int id) {
    return std::make_unique<Packet>(id);
}

int main() {
    {
        auto p1 = create_packet(303);
        fmt::print("p1 owns packet {}, active = {}\n", p1->id, g_active_packets);

        // Transfer ownership from p1 to p2
        auto p2 = std::move(p1);
        fmt::print("after move: p1 is {}, p2 owns packet {}, active = {}\n",
                   p1 == nullptr ? "null" : "valid", p2->id, g_active_packets);
    } // p2 leaves scope here -> Packet(303) is destroyed automatically

    fmt::print("after scope exit: active = {}\n", g_active_packets);
}
```

</CppRun>

Output:

```text
p1 owns packet 303, active = 1
after move: p1 is null, p2 owns packet 303, active = 1
after scope exit: active = 0
```

---

## Notes & gotchas

- **Default to `std::unique_ptr`:** Only reach for `std::shared_ptr` when ownership genuinely needs to be shared across independent lifetimes (and watch out for cyclic `shared_ptr` references, which leak unless broken with `std::weak_ptr`).
- **Prefer `std::make_unique` over raw `new`:** It avoids repeating the type name and prevents subtle exception-safety leaks in multi-argument function calls.
- **Don't pass `std::unique_ptr` just to read an object:** If a function only *uses* a `Packet` without taking ownership, pass `const Packet&` (or `Packet*` if optional) via `*p` or `p.get()`.

---

## See also

- [Smart pointers (basics)](/languages/cpp/basics/memory/03-smart-pointers) — detailed comparison of `unique_ptr`, `shared_ptr`, and `weak_ptr`
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — writing your own RAII resource wrappers
- [Move semantics](/languages/cpp/modern-cpp/17-move-semantics) — how `std::move` transfers ownership cleanly

## Official reference

- [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr)
- [std::make_unique](https://en.cppreference.com/w/cpp/memory/unique_ptr/make_unique)
- [RAII](https://en.cppreference.com/w/cpp/language/raii)
