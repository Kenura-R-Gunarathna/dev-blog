---
title: "Positionals, required options and errors"
date: 2026-11-09
description: "Arguments without dashes, required(), vector options, counting flags, and catching CLI::ParseError."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Positionals, required options and errors

An option name **without** dashes creates a positional argument that is filled by order (like `cp a.txt b.txt`). You can mark any option mandatory with `->required()`, collect multiple values into a `std::vector`, count repeated flags, and catch `CLI::ParseError` when parsing fails.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>app.add_option( "<i>name</i>", <i>var</i>, <i>desc</i> )-&gt;required();</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>app.add_option( "<i>-p,--port</i>", <i>vec</i> )-&gt;allow_extra_args( false );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>app.add_flag( "<i>-v</i>", <i>count_int</i>, <i>desc</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>app.count( "<i>option_name</i>" )</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`"name"`** *(1)* — an option name with no leading `-` or `--` becomes a positional argument; `->required()` makes omitting it a parse error.
- **`vec` & `allow_extra_args(false)`** *(2)* — binding a `std::vector<T>` collects multiple values; disabling extra args restricts each flag occurrence to a single value.
- **`count_int`** *(3)* — binding a flag to an `int` counts how many times it appeared (enabling `-v`, `-vv`, `-vvv`).
- **`app.count(...)`** *(4)* — returns how many times a given option or flag was passed on the command line.

---

## Explanation

CLI11 distinguishes positional arguments from named options purely by the presence of leading dashes. Positionals are matched in the order they were registered. Whenever a required argument is missing, a type conversion fails, or an unknown flag is passed, `app.parse()` throws a `CLI::ParseError` carrying both an error name (`e.get_name()`) and a suggested exit code (`e.get_exit_code()`).

When an option is bound to a `std::vector`, it accepts multiple values greedily by default—consuming every following token until the next option or `--`. To keep a vector option from stealing positional arguments, either chain `->allow_extra_args(false)` or separate positionals with `--`.

---

## Examples

### 1. Positionals, `required()`, and catching `CLI::ParseError`

Register positional arguments without dashes, mark required ones, and inspect the thrown `CLI::ParseError` on invalid input.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int run(const std::string& args) {
    CLI::App app{"Copy a file"};
    std::string from, to;
    int level = 0;
    app.add_option("from", from, "Source file")->required();   // positional: no dashes
    app.add_option("to", to, "Destination file")->required();
    app.add_option("-l,--level", level, "Compression level");

    try {
        app.parse(args);
    } catch (const CLI::ParseError& e) {
        fmt::print("error ({}): {}\n", e.get_name(), e.what());
        return e.get_exit_code();
    }
    fmt::print("copy {} -> {} (level {})\n", from, to, level);
    return 0;
}

int main() {
    run("a.txt b.txt");
    run("a.txt b.txt --level 9");
    run("a.txt");              // missing 'to'
    run("a.txt b.txt -l nine");  // not an int
    run("a.txt b.txt --fast"); // unknown option
}
```

</CppRun>

Output:

```text
copy a.txt -> b.txt (level 0)
copy a.txt -> b.txt (level 9)
error (RequiredError): to is required
error (ConversionError): Could not convert: --level = nine
error (ExtrasError): The following argument was not expected: --fast
```

### 2. Collecting multiple values and counting flags

Bind `std::vector` to collect repeated values, bind an `int` to count repeated flags, and query `app.count()`.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    CLI::App app;
    std::vector<std::string> files;
    std::vector<int> ports;
    int verbose = 0;

    app.add_option("files", files, "Input files");          // takes everything left over
    app.add_option("-p,--port", ports, "Ports to listen on")
        ->allow_extra_args(false);                           // one value per -p
    app.add_flag("-v", verbose, "More output (repeat for more)");

    app.parse("-vvv -p 80 -p 443 one.txt two.txt three.txt");

    fmt::print("files:   {}\n", files);
    fmt::print("ports:   {}\n", ports);
    fmt::print("verbose: {}\n", verbose);
    fmt::print("--port given {} times\n", app.count("--port"));
}
```

</CppRun>

Output:

```text
files:   ["one.txt", "two.txt", "three.txt"]
ports:   [80, 443]
verbose: 3
--port given 2 times
```

### 3. Greedy vector options and the `--` separator

Without `allow_extra_args(false)`, a vector option keeps eating arguments until the next option or `--`.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <fmt/ranges.h>
#include <vector>

int main() {
    CLI::App app;
    std::vector<std::string> files;
    std::vector<int> ports;
    app.add_option("files", files);
    app.add_option("-p,--port", ports);   // no limit on values

    try {
        app.parse("-p 80 443 one.txt");
    } catch (const CLI::ParseError& e) {
        fmt::print("error: {}\n", e.what());
    }

    app.parse("-p 80 443 -- one.txt");   // -- means "options end here"
    fmt::print("ports: {}  files: {}\n", ports, files);
}
```

</CppRun>

Output:

```text
error: Could not convert: --port = 80,443,one.txt
ports: [80, 443]  files: ["one.txt"]
```

---

## Notes & gotchas

- **`CLI11_PARSE` catches `ParseError` for you:** It prints the error message plus `"Run with --help for more information."` and returns `e.get_exit_code()` from `main`. Catch `CLI::ParseError` yourself only when you want custom formatting.
- **`--` ends option parsing:** Everything after `--` is treated as a positional argument, even if it starts with a dash (just like standard Unix tools, e.g. `rm -- -weird-file-name`).
- **Watch out for greedy vectors:** If a vector option precedes a positional argument, chain `->allow_extra_args(false)` so the vector doesn't accidentally swallow the positional.

---

## See also

- [Your first command-line app](/languages/cpp/CLI11/01-first-app) — setting up `CLI::App`, options, flags, and `--help`
- [Validators: checking values](/languages/cpp/CLI11/03-validators) — validating ranges, file paths, and option relationships
- [Pitfalls](/languages/cpp/CLI11/06-pitfalls) — greedy vectors, reversed vector parsing, and other gotchas

## Official reference

- [CLI11 book: Options](https://cliutils.github.io/CLI11/book/chapters/options.html)
- [CLI11 book: Flags](https://cliutils.github.io/CLI11/book/chapters/flags.html)
