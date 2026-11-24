---
title: "Your first command-line app"
date: 2026-11-09
description: "CLI::App, add_option, add_flag, defaults, and the --help text CLI11 writes for you."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Your first command-line app

CLI11 turns `argc`/`argv` into typed C++ variables with almost no boilerplate. You create a `CLI::App`, bind options and flags to your own variables, and let CLI11 parse arguments and generate `--help` text automatically.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>CLI::App app{ <i>description</i> };</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>app.add_option( <i>names</i>, <i>variable</i>, <i>description</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>app.add_flag( <i>names</i>, <i>variable</i>, <i>description</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>CLI11_PARSE( <i>app</i>, <i>argc</i>, <i>argv</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`description`** *(1–3)* — human-readable text shown in the auto-generated `--help` output.
- **`names`** *(2, 3)* — comma-separated short and/or long names such as `"-n,--name"` or `"-s,--shout"`.
- **`variable`** *(2, 3)* — the C++ variable that receives the parsed value. Whatever value it already holds acts as the default when the argument is omitted.
- **`CLI11_PARSE`** *(4)* — convenience macro for `main` that calls `app.parse(argc, argv)`, handles `--help` and parse errors cleanly, and returns the exit code on failure.

---

## Explanation

An **option** (`add_option`) takes a value on the command line (such as `--name Kenura` or `-t 2`) and converts that text into the bound variable's C++ type (`std::string`, `int`, `double`, etc.). A **flag** (`add_flag`) takes no value: it is simply present or absent, flipping a `bool` to `true` when given.

Every `CLI::App` automatically registers `-h,--help` and builds the help screen from your option names, descriptions, and inferred variable types (`TEXT`, `INT`, etc.). Chaining `->capture_default_str()` prints the variable's initial value right inside the help text.

---

## Examples

### 1. Binding options, flags, and defaults

Initialize your C++ variables with their defaults, bind them to `CLI::App`, and parse the command line.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int main() {
    CLI::App app{"Greeter: says hello"};

    std::string name = "world";   // the default, used when --name is not given
    int times = 1;
    bool shout = false;

    app.add_option("-n,--name", name, "Who to greet");
    app.add_option("-t,--times", times, "How many times");
    app.add_flag("-s,--shout", shout, "Use capital letters");

    // in a real program: CLI11_PARSE(app, argc, argv);
    // here we pass the command line as a string so the example runs anywhere
    app.parse("--name Kenura -t 2 --shout");

    for (int i = 0; i < times; ++i)
        fmt::print("{} {}{}\n", shout ? "HELLO" : "Hello", name, shout ? "!" : "");
}
```

</CppRun>

Output:

```text
HELLO Kenura!
HELLO Kenura!
```

### 2. Automatic `--help` output

Every app gets `-h,--help` for free, and `->capture_default_str()` includes the default value in the generated help text.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int main() {
    CLI::App app{"Greeter: says hello"};
    app.name("greet");

    std::string name = "world";
    int times = 1;
    bool shout = false;
    app.add_option("-n,--name", name, "Who to greet")->capture_default_str();
    app.add_option("-t,--times", times, "How many times");
    app.add_flag("-s,--shout", shout, "Use capital letters");

    // --help is added for you
    fmt::print("{}", app.help());
}
```

</CppRun>

Output:

```text
Greeter: says hello


greet [OPTIONS]


OPTIONS:
  -h,     --help              Print this help message and exit
  -n,     --name TEXT [world]  
                              Who to greet
  -t,     --times INT         How many times
  -s,     --shout             Use capital letters
```

---

## Notes & gotchas

- **Use `CLI11_PARSE(app, argc, argv)` in real programs:** The string overload `app.parse("...")` is used in these posts so examples run without a terminal. In production `main()`, `CLI11_PARSE` parses `argc`/`argv`, prints help or error messages, and returns the right exit code.
- **Type hints come from your variables:** CLI11 infers labels like `TEXT` and `INT` in `--help` automatically from the C++ type of the variable you bind.
- **Defaults are hidden unless captured:** Setting `std::string name = "world";` sets the runtime default, but `--help` will only display `[world]` if you chain `->capture_default_str()`.

---

## See also

- [Positionals, required options and errors](/languages/cpp/CLI11/02-positionals-and-errors) — positional arguments, vectors, and handling `CLI::ParseError`
- [Validators: checking values](/languages/cpp/CLI11/03-validators) — rejecting out-of-range or invalid input during parsing
- [Pitfalls](/languages/cpp/CLI11/06-pitfalls) — common CLI11 surprises to avoid

## Official reference

- [CLI11 book: Basics](https://cliutils.github.io/CLI11/book/chapters/basics.html)
- [CLI11 book: Options](https://cliutils.github.io/CLI11/book/chapters/options.html)
- [CLI11 book: Flags](https://cliutils.github.io/CLI11/book/chapters/flags.html)
