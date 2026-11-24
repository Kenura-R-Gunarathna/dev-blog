---
title: "Unions"
date: 2026-11-24
description: "How classic C++ unions share memory across members, the wrong-active-member footgun, tagged unions, and why std::variant is the safe modern replacement."
tags: [cpp, basics, classes, union, variant]
lang: cpp
topic: fundamentals
---

# Unions

A `union` stores all of its members in the **exact same memory slot**, so only **one** member is active at any given time. Unions come from C and still appear in low-level protocols and C APIs, while modern C++ strongly prefers `std::variant` for type-safe sum types.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>union <i>Name</i> { <i>type1</i> <i>m1</i>; <i>type2</i> <i>m2</i>; ... };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>struct <i>Tagged</i> { <i>TagEnum</i> <i>kind</i>; union { <i>type1</i> <i>m1</i>; <i>type2</i> <i>m2</i>; }; };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::variant&lt;<i>T1</i>, <i>T2</i>, ...&gt; <i>v</i>;</code>
    <span class="std-badge">since C++17</span>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **Named `union`** *(1)* — overlays all members at offset `0`; `sizeof(Name)` equals the size of the largest member (rounded up for alignment).
- **Tagged union with anonymous `union`** *(2)* — pairs an `enum class` discriminator with an unnamed union whose members can be accessed directly on the enclosing `struct`.
- **`std::variant`** *(3)* — standard type-safe tagged union in `<variant>` that tracks the active alternative automatically and manages non-trivial lifetimes.

---

## Explanation

1. **Shared storage:** Writing to one union member makes it the **active member** and overwrites the bytes of whatever was stored before.
2. **Untracked active member:** A raw `union` does not remember which member was last written. Reading an inactive member is **undefined behavior** in C++.
3. **Tagged unions:** Pairing a `union` with an `enum class` tag lets you `switch` on the active type, though callers can still accidentally mutate a field without updating the tag.
4. **Prefer `std::variant`:** Since C++17, `std::variant` tracks the active type automatically, runs constructors and destructors for types like `std::string`, throws `std::bad_variant_access` on wrong `std::get`, and supports exhaustive checking with `std::visit`.

---

## Examples

### 1. Shared memory layout and `sizeof`

Compare `sizeof(Value)` (largest member only) against `sizeof(StructValue)` (all members plus padding).

<CppRun>

```cpp
#include <fmt/core.h>

union Value {
    int i;
    double d;
    char c;
};

struct StructValue {
    int i;
    double d;
    char c;
};

int main() {
    fmt::print("sizeof(Value)       = {} bytes\n", sizeof(Value));
    fmt::print("sizeof(StructValue) = {} bytes\n", sizeof(StructValue));

    Value v{};
    v.i = 42;
    fmt::print("active int:    {}\n", v.i);

    v.d = 3.14; // overwrites v.i — now d is the active member
    fmt::print("active double: {}\n", v.d);

    v.c = 'A';  // overwrites v.d — now c is the active member
    fmt::print("active char:   {}\n", v.c);
}
```

</CppRun>

Output:

```text
sizeof(Value)       = 8 bytes
sizeof(StructValue) = 24 bytes
active int:    42
active double: 3.14
active char:   A
```

### 2. Tagged union with an anonymous `union`

Store a `ValueKind` enum alongside an anonymous union so `print_value()` always reads the active member.

<CppRun>

```cpp
#include <fmt/core.h>

enum class ValueKind { Int, Double };

struct TaggedValue {
    ValueKind kind;
    union {
        int i;
        double d;
    };

    static TaggedValue from_int(int x) {
        TaggedValue v{};
        v.kind = ValueKind::Int;
        v.i = x;
        return v;
    }

    static TaggedValue from_double(double x) {
        TaggedValue v{};
        v.kind = ValueKind::Double;
        v.d = x;
        return v;
    }
};

void print_value(const TaggedValue& v) {
    switch (v.kind) {
        case ValueKind::Int:    fmt::print("int: {}\n", v.i); break;
        case ValueKind::Double: fmt::print("double: {}\n", v.d); break;
    }
}

int main() {
    auto a = TaggedValue::from_int(7);
    auto b = TaggedValue::from_double(2.5);

    print_value(a);
    print_value(b);
}
```

</CppRun>

Output:

```text
int: 7
double: 2.5
```

### 3. `std::variant` as the safe modern replacement

Hold `int`, `double`, or `std::string` safely with automatic lifetime management, `std::visit`, and `std::get_if`.

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <variant>
#include <vector>

using SafeValue = std::variant<int, double, std::string>;

int main() {
    std::vector<SafeValue> values = {42, 3.14, std::string{"hello"}};

    for (const auto& v : values) {
        std::visit([](const auto& x) {
            fmt::print("value: {}\n", x);
        }, v);
    }

    // Safe runtime check when you want one specific type
    if (auto* s = std::get_if<std::string>(&values[2])) {
        fmt::print("string length = {}\n", s->size());
    }
}
```

</CppRun>

Output:

```text
value: 42
value: 3.14
value: hello
string length = 5
```

---

## Notes & gotchas

- **No type punning via unions in C++:** Unlike C, writing `v.d = 3.14` and reading `v.i` is undefined behavior in standard C++. Use `std::bit_cast` (C++20) or `std::memcpy` to inspect raw object bytes.
- **Non-trivial members delete special functions:** Putting `std::string` or `std::vector` inside a raw `union` deletes its constructors and destructor — you must manage lifetimes manually with placement `new` and explicit destructor calls (or just use `std::variant`).
- **Default to `std::variant`:** Reserve raw `union` for C interoperability or tight low-level memory layouts where you cannot afford the tag overhead.

---

## See also

- [Enums, `std::optional`, and `std::variant`](/languages/cpp/basics/data-types/04-enums-optional-and-variant) — deeper dive into `std::variant` and the `overloaded` visitor pattern
- [Structs: grouping data](/languages/cpp/basics/classes/01-structs) — storing members side by side instead of overlaid
- [Alignment and padding](/languages/cpp/basics/memory/04-alignment-and-padding) — how `sizeof` and alignment work for structs and unions

## Official reference

- [cppreference: Union declaration](https://en.cppreference.com/w/cpp/language/union)
- [cppreference: `std::variant`](https://en.cppreference.com/w/cpp/utility/variant)
- [cppreference: `std::visit`](https://en.cppreference.com/w/cpp/utility/variant/visit)
