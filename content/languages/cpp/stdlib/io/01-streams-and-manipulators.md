---
title: "Streams and manipulators"
date: 2026-11-24
description: "Using std::basic_istream, std::basic_ostream, string and file streams, std::getline, and <iomanip> formatting manipulators in C++."
tags: [cpp, stdlib, io, streams, iomanip]
lang: cpp
topic: stdlib
---

# Streams and manipulators

C++ streams model input and output as typed byte sequences: **`std::istream`** (`std::basic_istream<char>`) extracts formatted or raw data, and **`std::ostream`** (`std::basic_ostream<char>`) inserts it. Console streams (`std::cin`, `std::cout`), string streams (`std::istringstream`, `std::ostringstream`), and file streams (`std::ifstream`, `std::ofstream`) all inherit from these same base classes, and **`<iomanip>`** controls how values are formatted.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>istream</i> &gt;&gt; <i>value</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>ostream</i> &lt;&lt; <i>manipulator</i> &lt;&lt; <i>value</i>;</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::getline( <i>istream</i>, <i>str</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>std::getline( <i>istream</i>, <i>str</i>, <i>delim</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>std::istringstream <i>in</i>( <i>str</i> ); &nbsp; std::ostringstream <i>out</i>;</code>
    <span class="syntax-num">(5)</span>
  </div>
  <div class="syntax-row">
    <code>std::ifstream <i>fin</i>( <i>path</i> ); &nbsp; std::ofstream <i>fout</i>( <i>path</i> );</code>
    <span class="syntax-num">(6)</span>
  </div>
</div>

- **Extraction `>>`** *(1)* — skips leading whitespace and parses the next token into `value`. Returns a reference to the stream, which converts to `false` on EOF or parse failure.
- **Insertion `<<`** *(2)* — writes `value` or applies a formatting manipulator (`std::setw`, `std::fixed`, `std::hex`, `std::boolalpha`, etc.).
- **`std::getline`** *(3, 4)* — reads characters up to `'\n'` (or custom `delim`), consumes the delimiter without storing it in `str`, and preserves internal spaces.
- **String & file streams** *(5, 6)* — `istringstream`/`ostringstream` (`<sstream>`) read/write `std::string` buffers in memory; `ifstream`/`ofstream` (`<fstream>`) read/write files on disk and close automatically via RAII.

---

## Explanation

Every C++ stream maintains **state flags** (`good`, `eof`, `fail`, `bad`) and **formatting state** (numeric base, precision, width, fill character, alignment).

- **Checking stream state:** Always test the stream operation itself (`if (in >> x)` or `while (std::getline(in, line))`). Testing `if (fin)` right after opening verifies the file opened cleanly.
- **Sticky vs. one-shot manipulators:**
  - **Sticky** (stay active until explicitly changed): `std::fixed`, `std::scientific`, `std::setprecision(n)`, `std::hex`, `std::dec`, `std::oct`, `std::boolalpha`, `std::noboolalpha`, `std::left`, `std::right`, `std::setfill(ch)`.
  - **One-shot** (applies to the **next** inserted field only, then resets to `0`): `std::setw(n)`.
- **Polymorphic helpers:** Because `std::ifstream` and `std::istringstream` both derive from `std::istream` (and `std::ofstream` / `std::ostringstream` derive from `std::ostream`), a parser taking `std::istream&` can be tested with `std::istringstream` and run in production on `std::ifstream` or `std::cin`.

---

## Examples

### 1. Parsing lines and tokens with `std::istringstream` and `std::getline`

Use `std::getline` to split by lines (or by a custom delimiter like `','`), and `>>` to extract whitespace-separated fields.

<CppRun>

```cpp
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::istringstream csv(
        "Alice,98.5\n"
        "Bob,84.0\n"
        "Carol,91.25\n"
    );

    std::string line;
    while (std::getline(csv, line)) {
        std::istringstream row(line);
        std::string name;
        double score = 0.0;

        if (std::getline(row, name, ',') && (row >> score)) {
            std::cout << name << " -> " << score << '\n';
        }
    }
}
```

</CppRun>

Output:

```text
Alice -> 98.5
Bob -> 84
Carol -> 91.25
```

### 2. Formatting tables and flags with `<iomanip>`

Combine `std::left`, `std::right`, `std::setw`, `std::fixed`, `std::setprecision`, `std::hex`, and `std::boolalpha` to format structured output. Notice how `std::setw` must be repeated before each padded column, while `std::fixed` and `std::boolalpha` remain active.

<CppRun>

```cpp
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::ostringstream out;
    out << std::boolalpha << std::fixed << std::setprecision(2);

    out << std::left  << std::setw(10) << "Item"
        << std::right << std::setw(8)  << "Price"
        << std::setw(8)  << "Code"
        << std::setw(8)  << "Active" << '\n';

    out << std::string(34, '-') << '\n';

    out << std::left  << std::setw(10) << "Keyboard"
        << std::right << std::setw(8)  << 79.5
        << std::setw(8)  << std::hex << 255 << std::dec
        << std::setw(8)  << true << '\n';

    out << std::left  << std::setw(10) << "Mouse"
        << std::right << std::setw(8)  << 29.99
        << std::setw(8)  << std::hex << 42 << std::dec
        << std::setw(8)  << false << '\n';

    std::cout << out.str();
}
```

</CppRun>

Output:

```text
Item         Price    Code  Active
----------------------------------
Keyboard     79.50      ff    true
Mouse        29.99      2a   false
```

### 3. Writing and reading a file with `std::ofstream` and `std::ifstream`

File streams open in their constructor and flush/close automatically when they leave scope — no manual `.close()` is needed unless you want to reopen the file in the same scope.

<CppRun std="c++17">

```cpp
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>

int main() {
    const auto file = std::filesystem::temp_directory_path() / "cpp_streams_demo.txt";

    {
        std::ofstream fout(file);
        if (!fout) {
            std::cerr << "Failed to open file for writing\n";
            return 1;
        }
        fout << "host=localhost\n";
        fout << "port=8080\n";
    } // fout flushes and closes here

    {
        std::ifstream fin(file);
        std::string line;
        int line_no = 1;
        while (std::getline(fin, line)) {
            std::cout << line_no++ << ": " << line << '\n';
        }
    }

    std::filesystem::remove(file);
}
```

</CppRun>

Output:

```text
1: host=localhost
2: port=8080
```

---

## Notes & gotchas

- **Mixing `>>` and `std::getline`:** `in >> x` stops *before* the trailing `'\n'`. Calling `std::getline(in, line)` immediately afterward reads an empty string. Consume the leftover whitespace first with `std::getline(in >> std::ws, line)` or `in.ignore(std::numeric_limits<std::streamsize>::max(), '\n')`.
- **Prefer `'\n'` over `std::endl`:** `std::endl` inserts a newline *and* forces an OS buffer flush, which can make tight logging or file-writing loops orders of magnitude slower.
- **Never loop on `while (!in.eof())`:** `eof()` only becomes `true` *after* a read attempt hits end-of-file, causing the loop body to run one extra time with stale data. Always loop on the read itself: `while (in >> x)` or `while (std::getline(in, line))`.
- **Sticky flags leak across calls:** Changing `std::cout << std::hex` affects *every* subsequent integer printed to `std::cout` in the program. Format into a local `std::ostringstream`, restore flags, or prefer C++20 `std::format` / C++23 `std::print` when available.

---

## See also

- [Synchronized output and `std::print`](/languages/cpp/stdlib/io/02-synchronized-output-and-print) — thread-safe stream output (`<syncstream>`) and modern C++23 printing
- [Filesystem library](/languages/cpp/stdlib/io/03-filesystem) — portable paths, file checks, and directory iteration
- [Modern formatting with `std::format`](/languages/cpp/modern-cpp/18-std-format) — stateless, compile-time-checked `{}` formatting
- [`std::string` basics](/languages/cpp/string/01-basics) — working with strings returned by `std::getline` and `std::ostringstream`

## Official reference

- [cppreference: `std::basic_istream`](https://cppreference.com/cpp/io/basic_istream)
- [cppreference: `std::basic_ostream`](https://cppreference.com/cpp/io/basic_ostream)
- [cppreference: `std::getline`](https://cppreference.com/cpp/string/basic_string/getline)
- [cppreference: Input/output manipulators](https://cppreference.com/cpp/io/manip)
- [cppreference: `std::basic_fstream`](https://cppreference.com/cpp/io/basic_fstream)
