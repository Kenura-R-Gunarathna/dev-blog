---
title: "Synchronized output and std::print"
date: 2026-11-24
description: "Preventing interleaved multi-threaded stream output with C++20 std::osyncstream (<syncstream>), plus a bridge to C++23 std::print and std::println (<print>)."
tags: [cpp, stdlib, io, syncstream, print, cpp20, cpp23]
lang: cpp
topic: stdlib
---

# Synchronized output and `std::print`

Writing a chained expression like `std::cout << "Worker " << id << ": done\n"` from multiple threads is technically free of undefined behavior, yet the characters from different threads still **interleave mid-line** (`Worker Worker 21: done`). C++20's **`std::osyncstream`** (`<syncstream>`) fixes this by buffering each thread's output and emitting it atomically, while C++23's **`<print>`** replaces verbose `<<` chains altogether.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::osyncstream( <i>ostream</i> ) &lt;&lt; <i>args</i>...;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::osyncstream <i>sync_out</i>( <i>ostream</i> ); &nbsp; <i>sync_out</i>.emit();</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code>std::print( <i>fmt-string</i>, <i>args</i>... );</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++23</span></span>
  </div>
  <div class="syntax-row">
    <code>std::println( <i>stream</i>, <i>fmt-string</i>, <i>args</i>... );</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++23</span></span>
  </div>
</div>

- **Temporary `std::osyncstream(ostream)`** *(1)* — accumulates every `<<` in the full expression into a private buffer, then atomically transfers the whole buffer to `ostream` when the temporary is destroyed at the `;`.
- **Named `std::osyncstream` + `.emit()`** *(2)* — keeps buffering across multiple statements and flushes atomically either when `.emit()` is called or when `sync_out` leaves scope.
- **`std::print` / `std::println`** *(3, 4)* — formats with compile-time-checked `{}` placeholders and writes directly to `stdout`, a `FILE*`, or any `std::ostream&` (with a trailing `'\n'` for `println`).

---

## Explanation

Each `<<` call on `std::cout` is individually synchronized, so concurrent calls do not corrupt internal stream state — **but** the OS scheduler can still preempt a thread *between* two `<<` operators:

- Thread 1 runs `std::cout << "[T1] "`
- Thread 2 runs `std::cout << "[T2] finished\n"`
- Thread 1 resumes `<< "finished\n"`
- Result: `[T1] [T2] finished` followed by `finished` on the next line.

`std::osyncstream` wraps any `std::ostream` (`std::cout`, `std::cerr`, `std::ofstream`, etc.) with a thread-local internal buffer (`std::syncbuf`). All writes go into that private buffer; when the `osyncstream` is destroyed (or `.emit()` is called), the runtime acquires an internal mutex associated with the underlying `streambuf` and flushes the entire message in one indivisible chunk.

### Bridge to C++23 `<print>`

If you are on C++23, **`std::print`** and **`std::println`** (in `<print>`) go a step further:
- No sticky manipulator state (`std::hex`, `std::fixed`) — all formatting stays inside `{}` placeholders.
- No intermediate `std::string` allocation — output is formatted into a stack buffer and written in a single call.
- Works with `stdout` by default, or any `FILE*` / `std::ostream&` as the first argument.

For a full walkthrough of `<print>`, format specifiers, and `stderr` output, see [Modern I/O with `std::print`](/languages/cpp/modern-cpp/23-std-print).

---

## Examples

### 1. Tear-free multi-threaded output with `std::osyncstream`

Each worker builds a multi-part log line through a temporary `std::osyncstream(std::cout)`. Threads may finish in any order, but no line is ever split mid-sentence. *(Note: GCC 11+ and MSVC support `<syncstream>` out of the box; Apple Clang's `libc++` currently requires `-fexperimental-library`.)*

```cpp
#include <iostream>
#include <syncstream>
#include <thread>
#include <vector>

int main() {
    std::vector<std::jthread> workers;
    workers.reserve(4);

    for (int id = 1; id <= 4; ++id) {
        workers.emplace_back([id] {
            std::osyncstream(std::cout)
                << "[worker " << id << "] "
                << "computed " << (id * 10) << " items\n";
        });
    }
}
```

Output (line order varies by thread scheduling, but every line stays intact):

```text
[worker 1] computed 10 items
[worker 2] computed 20 items
[worker 3] computed 30 items
[worker 4] computed 40 items
```

### 2. Multi-statement batching and early flush with `.emit()`

When you want several statements to appear together as one atomic block, bind `std::osyncstream` to a local variable. Calling `.emit()` flushes the buffered block immediately without waiting for scope exit.

```cpp
#include <iostream>
#include <syncstream>

void log_summary(int id, int ok, int failed) {
    std::osyncstream out(std::cout);
    out << "=== Batch " << id << " ===\n";
    out << "  ok:     " << ok << '\n';
    out << "  failed: " << failed << '\n';
    out.emit(); // flushes the whole 3-line block atomically now
}

int main() {
    log_summary(1, 42, 0);
}
```

Output:

```text
=== Batch 1 ===
  ok:     42
  failed: 0
```

### 3. C++23 `<print>` — concise, type-safe output

C++23 lets you write formatted lines to `stdout` or any `std::ostream` in one call without `<<` chains.

<CppRun std="c++23">

```cpp
#include <iostream>
#include <print>

int main() {
    const int workers = 4;
    const double elapsed_ms = 12.3456;

    std::println("Completed {} workers in {:.2f} ms", workers, elapsed_ms);
    std::println(std::cerr, "[warn] cache hit ratio: {:.1f}%", 78.4);
}
```

</CppRun>

Output:

```text
Completed 4 workers in 12.35 ms
[warn] cache hit ratio: 78.4%
```

---

## Notes & gotchas

- **All threads must use `osyncstream` on the same target:** `std::osyncstream` synchronizes with *other* `std::osyncstream` wrappers targeting the same `streambuf`. If one thread writes directly to `std::cout` without `osyncstream`, it can still interleave with a synchronized stream.
- **Formatting flags on `osyncstream` are local:** Manipulators like `std::hex` or `std::fixed` applied to a `std::osyncstream` only affect that wrapper instance, not the underlying `std::cout` — a welcome bonus over raw `std::cout`.
- **Standard library support:** `<syncstream>` requires C++20 (supported in GCC 11+, Clang/libc++ 18+, MSVC 19.28+). `<print>` requires C++23 (GCC 14+, Clang/libc++ 18+, MSVC 19.37+).
- **High-throughput logging:** `osyncstream` takes an internal lock per emission; for latency-sensitive production logging, prefer an asynchronous logger rather than `std::cout`.

---

## See also

- [Modern I/O with `std::print`](/languages/cpp/modern-cpp/23-std-print) — full guide to C++23 `<print>` (`std::print`, `std::println`, `FILE*`, and custom formatters)
- [Streams and manipulators](/languages/cpp/stdlib/io/01-streams-and-manipulators) — `std::istream`, `std::ostream`, `std::getline`, and `<iomanip>`
- [Modern formatting with `std::format`](/languages/cpp/modern-cpp/18-std-format) — format specifiers shared by `std::format` and `std::print`
- [`std::jthread` and stop tokens](/languages/cpp/modern-cpp/09-jthread-and-stop-tokens) — RAII-joining threads used with `std::osyncstream`

## Official reference

- [cppreference: `std::basic_osyncstream` (C++20)](https://cppreference.com/cpp/io/basic_osyncstream)
- [cppreference: `<syncstream>` header (C++20)](https://cppreference.com/cpp/header/syncstream)
- [cppreference: `std::print` (C++23)](https://cppreference.com/cpp/io/print)
- [cppreference: `std::println` (C++23)](https://cppreference.com/cpp/io/println)
