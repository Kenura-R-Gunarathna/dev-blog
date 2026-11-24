---
title: "Errors and pitfalls"
date: 2026-11-09
description: "Reading zstd error names, checksums that catch corruption, and not trusting the size in a frame header."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Errors and pitfalls

In zstd, every failure comes back as a regular `size_t` return value rather than an exception. Catching errors properly, turning on frame checksums for stored data, and capping header-reported sizes before allocating will save you from silent corruption and decompression bombs.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>unsigned ZSTD_isError( size_t <i>code</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>const char* ZSTD_getErrorName( size_t <i>code</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>ZSTD_CCtx_setParameter( <i>cctx</i>, ZSTD_c_checksumFlag, 1 );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_compress2( ZSTD_CCtx* <i>cctx</i>, void* <i>dst</i>, size_t <i>dstCap</i>, const void* <i>src</i>, size_t <i>srcSize</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZSTD_isError(code)`** *(1)* — returns non-zero if a `size_t` returned by any zstd function represents an error rather than a byte count.
- **`ZSTD_getErrorName(code)`** *(2)* — converts an error `code` into a human-readable C string.
- **`ZSTD_c_checksumFlag`** *(3)* — enables a 32-bit content checksum (4 bytes per frame) so decompression detects corrupted bytes.
- **`ZSTD_compress2`** *(4)* — one-shot compression that honors parameters set on `cctx` via `ZSTD_CCtx_setParameter`.

---

## Explanation

Two safety features are opt-in or caller-managed in zstd:

1. **Checksums are off by default:** Without `ZSTD_c_checksumFlag`, a flipped bit in stored data may decompress "successfully" into silently wrong bytes. Enabling it costs only 4 bytes per frame and negligible CPU time.
2. **Frame headers are untrusted input:** `ZSTD_getFrameContentSize()` simply reads a number stored inside the compressed file. Because 50 MB of zeros compresses to ~1.5 KB, a tiny corrupted or malicious payload can claim a gigabyte-sized output—always validate the size against your own `max_size` **before** allocating.

---

## Examples

### 1. Common zstd errors and enabling frame checksums

Trigger five typical zstd errors on purpose, then enable `ZSTD_c_checksumFlag` to catch a flipped byte in the middle of a compressed frame.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    std::string text(5000, 'a');
    std::vector<char> packed(ZSTD_compressBound(text.size()));
    size_t n = ZSTD_compress(packed.data(), packed.size(), text.data(), text.size(), 3);

    // 1. output buffer too small
    std::vector<char> small(10);
    size_t r = ZSTD_compress(small.data(), small.size(), text.data(), text.size(), 3);
    fmt::print("too small output:   {}\n", ZSTD_getErrorName(r));

    // 2. data that is not zstd at all
    std::string junk = "this is not compressed data";
    std::string out(100, '\0');
    r = ZSTD_decompress(out.data(), out.size(), junk.data(), junk.size());
    fmt::print("not zstd:           {}\n", ZSTD_getErrorName(r));
    fmt::print("header size check:  {}\n",
               ZSTD_getFrameContentSize(junk.data(), junk.size()) == ZSTD_CONTENTSIZE_ERROR);

    // 3. truncated data
    r = ZSTD_decompress(out.data(), out.size(), packed.data(), n / 2);
    fmt::print("truncated:          {}\n", ZSTD_getErrorName(r));

    // 4. destination too small for the original
    std::string tiny(100, '\0');
    r = ZSTD_decompress(tiny.data(), tiny.size(), packed.data(), n);
    fmt::print("dest too small:     {}\n", ZSTD_getErrorName(r));

    // 5. a flipped byte: silent without a checksum
    ZSTD_CCtx* c = ZSTD_createCCtx();
    ZSTD_CCtx_setParameter(c, ZSTD_c_checksumFlag, 1);
    std::string varied;
    for (int i = 0; i < 2000; ++i) varied += char('a' + (i * 7 + i / 13) % 26);
    std::vector<char> with_sum(ZSTD_compressBound(varied.size()));
    size_t m = ZSTD_compress2(c, with_sum.data(), with_sum.size(), varied.data(), varied.size());
    with_sum[m / 2] ^= 0x55;   // corrupt a byte in the middle
    std::string back(varied.size(), '\0');
    r = ZSTD_decompress(back.data(), back.size(), with_sum.data(), m);
    fmt::print("corrupted byte:     {}\n", ZSTD_isError(r) ? ZSTD_getErrorName(r) : "NOT DETECTED");
    ZSTD_freeCCtx(c);
}
```

</CppRun>

Output:

```text
too small output:   Destination buffer is too small
not zstd:           Unknown frame descriptor
header size check:  true
truncated:          Src size is incorrect
dest too small:     Destination buffer is too small
corrupted byte:     Restored data doesn't match checksum
```

### 2. Capping header size before allocating (`safe_decompress`)

Reject payloads whose claimed uncompressed size exceeds your application's limit before allocating any memory.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <optional>
#include <string>
#include <vector>

// Never trust the size written in the header of data you did not produce.
std::optional<std::string> safe_decompress(const std::vector<char>& packed, size_t max_size) {
    auto size = ZSTD_getFrameContentSize(packed.data(), packed.size());
    if (size == ZSTD_CONTENTSIZE_ERROR || size == ZSTD_CONTENTSIZE_UNKNOWN) return std::nullopt;
    if (size > max_size) return std::nullopt;   // reject BEFORE allocating
    std::string out(size, '\0');
    size_t n = ZSTD_decompress(out.data(), out.size(), packed.data(), packed.size());
    if (ZSTD_isError(n)) return std::nullopt;
    return out;
}

int main() {
    // 50 MB of zeros squeeze down to a few KB: a tiny file can claim a huge size
    std::string zeros(50'000'000, '\0');
    std::vector<char> packed(ZSTD_compressBound(zeros.size()));
    size_t n = ZSTD_compress(packed.data(), packed.size(), zeros.data(), zeros.size(), 3);
    packed.resize(n);

    fmt::print("compressed size: {} bytes\n", n);
    fmt::print("header claims:   {} bytes\n", ZSTD_getFrameContentSize(packed.data(), packed.size()));

    auto strict = safe_decompress(packed, 1'000'000);      // limit: 1 MB
    auto lenient = safe_decompress(packed, 100'000'000);   // limit: 100 MB
    fmt::print("limit 1 MB:   {}\n", strict ? "accepted" : "rejected");
    fmt::print("limit 100 MB: {}\n", lenient ? "accepted" : "rejected");
}
```

</CppRun>

Output:

```text
compressed size: 1547 bytes
header claims:   50000000 bytes
limit 1 MB:   rejected
limit 100 MB: accepted
```

---

## Notes & gotchas

- **Never skip `ZSTD_isError` or header limits:** An error code is a huge `size_t` that will overflow buffers if used as a length, and an uncapped `ZSTD_getFrameContentSize` on untrusted data invites out-of-memory crashes.
- **Turn on checksums for stored data:** Enable `ZSTD_c_checksumFlag` whenever compressed frames go to disk or over an unreliable transport, and handle `ZSTD_CONTENTSIZE_UNKNOWN` when reading streamed frames.
- **Don't share contexts or leak C handles:** `ZSTD_CCtx` and `ZSTD_DCtx` are not thread-safe (use one per thread), and all C handles (`CCtx`, `DCtx`, `CDict`, `DDict`) should be wrapped in `std::unique_ptr` with custom deleters.
- **Know compression's limits:** Past level ~19, extra CPU time rarely pays off; already-compressed data (JPEG, MP4, encrypted bytes) can grow slightly; and losing a dictionary makes dictionary-compressed data permanently unreadable.

---

## See also

- [Compress and decompress a buffer](/languages/cpp/zstd/01-compress-and-decompress) — basic one-shot API and `ZSTD_compressBound`
- [Contexts and RAII](/languages/cpp/zstd/03-contexts-and-raii) — thread-local contexts and `std::unique_ptr` deleters
- [Streaming](/languages/cpp/zstd/04-streaming) — handling `ZSTD_CONTENTSIZE_UNKNOWN` and chunked I/O

## Official reference

- [zstd manual, error handling](https://facebook.github.io/zstd/zstd_manual.html)
