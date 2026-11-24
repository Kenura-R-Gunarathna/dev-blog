---
title: "Filesystem library"
date: 2026-11-24
description: "C++17 <filesystem>: building and decomposing std::filesystem::path, querying file status, managing temp directories, and iterating with directory_iterator."
tags: [cpp, stdlib, io, filesystem, cpp17]
lang: cpp
topic: stdlib
---

# Filesystem library <span class="std-badge">since C++17</span>

The **`<filesystem>`** library provides a portable, type-safe way to construct paths, inspect file types and sizes, create or remove directory trees, and traverse directories — without platform-specific `#ifdef` code for `/` vs `\` or POSIX vs Win32 APIs. Most code introduces a short namespace alias: `namespace fs = std::filesystem;`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>fs::path <i>p</i> = <i>base</i> / <i>sub</i> / <i>file</i>;</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code><i>p</i>.parent_path() &nbsp; <i>p</i>.filename() &nbsp; <i>p</i>.stem() &nbsp; <i>p</i>.extension()</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>fs::exists( <i>p</i> ) &nbsp; fs::is_regular_file( <i>p</i> ) &nbsp; fs::is_directory( <i>p</i> )</code>
    <span class="syntax-num">(3) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>fs::temp_directory_path() &nbsp; fs::create_directories( <i>p</i> ) &nbsp; fs::remove_all( <i>p</i> )</code>
    <span class="syntax-num">(4) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>for (const auto&amp; <i>entry</i> : fs::directory_iterator( <i>dir</i> )) { ... }</code>
    <span class="syntax-num">(5) <span class="std-badge">since C++17</span></span>
  </div>
  <div class="syntax-row">
    <code>for (const auto&amp; <i>entry</i> : fs::recursive_directory_iterator( <i>dir</i> )) { ... }</code>
    <span class="syntax-num">(6) <span class="std-badge">since C++17</span></span>
  </div>
</div>

- **Joining paths with `/`** *(1)* — appends path components using the host OS's preferred separator (`/` on Unix/macOS, `\` on Windows) without duplicating slashes.
- **Decomposing paths** *(2)* — pure string/lexical operations (they do **not** touch the disk) that extract the parent directory, full filename, filename without extension (`stem`), and extension (including the leading `.`).
- **Status queries** *(3)* — inspect the actual filesystem entry at `p` (following symlinks by default).
- **Directory management** *(4)* — `temp_directory_path()` returns the OS temp folder (`/tmp`, `%TEMP%`, etc.); `create_directories(p)` creates all missing parent directories (`mkdir -p`); `remove_all(p)` recursively deletes `p` and returns the count of removed entries.
- **Directory iteration** *(5, 6)* — yields `fs::directory_entry` objects. `directory_iterator` visits immediate children only; `recursive_directory_iterator` descends into subdirectories.

---

## Explanation

A **`fs::path`** is a lightweight lexical value: you can construct, join, and inspect paths that do not exist on disk yet.

For the path `"/var/log/app/server.tar.gz"`:

| Method | Result | Notes |
|---|---|---|
| `.parent_path()` | `"/var/log/app"` | Everything before the last separator |
| `.filename()` | `"server.tar.gz"` | Last path component |
| `.stem()` | `"server.tar"` | Filename with the **last** extension stripped |
| `.extension()` | `".gz"` | Last `.` and everything after it (empty for dotfiles like `".bashrc"`) |

Almost every disk-touching function in `<filesystem>` comes in **two overloads**:
1. **Throwing overload:** `fs::file_size(p)` throws `fs::filesystem_error` on failure.
2. **Non-throwing overload:** `fs::file_size(p, ec)` writes any error into a `std::error_code ec` and never throws.

---

## Examples

### 1. Joining and decomposing `std::filesystem::path`

All path operations below are purely lexical and work identically regardless of whether the file exists on disk.

<CppRun std="c++17">

```cpp
#include <filesystem>
#include <iostream>

namespace fs = std::filesystem;

int main() {
    fs::path p = fs::path("/var/log") / "nginx" / "access.log";

    std::cout << "full:   " << p.generic_string() << '\n';
    std::cout << "parent: " << p.parent_path().generic_string() << '\n';
    std::cout << "file:   " << p.filename().string() << '\n';
    std::cout << "stem:   " << p.stem().string() << '\n';
    std::cout << "ext:    " << p.extension().string() << '\n';

    p.replace_extension(".bak");
    std::cout << "backup: " << p.generic_string() << '\n';
}
```

</CppRun>

Output:

```text
full:   /var/log/nginx/access.log
parent: /var/log/nginx
file:   access.log
stem:   access
ext:    .log
backup: /var/log/nginx/access.bak
```

### 2. Creating a temporary directory, checking status, and cleaning up

Use `fs::temp_directory_path()` to build a scratch directory, `fs::create_directories()` to create nested folders, and `fs::remove_all()` to clean everything up cleanly.

<CppRun std="c++17">

```cpp
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>

namespace fs = std::filesystem;

int main() {
    const fs::path root = fs::temp_directory_path() / "cpp_fs_status_demo";
    fs::remove_all(root); // ensure clean slate
    fs::create_directories(root / "logs");

    const fs::path file = root / "logs" / "app.txt";
    {
        std::ofstream out(file);
        out << "hello filesystem\n";
    }

    std::cout << std::boolalpha;
    std::cout << "root exists:      " << fs::exists(root) << '\n';
    std::cout << "logs is dir:      " << fs::is_directory(root / "logs") << '\n';
    std::cout << "app.txt is file:  " << fs::is_regular_file(file) << '\n';
    std::cout << "app.txt size:     " << fs::file_size(file) << " bytes\n";

    const auto removed = fs::remove_all(root);
    std::cout << "removed entries:  " << removed << '\n';
    std::cout << "root exists now:  " << fs::exists(root) << '\n';
}
```

</CppRun>

Output:

```text
root exists:      true
logs is dir:      true
app.txt is file:  true
app.txt size:     17 bytes
removed entries:  3
root exists now:  false
```

### 3. Iterating files with `directory_iterator` and `recursive_directory_iterator`

`directory_iterator` lists only direct children, while `recursive_directory_iterator` walks the entire subtree. Because OS directory iteration order is unspecified, sort the collected paths when you need deterministic output.

<CppRun std="c++17">

```cpp
#include <algorithm>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

namespace fs = std::filesystem;

int main() {
    const fs::path root = fs::temp_directory_path() / "cpp_fs_iter_demo";
    fs::remove_all(root);
    fs::create_directories(root / "src" / "utils");

    std::ofstream(root / "README.md") << "# demo\n";
    std::ofstream(root / "src" / "main.cpp") << "int main() {}\n";
    std::ofstream(root / "src" / "utils" / "math.hpp") << "#pragma once\n";

    // 1. Flat iteration (immediate children only)
    std::vector<std::string> top_level;
    for (const auto& entry : fs::directory_iterator(root)) {
        top_level.push_back(entry.path().filename().string());
    }
    std::sort(top_level.begin(), top_level.end());

    std::cout << "Top level:\n";
    for (const auto& name : top_level) {
        std::cout << "  " << name << '\n';
    }

    // 2. Recursive iteration (regular files only)
    std::vector<std::string> all_files;
    for (const auto& entry : fs::recursive_directory_iterator(root)) {
        if (entry.is_regular_file()) {
            all_files.push_back(fs::relative(entry.path(), root).generic_string());
        }
    }
    std::sort(all_files.begin(), all_files.end());

    std::cout << "All files (recursive):\n";
    for (const auto& rel : all_files) {
        std::cout << "  " << rel << '\n';
    }

    fs::remove_all(root);
}
```

</CppRun>

Output:

```text
Top level:
  README.md
  src
All files (recursive):
  README.md
  src/main.cpp
  src/utils/math.hpp
```

---

## Notes & gotchas

- **Right-hand absolute path replaces the left-hand path:** `fs::path("/var/log") / "/etc/hosts"` evaluates to `"/etc/hosts"`, **not** `"/var/log/etc/hosts"`. Strip leading slashes from untrusted or user-supplied subpaths before joining.
- **Directory iteration order is unspecified:** Neither `directory_iterator` nor `recursive_directory_iterator` guarantees alphabetical order — it depends on the underlying filesystem (APFS, ext4, NTFS). Sort the results if order matters.
- **Permission errors during recursive walks:** `recursive_directory_iterator` throws on unreadable subdirectories unless you pass `fs::directory_options::skip_permission_denied`.
- **Avoid TOCTOU races:** Checking `if (fs::exists(p))` right before opening `std::ifstream(p)` is racy because another process can delete or replace the file in between. Open the file directly and check if the stream succeeded.
- **Use `std::error_code` when failure is expected:** Calling `fs::file_size(p, ec)` or `fs::exists(p, ec)` avoids throwing exceptions on missing paths or permission errors.

---

## See also

- [Streams and manipulators](/languages/cpp/stdlib/io/01-streams-and-manipulators) — reading and writing files with `std::ifstream` and `std::ofstream`
- [Synchronized output and `std::print`](/languages/cpp/stdlib/io/02-synchronized-output-and-print) — thread-safe `std::osyncstream` and C++23 `std::print`
- [Destructors and RAII](/languages/cpp/basics/classes/04-destructors-and-raii) — automatic resource cleanup patterns (like scoped temp-dir guards)
- [`try`, `catch`, and `throw`](/languages/cpp/basics/exceptions/01-try-catch-and-throw) — handling `std::filesystem::filesystem_error`

## Official reference

- [cppreference: Filesystem library (C++17)](https://cppreference.com/cpp/filesystem)
- [cppreference: `std::filesystem::path`](https://cppreference.com/cpp/filesystem/path)
- [cppreference: `std::filesystem::directory_iterator`](https://cppreference.com/cpp/filesystem/directory_iterator)
- [cppreference: `std::filesystem::recursive_directory_iterator`](https://cppreference.com/cpp/filesystem/recursive_directory_iterator)
- [cppreference: `std::filesystem::temp_directory_path`](https://cppreference.com/cpp/filesystem/temp_directory_path)
