---
title: "Contexts and RAII"
date: 2026-11-09
description: "Reusing ZSTD_CCtx and ZSTD_DCtx across many blocks, wrapping them in std::unique_ptr with custom deleters, and building a clean BlockCodec."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Contexts and RAII

One-shot `ZSTD_compress()` allocates zstd's internal hash tables on every call and frees them before returning. When you compress thousands of small blocks, reusing a **context** (`ZSTD_CCtx` / `ZSTD_DCtx`) wrapped in `std::unique_ptr` eliminates that allocation overhead and makes leaks impossible.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>ZSTD_CCtx* ZSTD_createCCtx( void ); &nbsp; size_t ZSTD_freeCCtx( ZSTD_CCtx* <i>cctx</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_compressCCtx( ZSTD_CCtx* <i>cctx</i>, void* <i>dst</i>, size_t <i>dstCap</i>, const void* <i>src</i>, size_t <i>srcSize</i>, int <i>level</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_decompressDCtx( ZSTD_DCtx* <i>dctx</i>, void* <i>dst</i>, size_t <i>dstCap</i>, const void* <i>src</i>, size_t <i>srcSize</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::unique_ptr&lt;ZSTD_CCtx, <i>CCtxDeleter</i>&gt; <i>cctx</i>( ZSTD_createCCtx() );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZSTD_createCCtx` / `ZSTD_freeCCtx`** *(1)* — allocate and destroy a compression context (paired with `ZSTD_createDCtx` / `ZSTD_freeDCtx` for decompression).
- **`ZSTD_compressCCtx`** *(2)* — compresses a buffer while reusing the internal workspace already allocated inside `cctx`.
- **`ZSTD_decompressDCtx`** *(3)* — decompresses a buffer while reusing `dctx`.
- **`std::unique_ptr` with a custom deleter** *(4)* — owns the C handle with zero runtime overhead and frees it automatically on scope exit or exceptions.

---

## Explanation

A `ZSTD_CCtx` holds zstd's internal hash tables and working buffers. Creating it once and passing it to `ZSTD_compressCCtx()` across many calls avoids repeated heap allocations.

Wrapping `ZSTD_CCtx*` and `ZSTD_DCtx*` in `std::unique_ptr` with tiny functor deleters brings C++ **Rule of Zero** ergonomics: any class holding them needs no custom destructor, can never leak on an early return or exception, and is automatically non-copyable so two objects can never double-free the same context.

---

## Examples

### 1. Creating and reusing a context

Create `ZSTD_CCtx` and `ZSTD_DCtx` once outside the loop, reuse them for every block, and free them at the end.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    ZSTD_CCtx* cctx = ZSTD_createCCtx();
    ZSTD_DCtx* dctx = ZSTD_createDCtx();

    for (int i = 0; i < 3; ++i) {
        std::string block = fmt::format("block {} ", i);
        for (int j = 0; j < 200; ++j) block += "row,row,row,row;";

        std::vector<char> packed(ZSTD_compressBound(block.size()));
        size_t n = ZSTD_compressCCtx(cctx, packed.data(), packed.size(),
                                     block.data(), block.size(), 3);
        packed.resize(n);

        auto size = ZSTD_getFrameContentSize(packed.data(), packed.size());
        std::string back(size, '\0');
        ZSTD_decompressDCtx(dctx, back.data(), back.size(), packed.data(), packed.size());

        fmt::print("block {}: {} -> {} bytes, round trip {}\n",
                   i, block.size(), packed.size(), back == block ? "ok" : "FAILED");
    }

    ZSTD_freeCCtx(cctx);
    ZSTD_freeDCtx(dctx);
}
```

</CppRun>

Output:

```text
block 0: 3208 -> 36 bytes, round trip ok
block 1: 3208 -> 36 bytes, round trip ok
block 2: 3208 -> 36 bytes, round trip ok
```

### 2. Making contexts leak-proof with RAII

Wrap both C handles in `std::unique_ptr` with custom deleter structs so cleanup runs automatically on every exit path.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <memory>
#include <string>
#include <vector>

struct CCtxDeleter { void operator()(ZSTD_CCtx* c) const { ZSTD_freeCCtx(c); } };
struct DCtxDeleter { void operator()(ZSTD_DCtx* c) const { ZSTD_freeDCtx(c); } };
using CCtx = std::unique_ptr<ZSTD_CCtx, CCtxDeleter>;
using DCtx = std::unique_ptr<ZSTD_DCtx, DCtxDeleter>;

int main() {
    CCtx cctx(ZSTD_createCCtx());
    DCtx dctx(ZSTD_createDCtx());

    std::string block = "block 0 ";
    for (int j = 0; j < 200; ++j) block += "row,row,row,row;";

    std::vector<char> packed(ZSTD_compressBound(block.size()));
    size_t n = ZSTD_compressCCtx(cctx.get(), packed.data(), packed.size(),
                                 block.data(), block.size(), 3);
    packed.resize(n);

    auto size = ZSTD_getFrameContentSize(packed.data(), packed.size());
    std::string back(size, '\0');
    ZSTD_decompressDCtx(dctx.get(), back.data(), back.size(), packed.data(), packed.size());

    fmt::print("block 0: {} -> {} bytes, round trip {}\n",
               block.size(), packed.size(), back == block ? "ok" : "FAILED");
    // cctx and dctx are freed automatically when main() exits
}
```

</CppRun>

Output:

```text
block 0: 3208 -> 36 bytes, round trip ok
```

### 3. Putting it together: a reusable `BlockCodec`

Combine the RAII handles and error checking into a small, move-only `BlockCodec` class following the Rule of Zero.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

struct CCtxDeleter { void operator()(ZSTD_CCtx* c) const { ZSTD_freeCCtx(c); } };
struct DCtxDeleter { void operator()(ZSTD_DCtx* c) const { ZSTD_freeDCtx(c); } };
using CCtx = std::unique_ptr<ZSTD_CCtx, CCtxDeleter>;
using DCtx = std::unique_ptr<ZSTD_DCtx, DCtxDeleter>;

class BlockCodec {
public:
    explicit BlockCodec(int level)
        : level_(level), c_(ZSTD_createCCtx()), d_(ZSTD_createDCtx()) {}

    std::vector<char> compress(const std::string& block) {
        std::vector<char> out(ZSTD_compressBound(block.size()));
        size_t n = ZSTD_compressCCtx(c_.get(), out.data(), out.size(),
                                     block.data(), block.size(), level_);
        if (ZSTD_isError(n)) throw std::runtime_error(ZSTD_getErrorName(n));
        out.resize(n);
        return out;
    }

    std::string decompress(const std::vector<char>& packed) {
        auto size = ZSTD_getFrameContentSize(packed.data(), packed.size());
        if (size == ZSTD_CONTENTSIZE_ERROR || size == ZSTD_CONTENTSIZE_UNKNOWN)
            throw std::runtime_error("unusable frame header");
        std::string out(size, '\0');
        size_t n = ZSTD_decompressDCtx(d_.get(), out.data(), out.size(),
                                       packed.data(), packed.size());
        if (ZSTD_isError(n)) throw std::runtime_error(ZSTD_getErrorName(n));
        return out;
    }

private:
    int level_;
    CCtx c_;   // reused for every block
    DCtx d_;
};

int main() {
    BlockCodec codec(3);

    for (int i = 0; i < 3; ++i) {
        std::string block = fmt::format("block {} ", i);
        for (int j = 0; j < 200; ++j) block += "row,row,row,row;";

        auto packed = codec.compress(block);
        auto back = codec.decompress(packed);
        fmt::print("block {}: {} -> {} bytes, round trip {}\n",
                   i, block.size(), packed.size(), back == block ? "ok" : "FAILED");
    }
}
```

</CppRun>

Output:

```text
block 0: 3208 -> 36 bytes, round trip ok
block 1: 3208 -> 36 bytes, round trip ok
block 2: 3208 -> 36 bytes, round trip ok
```

---

## Notes & gotchas

- **Contexts are not thread-safe:** Never share a single `ZSTD_CCtx` or `ZSTD_DCtx` across concurrent calls. Give each thread its own `BlockCodec` (via `thread_local` or a context pool).
- **Use an empty deleter struct, not a function pointer:** A stateless `struct CCtxDeleter` benefits from Empty Base Optimization, keeping `sizeof(CCtx) == sizeof(ZSTD_CCtx*)`.
- **Check `ZSTD_getFrameContentSize` sentinels:** Always guard against `ZSTD_CONTENTSIZE_ERROR` and `ZSTD_CONTENTSIZE_UNKNOWN` before allocating the output string.

---

## See also

- [Compress and decompress a buffer](/languages/cpp/zstd/01-compress-and-decompress) — one-shot compression basics
- [Streaming](/languages/cpp/zstd/04-streaming) — feeding large files or sockets through a context in chunks
- [Errors and pitfalls](/languages/cpp/zstd/06-errors-and-pitfalls) — checksums, header size limits, and error handling

## Official reference

- [zstd manual, explicit context](https://facebook.github.io/zstd/zstd_manual.html)
- [C++ Core Guidelines: R.20, use unique_ptr or shared_ptr to represent ownership](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines#r20-use-unique_ptr-or-shared_ptr-to-represent-ownership)
