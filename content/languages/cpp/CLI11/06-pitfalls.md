---
title: "Pitfalls"
date: 2026-11-09
description: "Common CLI11 surprises — reversed vector parsing, persistent variable values, greedy vector options, and how to avoid them."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Pitfalls

CLI11 is pleasant to use day to day, but a handful of subtle behaviors catch almost everyone the first time. Knowing how `parse()` handles vectors, greedy options, and repeated parses saves hours of head-scratching.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>app.parse( <i>cmd_string</i>, <i>program_name_included</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>app.add_option( <i>names</i>, <i>vec</i> )-&gt;allow_extra_args( false );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>try { app.parse( argc, argv ); } catch ( const CLI::ParseError&amp; e ) { return app.exit( e ); }</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`program_name_included`** *(1)* — set to `true` when `cmd_string` starts with the executable name (e.g. `"./copy a.txt b.txt"`) so CLI11 skips it.
- **`allow_extra_args(false)`** *(2)* — stops a `std::vector` option from greedily consuming subsequent positional arguments.
- **`app.exit(e)`** *(3)* — handles both real parse errors and `--help` (`CLI::CallForHelp`, exit code `0`) properly when catching `CLI::ParseError` outside `CLI11_PARSE`.

---

## Explanation

Three internal design details explain most CLI11 surprises:

1. **Reversed `std::vector` parsing:** `app.parse(std::vector<std::string>)` pops elements from the **back** of the vector, so positional arguments end up in reverse order. Both `parse(argc, argv)` and `parse(std::string)` read left to right as expected.
2. **Greedy vector options:** A `std::vector` option accepts unlimited trailing arguments by default, which can swallow positional arguments unless you disable extra args or use `--`.
3. **No automatic variable reset:** CLI11 only writes to your C++ variables when an option is present; if you reuse an app across multiple `parse()` calls, stale values from the previous run persist.

---

## Examples

### 1. `parse(std::vector)` reads back to front

Passing a `std::vector<std::string>` directly flips positional arguments; use the string overload, `argc`/`argv`, or reverse the vector first.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    CLI::App app;
    std::string from, to;
    app.add_option("from", from);
    app.add_option("to", to);

    // Vector overload: CLI11 pops from the BACK, so positional args flip!
    std::vector<std::string> args{"a.txt", "b.txt"};
    app.parse(args);
    fmt::print("vector:   from={} to={}\n", from, to);

    // String overload: reads left to right
    app.parse("a.txt b.txt");
    fmt::print("string:   from={} to={}\n", from, to);

    // Full command line including executable name: pass program_name_included = true
    app.parse("./copy a.txt b.txt", true);
    fmt::print("with exe: from={} to={}\n", from, to);
}
```

</CppRun>

Output:

```text
vector:   from=b.txt to=a.txt
string:   from=a.txt to=b.txt
with exe: from=a.txt to=b.txt
```

### 2. Greedy vector options

Chain `->allow_extra_args(false)` so each `-p` takes exactly one value and leaves trailing arguments for positionals.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <string>
#include <vector>

int main() {
    CLI::App app;
    std::vector<int> ports;
    std::string file;

    app.add_option("-p,--port", ports)->allow_extra_args(false);
    app.add_option("file", file);

    // Each -p takes one value, leaving file.txt for the positional option
    app.parse("-p 80 -p 443 file.txt");
    fmt::print("ports count: {}, file: {}\n", ports.size(), file);
}
```

</CppRun>

Output:

```text
ports count: 2, file: file.txt
```

### 3. Variables are not reset between parses

Reusing the same `CLI::App` and variables without resetting them leaves values from earlier parses intact.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int main() {
    CLI::App app;
    int port = 8080;
    app.add_option("--port", port);

    app.parse("--port 9000");
    fmt::print("first parse:  port={}\n", port);

    // --port is omitted here, so the old value (9000) stays!
    app.parse("");
    fmt::print("second parse: port={}\n", port);
}
```

</CppRun>

Output:

```text
first parse:  port=9000
second parse: port=9000
```

---

## Notes & gotchas

- **`CLI11_PARSE` returns from `main`:** It is a macro containing a `return` statement, so it only works inside `main` (or another function returning `int`). Everywhere else, catch `CLI::ParseError` and call `app.exit(e)`.
- **`--help` throws an exception too:** `CLI::CallForHelp` inherits from `CLI::ParseError` with exit code `0`. If you catch `ParseError` manually and print `"error"`, `--help` will look like a failure—always delegate to `app.exit(e)`.
- **Unknown subcommands give a vague error:** A typoed subcommand often reports `"A subcommand is required"` instead of naming the unknown command.
- **Windows Unicode and compile times:** On Windows, call `argv = app.ensure_utf8(argv);` before parsing so non-ASCII filenames survive. Because `CLI/CLI.hpp` is a large header, include it only in the translation unit with `main` or build CLI11 as a precompiled library.

---

## See also

- [Your first command-line app](/languages/cpp/CLI11/01-first-app) — `CLI11_PARSE` and basic option binding
- [Positionals, required options and errors](/languages/cpp/CLI11/02-positionals-and-errors) — vector options, `--`, and `CLI::ParseError`
- [Subcommands](/languages/cpp/CLI11/04-subcommands) — `add_subcommand`, `require_subcommand`, and callbacks

## Official reference

- [CLI11 book: Basics](https://cliutils.github.io/CLI11/book/chapters/basics.html)
- [CLI11 book: Advanced topics](https://cliutils.github.io/CLI11/book/chapters/advanced-topics.html)
