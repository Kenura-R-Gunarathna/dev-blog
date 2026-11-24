---
title: "Compression levels"
date: 2026-11-09
description: "How zstd's compression levels — from negative fast modes to the default 3 and ultra levels up to 22 — affect output size."
tags: [cpp, zstd]
lang: cpp
topic: compression
---

# Compression levels

The final argument to `ZSTD_compress()` is an integer compression level that trades CPU time for smaller output. Crucially, **decompression speed barely changes** across levels, making zstd ideal for data written once and read many times.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>int ZSTD_minCLevel( void );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>int ZSTD_defaultCLevel( void );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>int ZSTD_maxCLevel( void );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>ZSTD_compress( <i>dst</i>, <i>dstCapacity</i>, <i>src</i>, <i>srcSize</i>, <i>level</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`ZSTD_minCLevel()`** *(1)* — lowest supported level (negative values enable ultra-fast modes that sacrifice ratio for speed).
- **`ZSTD_defaultCLevel()`** *(2)* — library default (`3`); passing `0` as `level` also selects this default.
- **`ZSTD_maxCLevel()`** *(3)* — highest supported level (`22`); levels `20`–`22` are "ultra" levels that also require more memory.
- **`level`** *(4)* — integer level passed to `ZSTD_compress`, `ZSTD_compressCCtx`, or `ZSTD_CCtx_setParameter(..., ZSTD_c_compressionLevel, level)`.

---

## Explanation

Higher compression levels spend more CPU time searching further back in the input for repeated patterns. In practice, levels `1`–`3` give a strong balance for hot data written constantly, while levels `9`–`19` suit cold or archival data written rarely. Negative levels (`-1`, `-5`, etc.) are useful when CPU is tight and you still want quick shrinkage.

---

## Examples

### 1. Querying the runtime level scale

Check the default, maximum, and negative level support exposed by the linked zstd library.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>

int main() {
    fmt::print("default level:       {}\n", ZSTD_defaultCLevel());
    fmt::print("max level:           {}\n", ZSTD_maxCLevel());
    fmt::print("supports negative:   {}\n", ZSTD_minCLevel() < 0);
}
```

</CppRun>

Output:

```text
default level:       3
max level:           22
supports negative:   true
```

### 2. Fast and default levels (-5 to 3)

Compare compressed output sizes on 5,000 deterministic log lines across negative and low positive levels.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <random>
#include <string>
#include <vector>

std::string make_log_lines(int n) {
    std::mt19937 rng(1);
    const char* levels[] = {"INFO", "WARN", "ERROR"};
    const char* hosts[] = {"db-1", "db-2", "web-1", "web-2"};
    std::string s;
    for (int i = 0; i < n; ++i) {
        s += fmt::format("2026-11-09 12:{:02}:{:02} [{}] {} request {} took {} ms\n",
                         i / 60 % 60, i % 60, levels[rng() % 3], hosts[rng() % 4],
                         rng() % 100000, rng() % 500);
    }
    return s;
}

size_t compressed_size(const std::string& in, int level) {
    std::vector<char> out(ZSTD_compressBound(in.size()));
    return ZSTD_compress(out.data(), out.size(), in.data(), in.size(), level);
}

int main() {
    std::string data = make_log_lines(5000);
    fmt::print("input: {} bytes\n\n", data.size());
    fmt::print("{:>6} {:>12} {:>8}\n", "level", "compressed", "ratio");

    for (int level : {-5, -1, 1, 3}) {
        size_t c = compressed_size(data, level);
        fmt::print("{:>6} {:>12} {:>7.2f}x\n", level, c, double(data.size()) / c);
    }
}
```

</CppRun>

Output:

```text
input: 292555 bytes

 level   compressed    ratio
    -5        89635    3.26x
    -1        67842    4.31x
     1        53978    5.42x
     3        53911    5.43x
```

### 3. High and ultra levels (9 to 22)

Push the same dataset through higher levels up to `22` to see diminishing returns.

<CppRun>

```cpp
#include <zstd.h>
#include <fmt/core.h>
#include <random>
#include <string>
#include <vector>

std::string make_log_lines(int n) {
    std::mt19937 rng(1);
    const char* levels[] = {"INFO", "WARN", "ERROR"};
    const char* hosts[] = {"db-1", "db-2", "web-1", "web-2"};
    std::string s;
    for (int i = 0; i < n; ++i) {
        s += fmt::format("2026-11-09 12:{:02}:{:02} [{}] {} request {} took {} ms\n",
                         i / 60 % 60, i % 60, levels[rng() % 3], hosts[rng() % 4],
                         rng() % 100000, rng() % 500);
    }
    return s;
}

size_t compressed_size(const std::string& in, int level) {
    std::vector<char> out(ZSTD_compressBound(in.size()));
    return ZSTD_compress(out.data(), out.size(), in.data(), in.size(), level);
}

int main() {
    std::string data = make_log_lines(5000);
    fmt::print("input: {} bytes\n\n", data.size());
    fmt::print("{:>6} {:>12} {:>8}\n", "level", "compressed", "ratio");

    for (int level : {9, 15, 19, 22}) {
        size_t c = compressed_size(data, level);
        fmt::print("{:>6} {:>12} {:>7.2f}x\n", level, c, double(data.size()) / c);
    }
}
```

</CppRun>

Output:

```text
input: 292555 bytes

 level   compressed    ratio
     9        43802    6.68x
    15        43420    6.74x
    19        37828    7.73x
    22        37833    7.73x
```

---

## Notes & gotchas

- **Higher levels aren't guaranteed to be smaller:** On the log data above, level `22` (`37,833` bytes) is slightly *larger* than level `19` (`37,828` bytes) while costing far more CPU time.
- **Ultra levels (`20`–`22`) use significantly more memory:** Both compression and decompression windows grow at ultra levels, which matters in memory-constrained services.
- **Benchmark on your own data:** Compression speed and ratio depend heavily on your hardware and payload shape. Use `1`–`3` as a starting point for hot data and `9`+ for cold data, then measure.

---

## See also

- [Compress and decompress a buffer](/languages/cpp/zstd/01-compress-and-decompress) — one-shot compression and error checking
- [Contexts and RAII](/languages/cpp/zstd/03-contexts-and-raii) — reusing `ZSTD_CCtx` when compressing many blocks
- [Dictionaries for small data](/languages/cpp/zstd/05-dictionaries) — boosting compression ratio on tiny records

## Official reference

- [zstd manual, compression levels](https://facebook.github.io/zstd/zstd_manual.html)
