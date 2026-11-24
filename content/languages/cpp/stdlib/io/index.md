---
title: "Input/output & Filesystem library"
date: 2026-11-24
description: "Overview of C++ I/O and filesystem headers: <iostream>, <fstream>, <sstream>, <iomanip>, C++20 <syncstream>, C++23 <print>, and C++17 <filesystem>."
tags: [cpp, stdlib, io, filesystem]
lang: cpp
topic: stdlib
---

# Input/output & Filesystem library

The C++ I/O ecosystem spans classic stream-based I/O (**`<iostream>`**, **`<fstream>`**, **`<sstream>`**, **`<iomanip>`**), thread-safe synchronized streams (**`<syncstream>`** <span class="std-badge">since C++20</span>), modern formatted printing (**`<print>`** <span class="std-badge">since C++23</span>), and portable path and directory operations (**`<filesystem>`** <span class="std-badge">since C++17</span>).

---

## Library map

### 1. Stream hierarchy `<iostream>`, `<fstream>`, `<sstream>`

All C++ streams share two base class templates — **`std::basic_istream<CharT>`** for reading (`>>`, `getline`) and **`std::basic_ostream<CharT>`** for writing (`<<`) — so code written against `std::istream&` or `std::ostream&` works uniformly with terminals, files, and in-memory strings.

| Header | Key types / objects | Purpose | Read more |
|---|---|---|---|
| `<iostream>` | `std::cin`, `std::cout`, `std::cerr`, `std::clog` | Standard console input, buffered output, unbuffered error, and log streams | [Streams & manipulators](./01-streams-and-manipulators) |
| `<fstream>` | `std::ifstream`, `std::ofstream`, `std::fstream` | Reading from and writing to files on disk (RAII-closed on destruction) | [Streams & manipulators](./01-streams-and-manipulators) |
| `<sstream>` | `std::istringstream`, `std::ostringstream`, `std::stringstream` | Parsing from and formatting into in-memory `std::string` buffers | [Streams & manipulators](./01-streams-and-manipulators) |

### 2. Stream manipulators `<iomanip>`

Manipulators alter how streams format widths, numeric bases, floating-point precision, alignment, and booleans.

| Manipulator | Header | Persistence | Effect |
|---|---|---|---|
| `std::setw(n)` | `<iomanip>` | Next field only | Sets minimum field width |
| `std::setprecision(n)` | `<iomanip>` | Sticky | Sets significant digits (or decimal places with `std::fixed`) |
| `std::fixed` / `std::scientific` | `<ios>` | Sticky | Fixed-point or scientific floating-point notation |
| `std::hex` / `std::dec` / `std::oct` | `<ios>` | Sticky | Switches integer base |
| `std::boolalpha` | `<ios>` | Sticky | Prints/reads `true`/`false` instead of `1`/`0` |
| `std::left` / `std::right` | `<ios>` | Sticky | Aligns padded fields to the left or right |

### 3. Synchronized output `<syncstream>` & modern `<print>`

| Header | Key facilities | Purpose | Read more |
|---|---|---|---|
| `<syncstream>` <span class="std-badge">since C++20</span> | `std::osyncstream` | Buffers a thread's `<<` chain and flushes it atomically so concurrent output never interleaves mid-line | [Synchronized output & `std::print`](./02-synchronized-output-and-print) |
| `<print>` <span class="std-badge">since C++23</span> | `std::print`, `std::println` | Compile-time-checked `{}` formatting written directly to `stdout`, `FILE*`, or `std::ostream` | [Modern I/O with `std::print`](/languages/cpp/modern-cpp/23-std-print) |

### 4. Filesystem library `<filesystem>` <span class="std-badge">since C++17</span>

Portable, type-safe path manipulation and filesystem queries in namespace `std::filesystem` (commonly aliased as `namespace fs = std::filesystem;`).

| Category | Key APIs | Purpose |
|---|---|---|
| Paths | `fs::path`, `operator/`, `.filename()`, `.stem()`, `.extension()`, `.parent_path()` | OS-independent path joining and decomposition |
| Status queries | `fs::exists`, `fs::is_regular_file`, `fs::is_directory`, `fs::file_size` | Inspecting entries on disk |
| Directory operations | `fs::temp_directory_path`, `fs::create_directories`, `fs::remove`, `fs::remove_all` | Creating and cleaning up files and directory trees |
| Traversal | `fs::directory_iterator`, `fs::recursive_directory_iterator` | Iterating flat or nested directory contents |

---

## Posts in this section

1. [Streams and manipulators](./01-streams-and-manipulators) — `basic_istream`, `basic_ostream`, string/file streams, `std::getline`, and `<iomanip>` formatting
2. [Synchronized output and `std::print`](./02-synchronized-output-and-print) — C++20 `std::osyncstream` for tear-free multi-threaded logging and C++23 `std::print` / `std::println`
3. [Filesystem library](./03-filesystem) — C++17 `std::filesystem::path`, status checks, temporary directories, and directory iterators

---

## Official reference

- [cppreference: Input/output library](https://cppreference.com/cpp/io)
- [cppreference: Input/output manipulators](https://cppreference.com/cpp/io/manip)
- [cppreference: `std::basic_osyncstream` (C++20)](https://cppreference.com/cpp/io/basic_osyncstream)
- [cppreference: `std::print` (C++23)](https://cppreference.com/cpp/io/print)
- [cppreference: Filesystem library (C++17)](https://cppreference.com/cpp/filesystem)
