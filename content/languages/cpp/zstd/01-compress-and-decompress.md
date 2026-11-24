---
title: "Compress and decompress a buffer"
date: 2026-11-09
description: "ZSTD_compress, ZSTD_decompress, compressBound, getFrameContentSize, and checking errors with ZSTD_isError."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Compress and decompress a buffer

zstd is a fast, high-ratio compression library from Meta that is widely used for database blocks, network payloads, and archives. Its API is plain C—so you pass raw pointers and sizes from C++—and the simplest workflow is **one-shot** compression of an in-memory buffer (link with `-lzstd`; these posts use zstd 1.6.0).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>size_t ZSTD_compressBound( size_t <i>srcSize</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_compress( void* <i>dst</i>, size_t <i>dstCapacity</i>, const void* <i>src</i>, size_t <i>srcSize</i>, int <i>level</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>unsigned long long ZSTD_getFrameContentSize( const void* <i>src</i>, size_t <i>srcSize</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_decompress( void* <i>dst</i>, size_t <i>dstCapacity</i>, const void* <i>src</i>, size_t <i>srcSize</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZSTD_compressBound(srcSize)`** *(1)* — returns the worst-case compressed size for `srcSize` input bytes, so a single output allocation is always large enough.
- **`ZSTD_compress(...)`** *(2)* — compresses `src` into `dst` at `level` (default `3`), returning the compressed byte count **or** an encoded error.
- **`ZSTD_getFrameContentSize(...)`** *(3)* — reads the original uncompressed size recorded in a zstd frame header so you know how big a buffer to allocate.
- **`ZSTD_decompress(...)`** *(4)* — decompresses `src` into `dst`, returning the uncompressed byte count **or** an encoded error.

---

## Explanation

One-shot compression takes three steps: size the destination buffer with `ZSTD_compressBound`, call `ZSTD_compress`, and verify the return value with `ZSTD_isError`. On the decompression side, `ZSTD_getFrameContentSize` reads the original byte length out of the frame header, letting you allocate the exact output buffer before calling `ZSTD_decompress`.

Because zstd is a C API, functions that return a byte count (`size_t`) also use that same return value to report errors as a very large unsigned number. Always check `ZSTD_isError(result)` before treating the return value as a length, and format failures with `ZSTD_getErrorName(result)`.

---

## Examples

### 1. One-shot compress and decompress round trip

Allocate with `ZSTD_compressBound`, compress a repetitive buffer, read the original length from the frame header, and decompress back.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    // repetitive text compresses well
    std::string text;
    for (int i = 0; i < 100; ++i) text += "the quick brown fox jumps over the lazy dog. ";

    // compressBound: the worst-case size, so one allocation is always enough
    std::vector<char> packed(ZSTD_compressBound(text.size()));

    size_t packed_size = ZSTD_compress(packed.data(), packed.size(),
                                       text.data(), text.size(), /*level=*/3);
    if (ZSTD_isError(packed_size)) {
        fmt::print("compress failed: {}\n", ZSTD_getErrorName(packed_size));
        return 1;
    }
    fmt::print("original:   {} bytes\n", text.size());
    fmt::print("compressed: {} bytes\n", packed_size);

    // the frame header remembers the original size
    unsigned long long original = ZSTD_getFrameContentSize(packed.data(), packed_size);
    fmt::print("frame says original was {} bytes\n", original);

    std::string back(original, '\0');
    size_t got = ZSTD_decompress(back.data(), back.size(), packed.data(), packed_size);
    if (ZSTD_isError(got)) {
        fmt::print("decompress failed: {}\n", ZSTD_getErrorName(got));
        return 1;
    }
    fmt::print("round trip ok: {}\n", back == text);
}
```

</CppRun>

Output:

```text
original:   4500 bytes
compressed: 66 bytes
frame says original was 4500 bytes
round trip ok: true
```

### 2. Querying version, levels, and worst-case bounds

Inspect the linked zstd version, supported compression level range, and `ZSTD_compressBound` overhead for different input sizes.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>

int main() {
    fmt::print("zstd version: {}\n", ZSTD_versionString());
    fmt::print("levels: min {}, default {}, max {}\n",
               ZSTD_minCLevel(), ZSTD_defaultCLevel(), ZSTD_maxCLevel());
    fmt::print("compressBound(0)      = {}\n", ZSTD_compressBound(0));
    fmt::print("compressBound(1000)   = {}\n", ZSTD_compressBound(1000));
    fmt::print("compressBound(1 MiB)  = {}\n", ZSTD_compressBound(1 << 20));
}
```

</CppRun>

Output:

```text
zstd version: 1.6.0
levels: min -131072, default 3, max 22
compressBound(0)      = 64
compressBound(1000)   = 1066
compressBound(1 MiB)  = 1052672
```

---

## Notes & gotchas

- **Always test `ZSTD_isError(result)`:** Error codes are encoded as huge `size_t` values. Passing an unchecked return value to `resize()` or pointer arithmetic will corrupt memory or crash.
- **Compression can slightly grow data:** `ZSTD_compressBound(n)` is always larger than `n` because incompressible inputs (random bytes, JPEG, encrypted data) add frame header overhead.
- **One-shot calls allocate internally:** `ZSTD_compress` creates and frees internal hash tables on every call—if you compress many buffers in a loop, reuse a `ZSTD_CCtx` instead.

---

## See also

- [Compression levels](/languages/cpp/zstd/02-levels) — choosing between fast negative levels, default `3`, and ultra levels
- [Contexts and RAII](/languages/cpp/zstd/03-contexts-and-raii) — reusing `ZSTD_CCtx` and `ZSTD_DCtx` with `std::unique_ptr`
- [Errors and pitfalls](/languages/cpp/zstd/06-errors-and-pitfalls) — checksums, decompression bombs, and common mistakes

## Official reference

- [zstd manual](https://facebook.github.io/zstd/zstd_manual.html)
- [zstd: Introduction](https://github.com/facebook/zstd#readme)
