---
title: "Smart pointers"
date: 2026-11-24
description: "Automatic heap memory management with std::unique_ptr, std::shared_ptr, and std::weak_ptr — plus why you should prefer make_unique and make_shared."
tags: [cpp, basics, memory, smart-pointers]
lang: cpp
topic: fundamentals
---

# Smart pointers

Forgetting a `delete` causes a memory leak. Calling `delete` twice corrupts memory. Calling `delete` on the wrong branch when an exception is thrown is easy to miss.

**Smart pointers** (in `<memory>`) solve all of this by tying heap ownership to a stack object's destructor. When the smart pointer goes out of scope, it frees the heap memory automatically.

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>auto p = std::make_unique&lt;T&gt;(<i>args...</i>);</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++14</span></span>
  </div>
  <div class="syntax-row">
    <code>auto s = std::make_shared&lt;T&gt;(<i>args...</i>);</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::weak_ptr&lt;T&gt; w = s;</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **(1) `std::unique_ptr<T>`** — sole owner, move-only, zero runtime overhead.
- **(2) `std::shared_ptr<T>`** — shared reference-counted ownership.
- **(3) `std::weak_ptr<T>`** — non-owning observer; call `w.lock()` to safely get a temporary `shared_ptr<T>` if the object is still alive.

---

## 1. Exclusive ownership with `std::unique_ptr`

`std::unique_ptr<T>` is your default smart pointer. It represents **sole ownership** of a heap-allocated object:

- It has **zero overhead** compared to a raw pointer.
- It **cannot be copied** (so two pointers can never accidentally free the same object).
- Ownership can be **transferred** with `std::move`.

Always create one with **`std::make_unique<T>(...)`** instead of writing `new` directly.

<CppRun>

```cpp
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Session {
    std::string user;
    explicit Session(std::string u) : user(std::move(u)) {
        std::cout << "open session for " << user << '\n';
    }
    ~Session() {
        std::cout << "close session for " << user << '\n';
    }
};

int main() {
    auto s1 = std::make_unique<Session>("alice");

    // Transfer ownership from s1 to s2
    std::unique_ptr<Session> s2 = std::move(s1);

    std::cout << "s1 is null? " << (s1 == nullptr ? "yes" : "no") << '\n';
    std::cout << "s2 owns: " << s2->user << '\n';
} // s2 goes out of scope and automatically destroys the Session
```

</CppRun>

Output:

```text
open session for alice
s1 is null? yes
s2 owns: alice
close session for alice
```

Notice there is no `delete` anywhere in `main()`, yet `Session` is cleanly destroyed right when `s2` leaves scope.

---

## 2. Shared ownership with `std::shared_ptr`

Sometimes an object genuinely has multiple owners, and you do not know ahead of time which one will finish last (for example, a cached resource shared across several tasks).

`std::shared_ptr<T>` keeps a **reference count** in a small control block. Copying a `shared_ptr` increments the count; destroying one decrements it. When the count hits zero, the managed object is deleted.

Prefer **`std::make_shared<T>(...)`** over `std::shared_ptr<T>(new T(...))` — `make_shared` allocates both the object and its reference-count control block in a **single** heap allocation instead of two.

<CppRun>

```cpp
#include <iostream>
#include <memory>
#include <string>

struct Texture {
    std::string name;
    explicit Texture(std::string n) : name(std::move(n)) {
        std::cout << "load " << name << '\n';
    }
    ~Texture() {
        std::cout << "unload " << name << '\n';
    }
};

int main() {
    auto tex = std::make_shared<Texture>("grass.png");
    std::cout << "owners: " << tex.use_count() << '\n';

    {
        auto copy = tex; // shares ownership
        std::cout << "owners inside block: " << tex.use_count() << '\n';
    } // copy is destroyed, count drops back to 1

    std::cout << "owners after block: " << tex.use_count() << '\n';
} // last owner dies -> Texture is unloaded
```

</CppRun>

Output:

```text
load grass.png
owners: 1
owners inside block: 2
owners after block: 1
unload grass.png
```

> Reach for `std::unique_ptr` first, and only upgrade to `std::shared_ptr` when ownership is genuinely shared. Reference counting uses atomic operations under the hood, which adds a small cost.

---

## 3. Breaking reference cycles with `std::weak_ptr`

`std::shared_ptr` has one famous pitfall: **reference cycles**. If object A holds a `shared_ptr` to B, and B holds a `shared_ptr` back to A, their reference counts never drop to zero — even after nothing else points to either of them. Both leak.

`std::weak_ptr<T>` breaks the cycle. It observes an object managed by `std::shared_ptr` **without** increasing its strong reference count. Because the object might already be gone, you cannot dereference a `weak_ptr` directly — instead, call **`.lock()`**, which returns a temporary `std::shared_ptr` if the object is still alive (or an empty one if it has expired).

<CppRun>

```cpp
#include <iostream>
#include <memory>
#include <string>

struct Node {
    std::string name;
    std::shared_ptr<Node> child;
    std::weak_ptr<Node> parent; // non-owning back-pointer breaks the cycle

    explicit Node(std::string n) : name(std::move(n)) {
        std::cout << "+ Node " << name << '\n';
    }
    ~Node() {
        std::cout << "- Node " << name << '\n';
    }
};

int main() {
    std::weak_ptr<Node> observer;

    {
        auto root = std::make_shared<Node>("root");
        auto leaf = std::make_shared<Node>("leaf");

        root->child = leaf;
        leaf->parent = root; // weak_ptr: does NOT bump root's ref count
        observer = leaf;

        if (auto p = leaf->parent.lock()) {
            std::cout << "leaf's parent is " << p->name << '\n';
        }
    } // Both root and leaf are cleanly destroyed!

    std::cout << "observer expired? " << (observer.expired() ? "yes" : "no") << '\n';
}
```

</CppRun>

Output:

```text
+ Node root
+ Node leaf
leaf's parent is root
- Node root
- Node leaf
observer expired? yes
```

If `parent` had been a `std::shared_ptr<Node>`, neither `- Node root` nor `- Node leaf` would have printed at all. With `std::weak_ptr`, both are cleaned up the moment the block exits.

---

## Official docs

- [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr)
- [std::make_unique](https://en.cppreference.com/w/cpp/memory/unique_ptr/make_unique)
- [std::shared_ptr](https://en.cppreference.com/w/cpp/memory/shared_ptr)
- [std::make_shared](https://en.cppreference.com/w/cpp/memory/shared_ptr/make_shared)
- [std::weak_ptr](https://en.cppreference.com/w/cpp/memory/weak_ptr)
