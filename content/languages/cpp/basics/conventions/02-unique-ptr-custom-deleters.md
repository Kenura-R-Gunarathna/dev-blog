---
title: "std::unique_ptr custom deleters & decltype(&fn)"
date: 2026-11-25
description: "Wrapping C library handles (FILE*, xxHash, zstd, SQLite) with std::unique_ptr custom deleters using decltype(&fn) and zero-overhead deleter structs."
tags: [cpp, basics, conventions, memory, raii, unique_ptr, decltype]
lang: cpp
topic: fundamentals
---

# `std::unique_ptr` custom deleters & `decltype(&fn)`

Normally you write `std::unique_ptr<Packet>` with a single template argument. When wrapping **C libraries** (`FILE*`, `xxHash`, `zstd`, `sqlite3`, OpenSSL), you will often see a second argument like `std::unique_ptr<XXH3_state_t, decltype(&XXH3_freeState)>` — that second argument is a **custom deleter** that tells `unique_ptr` how to free the resource instead of calling `delete`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::unique_ptr&lt;<i>T</i>, <i>Deleter</i>&gt; <i>ptr</i>(<i>raw_ptr</i>, <i>deleter</i>);</code>
    <span class="std-badge">since C++11</span>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::unique_ptr&lt;<i>T</i>, decltype(&amp;<i>free_fn</i>)&gt; <i>ptr</i>(<i>create_fn</i>(), &amp;<i>free_fn</i>);</code>
    <span class="std-badge">function ptr</span>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>struct <i>Del</i> { void operator()(<i>T</i>* p) const noexcept { <i>free_fn</i>(p); } };</code>
    <span class="std-badge">zero-overhead</span>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>using <i>HandlePtr</i> = std::unique_ptr&lt;<i>T</i>, <i>Del</i>&gt;;</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`std::unique_ptr<T, Deleter>`** *(1)* — the 2nd template parameter defaults to `std::default_delete<T>` (which runs `delete ptr;`).
- **`decltype(&free_fn)`** *(2)* — asks the compiler for the exact function-pointer type of `free_fn`, so you don't have to write raw function pointer syntax by hand.
- **Deleter functor struct** *(3)* — an empty struct with `operator()`; takes **0 extra bytes** inside `unique_ptr` (Empty Base Optimization).
- **Type alias (`using`)** *(4)* — hides the template noise behind a clean handle name.

---

## Explanation

1. **Why `delete` doesn't work for C libraries:** C APIs allocate with `malloc` or internal pools and require a matching cleanup function (`fclose`, `XXH3_freeState`, `ZSTD_freeCCtx`, `sqlite3_close`). Calling C++ `delete` on them is undefined behavior.
2. **Automatic RAII cleanup:** Once wrapped in `std::unique_ptr`, the cleanup function is guaranteed to run when the variable leaves scope — whether the function returns normally, returns early on an error, or throws an exception.
3. **`nullptr` safety is built in:** `std::unique_ptr` only invokes the deleter if the stored pointer is non-null, so a failed `create_fn()` returning `nullptr` won't crash the deleter.
4. **Function pointer vs empty struct:**

| Approach | Size of `unique_ptr` | Syntax | Best for |
| :--- | :---: | :--- | :--- |
| `decltype(&free_fn)` | `2 * sizeof(void*)` (16 B) | Quick one-liner inline | One-off local wrappers |
| Empty deleter `struct` + `using` | `sizeof(void*)` (8 B) | Clean alias (`FilePtr`, `XXH3StatePtr`) | Reused handles, structs, hot paths |

---

## Examples

### 1. Inline function-pointer deleter with `decltype(&fn)`

Useful when you just need a quick RAII guard inside one function.

<CppRun>

```cpp
#include <fmt/core.h>
#include <cstdio>
#include <memory>

int main() {
    std::unique_ptr<std::FILE, decltype(&std::fclose)> file(
        std::tmpfile(), &std::fclose);

    if (!file) {
        fmt::print("Failed to open temp file\n");
        return 1;
    }

    std::fputs("hello from RAII FILE*\n", file.get());
    std::rewind(file.get());

    char buf[64]{};
    if (std::fgets(buf, sizeof(buf), file.get())) {
        fmt::print("Read: {}", buf);
    }
    fmt::print("sizeof(unique_ptr with fn ptr) = {} bytes\n", sizeof(file));
} // std::fclose(file.get()) runs automatically here
```

</CppRun>

Output:

```text
Read: hello from RAII FILE*
sizeof(unique_ptr with fn ptr) = 16 bytes
```

### 2. Zero-overhead deleter struct + `using` alias

The idiomatic way to wrap C library handles you reuse across a project (like `XXH3_state_t` or `ZSTD_CCtx`).

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>

// Simulated C library API (like XXH3_createState / ZSTD_createCCtx)
struct FakeContext { int id; };
FakeContext* c_create_ctx(int id) { return new FakeContext{id}; }
void c_free_ctx(FakeContext* ctx) {
    fmt::print("c_free_ctx({}) called automatically\n", ctx->id);
    delete ctx;
}

struct CtxDeleter {
    void operator()(FakeContext* ctx) const noexcept {
        c_free_ctx(ctx);
    }
};
using CtxPtr = std::unique_ptr<FakeContext, CtxDeleter>;

int main() {
    CtxPtr ctx(c_create_ctx(42));
    fmt::print("Using context {}, sizeof(CtxPtr) = {} bytes\n",
               ctx->id, sizeof(ctx));
}
```

</CppRun>

Output:

```text
Using context 42, sizeof(CtxPtr) = 8 bytes
c_free_ctx(42) called automatically
```

---

## Notes & gotchas

- **Don't forget `&free_fn` in the constructor:** With `decltype(&free_fn)`, you must pass `&free_fn` as the 2nd constructor argument — otherwise the `unique_ptr` would hold a null function pointer and crash on destruction.
- **Avoid taking addresses of `std::` functions directly in portable code:** Taking `&std::fclose` works in practice on most standard libraries, but the C++ standard technically reserves the right for `std::` functions to have overloads or extra default arguments; wrapping the call in a tiny deleter `struct` avoids this completely.
- **Use `.get()` when passing to C APIs:** C functions expect a raw pointer (`XXH3_state_t*`, `FILE*`), so pass `state.get()`. Never call `free_fn(state.get())` manually or you'll get a double-free.

---

## See also

- [Reading C++ Standard Library Headers & Conventions](/languages/cpp/basics/conventions/01-reading-stdlib-headers) — `using` aliases, `[[attributes]]`, `noexcept`, and reserved names
- [`const auto&`, `auto`, and references](/languages/cpp/basics/data-types/const-auto-ref) — type deduction and references

## Official reference

- [cppreference: `std::unique_ptr`](https://en.cppreference.com/w/cpp/memory/unique_ptr)
- [cppreference: `decltype` specifier](https://en.cppreference.com/w/cpp/language/decltype)
