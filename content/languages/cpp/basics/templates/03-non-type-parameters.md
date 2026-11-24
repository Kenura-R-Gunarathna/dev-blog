---
title: "Non-type template parameters"
date: 2026-11-24
description: "Passing compile-time values as template parameters, building a fixed-size stack buffer, and using auto non-type parameters."
tags: [cpp, basics, templates, nttp]
lang: cpp
topic: fundamentals
---

# Non-type template parameters

Templates aren't limited to types — you can also pass **compile-time values** (like an integer size or a constant multiplier) inside `<...>`, just like `std::array<int, 5>`. Baking sizes into the type enables fixed-capacity, zero-allocation data structures on the stack.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>template &lt;int <i>N</i>&gt; <i>declaration</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;typename <i>T</i>, std::size_t <i>Capacity</i>&gt;<br>class <i>FixedBuffer</i> { <i>T</i> data_[<i>Capacity</i>]; };</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>template &lt;auto <i>Value</i>&gt; <i>declaration</i></code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **`int N`** *(1)* — declares a compile-time value parameter of a concrete type (`int`, `std::size_t`, `bool`, enums, etc.).
- **Mixing type and value parameters** *(2)* — combines a type `T` with a compile-time `Capacity` to size an inline array with no heap allocation.
- **`auto Value`** *(3)* — deduces the value's type automatically; since C++20, floating-point values (`double`) and structural literal structs are also allowed.

---

## Explanation

1. **Must be a compile-time constant:** The argument passed for a non-type template parameter must be a constant expression (`constexpr`). If a value is only known at runtime, pass it as a regular function argument instead.
2. **Value becomes part of the type:** `FixedBuffer<int, 3>` and `FixedBuffer<int, 4>` are distinct types, which is why `sizeof` is known at compile time and the storage lives inline on the stack.
3. **Automatic deduction:** Functions taking `const std::array<T, N>&` (or `const T (&)[N]`) deduce both the element type `T` and the length `N` automatically.
4. **Generic value types with `auto`:** `template <auto V>` avoids committing to a single integer type and (since C++20) works with `double` and simple literal structs too.

---

## Examples

### 1. Values as template parameters

The compiler folds `Factor` directly into the generated machine code.

<CppRun>

```cpp
#include <fmt/core.h>

template <int Factor>
int scale(int x) {
    return x * Factor;
}

int main() {
    fmt::print("scale<3>(10)  = {}\n", scale<3>(10));
    fmt::print("scale<10>(10) = {}\n", scale<10>(10));
}
```

</CppRun>

Output:

```text
scale<3>(10)  = 30
scale<10>(10) = 100
```

### 2. Building a fixed-size stack buffer

`FixedBuffer<T, Capacity>` stores up to `Capacity` elements inline on the stack with zero heap allocations.

<CppRun>

```cpp
#include <cstddef>
#include <fmt/core.h>

template <typename T, std::size_t Capacity>
class FixedBuffer {
public:
    bool push(const T& value) {
        if (count_ >= Capacity) return false;
        data_[count_++] = value;
        return true;
    }

    std::size_t size() const { return count_; }
    constexpr std::size_t capacity() const { return Capacity; }
    const T& operator[](std::size_t i) const { return data_[i]; }

private:
    T data_[Capacity]{};
    std::size_t count_ = 0;
};

int main() {
    FixedBuffer<int, 3> buf;
    buf.push(10);
    buf.push(20);
    buf.push(30);
    bool added = buf.push(40); // buffer is full

    fmt::print("size = {}/{}, pushed 4th? {}\n", buf.size(), buf.capacity(), added);
    for (std::size_t i = 0; i < buf.size(); ++i) {
        fmt::print("buf[{}] = {}\n", i, buf[i]);
    }
}
```

</CppRun>

Output:

```text
size = 3/3, pushed 4th? false
buf[0] = 10
buf[1] = 20
buf[2] = 30
```

### 3. Deducing array sizes automatically

`sum_array` deduces both `T` and `N` from any `std::array<T, N>`.

<CppRun>

```cpp
#include <array>
#include <cstddef>
#include <fmt/core.h>

template <typename T, std::size_t N>
T sum_array(const std::array<T, N>& arr) {
    T total{};
    for (const auto& x : arr) {
        total += x;
    }
    return total;
}

int main() {
    std::array<int, 4> ints{1, 2, 3, 4};
    std::array<double, 3> doubles{1.5, 2.5, 3.0};

    fmt::print("sum(ints)    = {}\n", sum_array(ints));
    fmt::print("sum(doubles) = {}\n", sum_array(doubles));
}
```

</CppRun>

Output:

```text
sum(ints)    = 10
sum(doubles) = 7
```

### 4. `auto` non-type parameters (C++17 & C++20)

`template <auto DefaultValue>` accepts `int`, `double` (since C++20), and other structural compile-time values without fixing the type upfront.

<CppRun>

```cpp
#include <fmt/core.h>

template <auto DefaultValue>
auto value_or_default(bool has_value, decltype(DefaultValue) actual) {
    return has_value ? actual : DefaultValue;
}

int main() {
    fmt::print("int fallback:    {}\n", value_or_default<42>(false, 0));
    fmt::print("double fallback: {}\n", value_or_default<3.14>(false, 0.0));
    fmt::print("actual value:    {}\n", value_or_default<42>(true, 99));
}
```

</CppRun>

Output:

```text
int fallback:    42
double fallback: 3.14
actual value:    99
```

---

## Notes & gotchas

- **Runtime variables cannot be template arguments:** `int k = 3; scale<k>(10);` will not compile — mark `k` as `constexpr` or pass it as a normal function parameter.
- **Different sizes create different types:** A function accepting `FixedBuffer<int, 3>` will not accept `FixedBuffer<int, 4>`. Template the function on `N` (or pass `std::span<int>`) if it should work across sizes.
- **Watch for code bloat:** Instantiating a large template for dozens of different `N` values generates separate machine code for each one.

---

## See also

- [Class templates](/languages/cpp/basics/templates/02-class-templates) — generic structs, defaults, and CTAD
- [Stack vs. heap](/languages/cpp/basics/memory/01-stack-vs-heap) — why inline stack storage is fast
- [Variadic templates and fold expressions](/languages/cpp/basics/templates/05-variadic-templates-and-folds) — accepting arbitrary numbers of arguments

## Official reference

- [cppreference: Template parameters (non-type template parameters)](https://en.cppreference.com/w/cpp/language/template_parameters#Non-type_template_parameter)
- [cppreference: `std::array`](https://en.cppreference.com/w/cpp/container/array)
