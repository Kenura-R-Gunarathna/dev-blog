---
title: "Streaming"
date: 2026-11-09
description: "ZSTD_compressStream2 and ZSTD_decompressStream with in and out buffers, and why streamed frames may not know their size."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Streaming

One-shot compression requires the entire input to fit in memory at once. For files, network sockets, or large tables, zstd's **streaming** API lets you feed input in arbitrary chunks and drain output in fixed-size chunks.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>ZSTD_inBuffer <i>in</i>{ <i>src_ptr</i>, <i>src_size</i>, 0 }; &nbsp; ZSTD_outBuffer <i>out</i>{ <i>dst_ptr</i>, <i>dst_size</i>, 0 };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_compressStream2( ZSTD_CCtx* <i>cctx</i>, ZSTD_outBuffer* <i>out</i>, ZSTD_inBuffer* <i>in</i>, ZSTD_EndDirective <i>mode</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_decompressStream( ZSTD_DCtx* <i>dctx</i>, ZSTD_outBuffer* <i>out</i>, ZSTD_inBuffer* <i>in</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_CCtx_setPledgedSrcSize( ZSTD_CCtx* <i>cctx</i>, unsigned long long <i>pledgedSrcSize</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZSTD_inBuffer` / `ZSTD_outBuffer`** *(1)* — lightweight `{ ptr, size, pos }` views; each streaming call advances `in.pos` (bytes consumed) and `out.pos` (bytes produced).
- **`mode`** *(2)* — pass `ZSTD_e_continue` while more input is coming, and `ZSTD_e_end` on the final chunk to flush and close the frame.
- **`ZSTD_decompressStream`** *(3)* — consumes from `in` and writes uncompressed bytes into `out`; call in a loop until `in.pos == in.size`.
- **`ZSTD_CCtx_setPledgedSrcSize`** *(4)* — optional promise of the total uncompressed byte count so zstd can write the content size into the frame header up front.

---

## Explanation

Because the output buffer has a fixed size (recommended: `ZSTD_CStreamOutSize()` and `ZSTD_DStreamOutSize()`), a single input chunk may take multiple streaming calls to drain. On the final chunk (`ZSTD_e_end`), `ZSTD_compressStream2()` returns how many bytes are still buffered internally—keep calling it until it returns `0`.

The compressor and decompressor are completely decoupled in chunk size: you can compress in 1,000-byte chunks and decompress 64 bytes at a time.

---

## Examples

### 1. Streaming compression and decompression in chunks

Compress a large string 1,000 bytes at a time and decompress it back 64 bytes at a time using `ZSTD_compressStream2` and `ZSTD_decompressStream`.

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

void check(size_t code) {
    if (ZSTD_isError(code)) throw std::runtime_error(ZSTD_getErrorName(code));
}

// compress in small pieces, as if the data arrived from a socket or a file
std::vector<char> compress_stream(const std::string& input, size_t chunk) {
    std::unique_ptr<ZSTD_CCtx, CCtxDeleter> cctx(ZSTD_createCCtx());
    std::vector<char> result;
    std::vector<char> buf(ZSTD_CStreamOutSize());

    for (size_t pos = 0;;) {
        size_t n = std::min(chunk, input.size() - pos);
        bool last = (pos + n >= input.size());
        ZSTD_inBuffer in{input.data() + pos, n, 0};
        ZSTD_EndDirective mode = last ? ZSTD_e_end : ZSTD_e_continue;

        size_t remaining;
        do {
            ZSTD_outBuffer out{buf.data(), buf.size(), 0};
            remaining = ZSTD_compressStream2(cctx.get(), &out, &in, mode);
            check(remaining);
            result.insert(result.end(), buf.data(), buf.data() + out.pos);
        } while (last ? remaining != 0 : in.pos != in.size);   // e_end: until fully flushed

        if (last) break;
        pos += n;
    }
    return result;
}

std::string decompress_stream(const std::vector<char>& packed, size_t chunk) {
    std::unique_ptr<ZSTD_DCtx, DCtxDeleter> dctx(ZSTD_createDCtx());
    std::string result;
    std::vector<char> buf(ZSTD_DStreamOutSize());

    for (size_t pos = 0; pos < packed.size();) {
        size_t n = std::min(chunk, packed.size() - pos);
        ZSTD_inBuffer in{packed.data() + pos, n, 0};
        while (in.pos < in.size) {
            ZSTD_outBuffer out{buf.data(), buf.size(), 0};
            check(ZSTD_decompressStream(dctx.get(), &out, &in));
            result.append(buf.data(), out.pos);
        }
        pos += n;
    }
    return result;
}

int main() {
    std::string text;
    for (int i = 0; i < 20000; ++i) text += fmt::format("line {} of the stream\n", i % 50);

    auto packed = compress_stream(text, 1000);        // fed 1000 bytes at a time
    auto back = decompress_stream(packed, 64);        // read back 64 bytes at a time

    fmt::print("input:      {} bytes\n", text.size());
    fmt::print("compressed: {} bytes\n", packed.size());
    fmt::print("round trip: {}\n", back == text);
}
```

</CppRun>

Output:

```text
input:      436000 bytes
compressed: 187 bytes
round trip: true
```

### 2. Streamed frames and `ZSTD_CCtx_setPledgedSrcSize`

Unlike one-shot calls, streaming does not know the total input size when writing the frame header unless you promise it up front.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <string>
#include <vector>

// compress `text` in two calls (like streaming from two reads) and report what the header says
unsigned long long header_size(const std::string& text, bool pledge) {
    ZSTD_CCtx* c = ZSTD_createCCtx();
    if (pledge) ZSTD_CCtx_setPledgedSrcSize(c, text.size());   // promise the total size

    std::vector<char> out_buf(ZSTD_compressBound(text.size()));
    ZSTD_outBuffer out{out_buf.data(), out_buf.size(), 0};

    size_t half = text.size() / 2;
    ZSTD_inBuffer first{text.data(), half, 0};
    ZSTD_compressStream2(c, &out, &first, ZSTD_e_continue);
    ZSTD_inBuffer second{text.data() + half, text.size() - half, 0};
    ZSTD_compressStream2(c, &out, &second, ZSTD_e_end);

    auto size = ZSTD_getFrameContentSize(out_buf.data(), out.pos);
    ZSTD_freeCCtx(c);
    return size;
}

int main() {
    std::string text(10000, 'x');

    auto a = header_size(text, false);
    fmt::print("two calls, no promise: size is unknown = {}\n", a == ZSTD_CONTENTSIZE_UNKNOWN);

    auto b = header_size(text, true);
    fmt::print("two calls, with ZSTD_CCtx_setPledgedSrcSize: header says {}\n", b);
}
```

</CppRun>

Output:

```text
two calls, no promise: size is unknown = true
two calls, with ZSTD_CCtx_setPledgedSrcSize: header says 10000
```

---

## Notes & gotchas

- **Streamed frames may report `ZSTD_CONTENTSIZE_UNKNOWN`:** One-shot decompressors that size their buffer from `ZSTD_getFrameContentSize` will fail on unpledged streams. Either call `ZSTD_CCtx_setPledgedSrcSize` when compressing or decompress with `ZSTD_decompressStream`.
- **Always flush `ZSTD_e_end` until `remaining == 0`:** Stopping after `in.pos == in.size` can leave the frame trailer stuck inside zstd's internal buffer, producing a truncated stream.
- **Chunk sizes are independent:** The decompressor never needs to match the chunk boundaries used during compression.

---

## See also

- [Compress and decompress a buffer](/languages/cpp/zstd/01-compress-and-decompress) — one-shot compression when the whole buffer fits in RAM
- [Contexts and RAII](/languages/cpp/zstd/03-contexts-and-raii) — wrapping `ZSTD_CCtx` and `ZSTD_DCtx` in `std::unique_ptr`
- [Errors and pitfalls](/languages/cpp/zstd/06-errors-and-pitfalls) — handling `ZSTD_CONTENTSIZE_UNKNOWN`, checksums, and limits

## Official reference

- [zstd manual, streaming compression](https://facebook.github.io/zstd/zstd_manual.html)
- [zstd manual, streaming decompression](https://facebook.github.io/zstd/zstd_manual.html)
