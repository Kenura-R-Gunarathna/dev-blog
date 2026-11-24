---
title: "Random number generation (<random>)"
date: 2026-11-24
description: "Why rand() is flawed and how to generate unbiased random numbers in C++ with std::random_device, std::mt19937, distributions, and deterministic test seeds."
tags: [cpp, stdlib, numerics, random]
lang: cpp
topic: stdlib
---

# Random number generation (`<random>`) <span class="std-badge">since C++11</span>

`<random>` replaces C's legacy `rand()` with a clean, composable architecture that separates **seed sources** (`std::random_device`), **pseudo-random engines** (`std::mt19937`), and **statistical distributions** (`uniform_int_distribution`, `uniform_real_distribution`, `normal_distribution`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::random_device <i>rd</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::mt19937 <i>rng</i>(<i>seed</i>); &nbsp;// e.g. rd() or a fixed integer</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::uniform_int_distribution&lt;int&gt; <i>dist</i>(<i>lo</i>, <i>hi</i>);</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::uniform_real_distribution&lt;double&gt; <i>dist</i>(<i>lo</i>, <i>hi</i>);</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++11</span></span>
  </div>
  <div class="syntax-row">
    <code>std::normal_distribution&lt;double&gt; <i>dist</i>(<i>mean</i>, <i>stddev</i>);</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++11</span></span>
  </div>
</div>

- **`std::random_device`** *(1)* — non-deterministic hardware/OS entropy source used to seed an engine once at startup.
- **`std::mt19937`** *(2)* — 32-bit Mersenne Twister pseudo-random number engine (use `std::mt19937_64` for 64-bit values).
- **`uniform_int_distribution`** *(3)* — produces integers uniformly in the **closed** interval `[lo, hi]` (both endpoints included).
- **`uniform_real_distribution`** *(4)* — produces floating-point numbers uniformly in the **half-open** interval `[lo, hi)` (`hi` excluded).
- **`normal_distribution`** *(5)* — produces floating-point numbers following a Gaussian bell curve with the given `mean` and `stddev`.

---

## Explanation

### Why `std::rand()` is flawed
Avoid `std::rand()` in modern C++:
1. **Tiny range:** `RAND_MAX` is only guaranteed to be at least `32767` (and is still `32767` on Windows/MSVC).
2. **Modulo bias:** Writing `std::rand() % 6` skews the lower outcomes whenever `RAND_MAX + 1` is not evenly divisible by `6`.
3. **Poor statistical quality:** Classic LCG implementations have weak low-order bits (alternating even/odd).
4. **Hidden global state:** `srand()` / `rand()` share global mutable state, making multi-threaded code racy and unit tests hard to isolate.

### Engine + Distribution
`<random>` fixes all four issues by splitting the job in two:
- An **engine** (`std::mt19937`) owns its own state and produces raw uniform unsigned bits quickly.
- A **distribution** (`dist(rng)`) transforms those raw bits into the exact range and probability shape you need — with zero modulo bias.

For **production**, seed the engine from `std::random_device`. For **unit tests and simulations**, pass a fixed constant seed (like `std::mt19937 rng(42);`) so every run reproduces the exact same sequence.

---

## Examples

### 1. Non-deterministic seeding with `std::random_device`

Use `std::random_device` to seed `std::mt19937`, then draw from `uniform_int_distribution` and `uniform_real_distribution`:

<CppRun>

```cpp
#include <iomanip>
#include <iostream>
#include <random>

int main() {
    std::random_device rd;
    std::mt19937 rng(rd());

    std::uniform_int_distribution<int> die(1, 6);
    std::uniform_real_distribution<double> prob(0.0, 1.0);

    std::cout << "5 dice rolls: ";
    for (int i = 0; i < 5; ++i) {
        std::cout << die(rng) << (i < 4 ? ' ' : '\n');
    }

    std::cout << std::fixed << std::setprecision(4);
    std::cout << "Random probability in [0, 1): " << prob(rng) << '\n';
}
```

</CppRun>

Sample output (varies on each run):

```text
5 dice rolls: 4 1 6 2 5
Random probability in [0, 1): 0.7318
```

### 2. Deterministic seeding for reproducible tests

Passing a fixed seed guarantees identical outputs across runs, which is essential for unit tests, benchmarks, and debugging:

<CppRun>

```cpp
#include <iostream>
#include <random>
#include <vector>

std::vector<int> sample_ids(std::uint32_t seed, int count) {
    std::mt19937 rng(seed);
    std::uniform_int_distribution<int> dist(100, 999);

    std::vector<int> out;
    out.reserve(count);
    for (int i = 0; i < count; ++i) {
        out.push_back(dist(rng));
    }
    return out;
}

int main() {
    auto run1 = sample_ids(42, 5);
    auto run2 = sample_ids(42, 5);

    std::cout << "run1 == run2? " << (run1 == run2 ? "true" : "false") << '\n';
    std::cout << "values: ";
    for (int v : run1) {
        std::cout << v << ' ';
    }
    std::cout << '\n';
}
```

</CppRun>

Output (Apple Clang / `libc++`):

```text
run1 == run2? true
values: 202 535 960 370 206 
```

### 3. Gaussian samples with `std::normal_distribution`

Simulate sensor noise with mean `100.0` and standard deviation `5.0`, and verify the sample mean over 10,000 draws:

<CppRun>

```cpp
#include <iomanip>
#include <iostream>
#include <random>

int main() {
    std::mt19937 rng(12345);
    std::normal_distribution<double> dist(100.0, 5.0);

    constexpr int N = 10000;
    double sum = 0.0;
    int within_1_sigma = 0;

    for (int i = 0; i < N; ++i) {
        double x = dist(rng);
        sum += x;
        if (x >= 95.0 && x <= 105.0) {
            ++within_1_sigma;
        }
    }

    std::cout << std::fixed << std::setprecision(2);
    std::cout << "Sample mean:     " << (sum / N) << '\n';
    std::cout << "Within 1 sigma:  " << (100.0 * within_1_sigma / N) << "%\n";
}
```

</CppRun>

Output (Apple Clang / `libc++`):

```text
Sample mean:     99.97
Within 1 sigma:  67.49%
```

---

## Notes & gotchas

- **Never re-seed inside a loop:** Creating `std::mt19937 rng(rd());` on every call is slow and wastes OS entropy. Create the engine once (or `thread_local std::mt19937 rng{std::random_device{}()};`) and pass it by reference.
- **Closed vs. half-open intervals:** `uniform_int_distribution(1, 6)` can return `6`, whereas `uniform_real_distribution(0.0, 1.0)` returns values strictly less than `1.0`.
- **Not cryptographically secure:** `std::mt19937` is great for simulations, games, and tests, but its internal state can be reconstructed from 624 outputs. For keys, tokens, or passwords, use a cryptographic library (OpenSSL, libsodium, or OS CSPRNG APIs).
- **Distribution portability:** While `std::mt19937` outputs are standardized across compilers for a given seed, the exact algorithm inside distributions (`uniform_int_distribution`, `normal_distribution`) can differ slightly between `libc++`, `libstdc++`, and MSVC STL.

---

## See also

- [Math functions and constants (`<cmath>`, `<numbers>`)](/languages/cpp/stdlib/numerics/01-math-and-constants) — rounding, interpolation, and constants
- [Vector algorithms](/languages/cpp/vector/04-algorithms) — shuffling a vector with `std::shuffle(v.begin(), v.end(), rng)`
- [Numeric algorithms (`<numeric>`)](/languages/cpp/stdlib/numerics/04-numeric-algorithms) — aggregating random samples with `std::accumulate` and `std::reduce`

## Official reference

- [cppreference: Pseudo-random number generation (`<random>`)](https://cppreference.com/cpp/numeric/random)
- [cppreference: `std::random_device`](https://cppreference.com/cpp/numeric/random/random_device)
- [cppreference: `std::mersenne_twister_engine` (`mt19937`)](https://cppreference.com/cpp/numeric/random/mersenne_twister_engine)
- [cppreference: `std::uniform_int_distribution`](https://cppreference.com/cpp/numeric/random/uniform_int_distribution)
- [cppreference: `std::normal_distribution`](https://cppreference.com/cpp/numeric/random/normal_distribution)
