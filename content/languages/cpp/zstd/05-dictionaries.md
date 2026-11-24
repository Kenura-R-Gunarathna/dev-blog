---
title: "Dictionaries for small data"
date: 2026-11-09
description: "Training a zstd dictionary with ZDICT_trainFromBuffer and compressing tiny records with ZSTD_CDict and ZSTD_DDict."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Dictionaries for small data

An 80-byte JSON record has almost no internal repetition, so plain compression often makes it slightly *larger* once frame headers are added. A zstd **dictionary** learns the shared field names and patterns across thousands of similar records so every tiny record compresses dramatically better.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>size_t ZDICT_trainFromBuffer( void* <i>dictBuf</i>, size_t <i>dictCap</i>, const void* <i>samples</i>, const size_t* <i>sizes</i>, unsigned <i>nbSamples</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>ZSTD_CDict* ZSTD_createCDict( const void* <i>dict</i>, size_t <i>dictSize</i>, int <i>level</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_compress_usingCDict( ZSTD_CCtx* <i>cctx</i>, void* <i>dst</i>, size_t <i>dstCap</i>, const void* <i>src</i>, size_t <i>srcSize</i>, const ZSTD_CDict* <i>cdict</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>size_t ZSTD_decompress_usingDDict( ZSTD_DCtx* <i>dctx</i>, void* <i>dst</i>, size_t <i>dstCap</i>, const void* <i>src</i>, size_t <i>srcSize</i>, const ZSTD_DDict* <i>ddict</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZDICT_trainFromBuffer`** *(1)* — from `<zdict.h>`; trains a dictionary into `dictBuf` from `nbSamples` records packed back-to-back in `samples`, with `sizes[i]` giving each sample's byte length. Check errors with `ZDICT_isError` / `ZDICT_getErrorName`.
- **`ZSTD_createCDict` / `ZSTD_createDDict`** *(2)* — pre-digest the raw dictionary bytes into reusable compression and decompression handles (freed with `ZSTD_freeCDict` / `ZSTD_freeDDict`).
- **`ZSTD_compress_usingCDict`** *(3)* — compresses a single record using a `ZSTD_CCtx` and pre-digested `ZSTD_CDict`.
- **`ZSTD_decompress_usingDDict`** *(4)* — decompresses a dictionary-compressed record using a `ZSTD_DCtx` and matching `ZSTD_DDict`.

---

## Explanation

Dictionaries shine when records are small (under a few KB) and share a similar structure—such as JSON payloads, log lines, database rows, or small pages. They offer little benefit on large blocks because a big block already has enough internal repetition for zstd to learn on its own.

In production, you train the dictionary offline once on a few thousand representative samples, save the resulting bytes alongside your schema or storage format, and load them into a `ZSTD_CDict` / `ZSTD_DDict` at startup.

---

## Examples

### 1. Training a dictionary from sample records

Pack 2,000 sample JSON records into one contiguous buffer, record their lengths in `sizes`, and train a 4 KB dictionary with `ZDICT_trainFromBuffer`.

<CppRun>

```cpp
#include <zdict.h>
#include <fmt/core.h>
#include <random>
#include <string>
#include <vector>

std::string make_record(std::mt19937& rng) {
    const char* names[] = {"alice", "bob", "carol", "dave", "erin"};
    const char* cities[] = {"Colombo", "Kandy", "Galle", "Jaffna"};
    return fmt::format(
        R"({{"type":"user","id":{},"name":"{}","city":"{}","active":{},"score":{}}})",
        rng() % 100000, names[rng() % 5], cities[rng() % 4],
        (rng() % 2) ? "true" : "false", rng() % 1000);
}

int main() {
    std::mt19937 rng(7);

    // Pack training samples back-to-back; sizes records the length of each one
    std::string samples;
    std::vector<size_t> sizes;
    for (int i = 0; i < 2000; ++i) {
        std::string r = make_record(rng);
        samples += r;
        sizes.push_back(r.size());
    }

    std::vector<char> dict(4096);   // target dictionary capacity
    size_t dict_size = ZDICT_trainFromBuffer(dict.data(), dict.size(),
                                             samples.data(), sizes.data(), sizes.size());
    if (ZDICT_isError(dict_size)) {
        fmt::print("training failed: {}\n", ZDICT_getErrorName(dict_size));
        return 1;
    }

    fmt::print("trained on {} samples -> dictionary size: {} bytes\n",
               sizes.size(), dict_size);
}
```

</CppRun>

Output:

```text
trained on 2000 samples -> dictionary size: 4096 bytes
```

### 2. Compressing and decompressing with `CDict` and `DDict`

Load the trained dictionary into `ZSTD_CDict` and `ZSTD_DDict`, then compare compression on 1,000 brand-new records held out from training.

<CppRun>

```cpp
#include <zstd.h>
#include <zdict.h>
#include <fmt/core.h>
#include <random>
#include <string>
#include <vector>

std::string make_record(std::mt19937& rng) {
    const char* names[] = {"alice", "bob", "carol", "dave", "erin"};
    const char* cities[] = {"Colombo", "Kandy", "Galle", "Jaffna"};
    return fmt::format(
        R"({{"type":"user","id":{},"name":"{}","city":"{}","active":{},"score":{}}})",
        rng() % 100000, names[rng() % 5], cities[rng() % 4],
        (rng() % 2) ? "true" : "false", rng() % 1000);
}

int main() {
    std::mt19937 rng(7);

    // 1. Train on 2000 sample records
    std::string samples;
    std::vector<size_t> sizes;
    for (int i = 0; i < 2000; ++i) {
        std::string r = make_record(rng);
        samples += r;
        sizes.push_back(r.size());
    }

    std::vector<char> dict(4096);
    size_t dict_size = ZDICT_trainFromBuffer(dict.data(), dict.size(),
                                             samples.data(), sizes.data(), sizes.size());

    ZSTD_CDict* cdict = ZSTD_createCDict(dict.data(), dict_size, 3);
    ZSTD_DDict* ddict = ZSTD_createDDict(dict.data(), dict_size);
    ZSTD_CCtx* cctx = ZSTD_createCCtx();
    ZSTD_DCtx* dctx = ZSTD_createDCtx();

    // 2. Measure on 1000 NEW records the dictionary has never seen
    size_t total_plain = 0, total_nodict = 0, total_dict = 0;
    bool all_ok = true;
    for (int i = 0; i < 1000; ++i) {
        std::string rec = make_record(rng);
        std::vector<char> a(ZSTD_compressBound(rec.size())), b(a.size());

        size_t na = ZSTD_compress(a.data(), a.size(), rec.data(), rec.size(), 3);
        size_t nb = ZSTD_compress_usingCDict(cctx, b.data(), b.size(),
                                             rec.data(), rec.size(), cdict);

        std::string back(rec.size(), '\0');
        size_t got = ZSTD_decompress_usingDDict(dctx, back.data(), back.size(),
                                                b.data(), nb, ddict);
        all_ok = all_ok && !ZSTD_isError(got) && back == rec;

        total_plain += rec.size();
        total_nodict += na;
        total_dict += nb;
    }

    fmt::print("1000 small records, {} bytes in total\n", total_plain);
    fmt::print("  no dictionary:   {:>6} bytes ({:.2f}x)\n",
               total_nodict, double(total_plain) / total_nodict);
    fmt::print("  with dictionary: {:>6} bytes ({:.2f}x)\n",
               total_dict, double(total_plain) / total_dict);
    fmt::print("  round trips ok:  {}\n", all_ok);

    ZSTD_freeCDict(cdict); ZSTD_freeDDict(ddict);
    ZSTD_freeCCtx(cctx);   ZSTD_freeDCtx(dctx);
}
```

</CppRun>

Output:

```text
1000 small records, 82262 bytes in total
  no dictionary:    85486 bytes (0.96x)
  with dictionary:  32971 bytes (2.49x)
  round trips ok:  true
```

---

## Notes & gotchas

- **Never lose the dictionary:** Decompression requires the **exact same dictionary** used during compression. Store a dictionary ID alongside your compressed records and keep old dictionaries around as long as old data exists.
- **Evaluate on held-out records:** Always measure compression ratio on records that were *not* in the training set, and retrain if your data schema shifts significantly.
- **Share read-only `CDict`/`DDict` across threads:** Unlike `ZSTD_CCtx` and `ZSTD_DCtx`, a created `ZSTD_CDict` or `ZSTD_DDict` is immutable and can be safely shared across threads (each thread still uses its own context).

---

## See also

- [Compress and decompress a buffer](/languages/cpp/zstd/01-compress-and-decompress) — plain one-shot compression
- [Contexts and RAII](/languages/cpp/zstd/03-contexts-and-raii) — wrapping zstd handles (`CCtx`, `DCtx`, `CDict`, `DDict`) in `std::unique_ptr`
- [Errors and pitfalls](/languages/cpp/zstd/06-errors-and-pitfalls) — checksums, error handling, and common zstd traps

## Official reference

- [zstd manual, dictionary builder](https://facebook.github.io/zstd/zstd_manual.html)
- [zstd README: Dictionary compression](https://github.com/facebook/zstd#dictionary-compression-how-to)
