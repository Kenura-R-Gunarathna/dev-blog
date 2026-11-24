---
title: "Stack vs. heap"
date: 2026-11-24
description: "How stack frames work, why heap allocation exists, and how scopes control when objects are born and destroyed."
tags: [cpp, basics, memory, stack, heap]
lang: cpp
topic: fundamentals
---

# Stack vs. heap

Every variable in a C++ program lives in memory — usually either on the **stack** (fast, automatic, tied to a `{ ... }` scope) or on the **heap** (flexible size and lifetime, released explicitly or via RAII). Default to the stack, and reach for the heap through containers or smart pointers when data is large, dynamically sized, or must outlive its creating scope.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>Type</i> <i>name</i>{<i>args...</i>};</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>Type</i>* <i>ptr</i> = new <i>Type</i>{<i>args...</i>};</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>delete <i>ptr</i>;</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`(1)` Automatic (stack) storage** — creates `name` in the current stack frame; destroyed automatically in reverse order when its enclosing `{ ... }` block exits.
- **`(2)` Dynamic (heap) allocation** — allocates storage on the free store, constructs a `Type` object, and returns a pointer to it.
- **`(3)` Dynamic deallocation** — runs the destructor and returns the heap storage to the allocator. Calling `delete` on `nullptr` is a safe no-op.

---

## Explanation

1. **Stack frames are LIFO.** Calling a function pushes a frame for its locals; returning pops the entire frame in one pointer adjustment. Destructors run in exact reverse order of construction.
2. **Any `{ ... }` block is a scope.** Even without a separate function call, local variables live from their declaration until the closing `}` of their block (*automatic storage duration*).
3. **Why the heap exists.** The stack is small (typically 1–8 MB), needs compile-time frame layouts, and destroys locals on return. The heap lets you choose sizes at runtime, allocate large buffers, and keep objects alive across function boundaries.
4. **Modern C++ rule of thumb.** Avoid writing raw `new` and `delete` by hand — let `std::vector`, `std::string`, or `std::unique_ptr` own heap memory so cleanup stays automatic.

| Property | Stack | Heap |
| --- | --- | --- |
| **Speed** | Very fast (pointer bump) | Slower (allocator bookkeeping) |
| **Lifetime** | Tied to enclosing `{ ... }` scope | Until explicitly freed |
| **Size** | Small, fixed limit (~1–8 MB) | Large, limited by system RAM |
| **Cleanup** | Automatic on scope exit | Manual (or via RAII / smart pointers) |

---

## Examples

### 1. How the stack works (LIFO frames)

Each function call pushes a frame and destroys its locals in reverse order when it returns.

<CppRun>

```cpp
#include <iostream>
#include <string>

struct Trace {
    std::string name;
    explicit Trace(std::string n) : name(std::move(n)) {
        std::cout << "+ enter " << name << '\n';
    }
    ~Trace() {
        std::cout << "- leave " << name << '\n';
    }
};

void inner() {
    Trace b{"inner"};
}

void outer() {
    Trace a{"outer"};
    inner();
    Trace c{"outer (after inner)"};
}

int main() {
    Trace m{"main"};
    outer();
}
```

</CppRun>

Output:

```text
+ enter main
+ enter outer
+ enter inner
- leave inner
+ enter outer (after inner)
- leave outer (after inner)
- leave outer
- leave main
```

### 2. Scopes and automatic lifetimes

A plain `{ ... }` block is enough to trigger deterministic construction and destruction.

<CppRun>

```cpp
#include <iostream>

struct Box {
    int id;
    explicit Box(int i) : id(i) { std::cout << "create Box " << id << '\n'; }
    ~Box()                      { std::cout << "destroy Box " << id << '\n'; }
};

int main() {
    Box first{1};

    {
        Box scoped{2};
        Box also_scoped{3};
        std::cout << "inside inner block\n";
    } // 3 and 2 are destroyed right here

    std::cout << "back in main\n";
} // 1 is destroyed here
```

</CppRun>

Output:

```text
create Box 1
create Box 2
create Box 3
inside inner block
destroy Box 3
destroy Box 2
back in main
destroy Box 1
```

### 3. Returning a heap-allocated object across functions

Heap objects survive after the function that created them returns, until they are explicitly deleted.

<CppRun>

```cpp
#include <iostream>
#include <string>

struct Report {
    std::string title;
    explicit Report(std::string t) : title(std::move(t)) {
        std::cout << "Report created on heap: " << title << '\n';
    }
    ~Report() {
        std::cout << "Report destroyed: " << title << '\n';
    }
};

Report* make_report(std::string title) {
    // Lives on the heap, so it survives after make_report() returns
    return new Report{std::move(title)};
}

int main() {
    Report* r = make_report("Daily Summary");
    std::cout << "Using report in main: " << r->title << '\n';

    // Heap memory does not free itself — we must release it
    delete r;
}
```

</CppRun>

Output:

```text
Report created on heap: Daily Summary
Using report in main: Daily Summary
Report destroyed: Daily Summary
```

---

## Notes & gotchas

- **Never return a pointer or reference to a local stack variable:** Its frame disappears as soon as the function returns, leaving a dangling pointer/reference (undefined behavior).
- **Stack overflow from huge local arrays:** Putting a multi-megabyte C array on the stack can blow past the OS stack limit; use `std::vector` so the elements live on the heap.
- **Match `new` with `delete` (or better, don't write either):** Forgetting `delete` leaks memory, calling it twice corrupts the heap, and mixing `new[]` with plain `delete` is undefined behavior. Prefer `std::make_unique` and standard containers.

---

## See also

- [Pointers and lifetimes](/languages/cpp/basics/memory/02-pointers-and-lifetimes) — addresses, `nullptr`, and avoiding dangling pointers
- [Smart pointers](/languages/cpp/basics/memory/03-smart-pointers) — automatic heap cleanup with `std::unique_ptr` and `std::shared_ptr`
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — tying resource cleanup to stack scopes

## Official reference

- [cppreference: Storage class specifiers (storage duration)](https://en.cppreference.com/w/cpp/language/storage_duration)
- [cppreference: Lifetime](https://en.cppreference.com/w/cpp/language/lifetime)
- [cppreference: `new` expression](https://en.cppreference.com/w/cpp/language/new)
- [cppreference: `delete` expression](https://en.cppreference.com/w/cpp/language/delete)
