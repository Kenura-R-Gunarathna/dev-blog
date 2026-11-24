---
title: "Validators: checking values"
date: 2026-11-09
description: "CLI::Range, IsMember, ExistingFile, CheckedTransformer for enums, and needs/excludes between options."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Validators: checking values

Converting `"100"` to an `int` succeeds even if 100 threads makes no sense for your app. Validators and transformers run during parsing so invalid values and conflicting option combinations are rejected before your code ever runs.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>opt</i>-&gt;check( <i>validator</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>-&gt;transform( CLI::CheckedTransformer( <i>map</i>, CLI::ignore_case ) );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>-&gt;needs( <i>other_opt</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>-&gt;excludes( <i>other_opt</i> );</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`validator`** *(1)* — a built-in validator such as `CLI::Range(min, max)`, `CLI::IsMember({...})`, or `CLI::ExistingFile` that verifies the value without changing it.
- **`CheckedTransformer`** *(2)* — maps input strings through `map` (for example into an `enum`) and rejects any value not found in the map.
- **`needs(other_opt)`** *(3)* — requires `other_opt` to also be present whenever `opt` is given.
- **`excludes(other_opt)`** *(4)* — forbids `opt` and `other_opt` from being used together.

---

## Explanation

`->check(...)` validates an option's text during `parse()` and throws a `CLI::ParseError` if the check fails. `->transform(...)` goes one step further by rewriting the value before conversion—which makes `CLI::CheckedTransformer` ideal for mapping human-readable strings onto C++ `enum class` values.

For rules that span multiple options, `->needs(...)` and `->excludes(...)` encode dependencies directly in the parser instead of scattering `if` checks after `parse()`.

---

## Examples

### 1. Built-in validators (`Range`, `IsMember`, `ExistingFile`)

Attach built-in validators to restrict numeric bounds, allowed strings, or filesystem paths.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

void run(const std::string& args) {
    CLI::App app;
    int threads = 4;
    std::string mode = "fast";
    std::string input;

    app.add_option("-j,--threads", threads)->check(CLI::Range(1, 64));
    app.add_option("-m,--mode", mode)->check(CLI::IsMember({"fast", "safe", "debug"}));
    app.add_option("-i,--input", input)->check(CLI::ExistingFile);

    try {
        app.parse(args);
        fmt::print("ok: threads={} mode={}\n", threads, mode);
    } catch (const CLI::ParseError& e) {
        fmt::print("error: {}\n", e.what());
    }
}

int main() {
    run("-j 8 -m safe");
    run("-j 100");
    run("-m turbo");
    run("-i no_such_file.txt");
}
```

</CppRun>

Output:

```text
ok: threads=8 mode=safe
error: --threads: Value 100 not in range [1 - 64]
error: --mode: turbo not in {fast,safe,debug}
error: --input: File does not exist: no_such_file.txt
```

### 2. Mapping text to an `enum` with `CheckedTransformer`

Use `CLI::CheckedTransformer` with a `std::map` to parse named options directly into an `enum class`, optionally ignoring case.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <map>

enum class Level { low, medium, high };

int main() {
    CLI::App app;
    Level level = Level::low;
    std::map<std::string, Level> names{
        {"low", Level::low}, {"medium", Level::medium}, {"high", Level::high}};

    // turn the text into the enum, ignoring case
    app.add_option("-l,--level", level)
        ->transform(CLI::CheckedTransformer(names, CLI::ignore_case));

    app.parse("--level HIGH");
    fmt::print("level as int: {}\n", static_cast<int>(level));

    try {
        app.parse("--level extreme");
    } catch (const CLI::ParseError& e) {
        fmt::print("error: {}\n", e.what());
    }
}
```

</CppRun>

Output:

```text
level as int: 2
error: --level: Check extreme value in {high->2,low->0,medium->1} OR {2,0,1} FAILED
```

### 3. Dependencies between options with `needs` and `excludes`

Express cross-option constraints directly on the option pointers returned by `add_option`.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

void run(const std::string& args) {
    CLI::App app;
    std::string user, password, token;

    auto u = app.add_option("--user", user);
    auto p = app.add_option("--password", password);
    auto t = app.add_option("--token", token);

    p->needs(u);       // --password only makes sense with --user
    t->excludes(u);    // log in with a token OR a user, not both

    try {
        app.parse(args);
        fmt::print("ok\n");
    } catch (const CLI::ParseError& e) {
        fmt::print("error: {}\n", e.what());
    }
}

int main() {
    run("--user kenura --password secret");
    run("--password secret");
    run("--token abc --user kenura");
}
```

</CppRun>

Output:

```text
ok
error: --password requires --user
error: --user excludes --token
```

---

## Notes & gotchas

- **Combining validators:** You can combine validators with `&` and `|`, such as `CLI::ExistingFile | CLI::ExistingDirectory`.
- **More built-in validators:** CLI11 also ships with `CLI::ExistingDirectory`, `CLI::NonexistentPath`, `CLI::PositiveNumber`, and `CLI::ValidIPV4`.
- **`CheckedTransformer` error messages are raw:** Its default error prints internal enum integer values (`{high->2,...}`). If users will see it, list valid choices in the option description or catch the error and format your own message.

---

## See also

- [Positionals, required options and errors](/languages/cpp/CLI11/02-positionals-and-errors) — required options and catching `CLI::ParseError`
- [Subcommands](/languages/cpp/CLI11/04-subcommands) — organizing options under `git`-style subcommands
- [Config files and environment variables](/languages/cpp/CLI11/05-config-and-env) — loading and validating settings from TOML/INI and env vars

## Official reference

- [CLI11 book: Validators](https://cliutils.github.io/CLI11/book/chapters/validators.html)
- [CLI11 book: Options, needs and excludes](https://cliutils.github.io/CLI11/book/chapters/options.html)
