---
title: "Subcommands"
date: 2026-11-09
description: "git-style commands with add_subcommand, require_subcommand, and callbacks."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Subcommands

Tools like `git` group behavior into subcommands (`git add`, `git commit`), each with its own options and help text. In CLI11, every subcommand is simply another `CLI::App` attached to a parent app with `add_subcommand()`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>CLI::App* sub = app.add_subcommand( <i>name</i>, <i>description</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>app.require_subcommand( <i>count</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>sub-&gt;callback( <i>fn</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`name`, `description`** *(1)* — the subcommand keyword and its summary in the parent app's `--help` output.
- **`require_subcommand(count)`** *(2)* — enforces how many subcommands must be selected (e.g. `1` for exactly one; a two-argument overload accepts `(min, max)`).
- **`callback(fn)`** *(3)* — a `std::function<void()>` invoked automatically after a successful parse if that subcommand was chosen.

---

## Explanation

Because `add_subcommand()` returns a `CLI::App*`, you configure a subcommand with the exact same `add_option()`, `add_flag()`, and validator calls as the root app.

After `app.parse()`, you have two ways to dispatch:
1. Check `if (*sub)` — a `CLI::App` converts to `true` when it was matched on the command line.
2. Attach a `sub->callback(...)` — CLI11 runs the selected subcommand's callback automatically, avoiding a long `if / else if` chain in `main`.

---

## Examples

### 1. Defining subcommands and checking `*sub`

Create subcommands with their own options, enforce `require_subcommand(1)`, and branch on `*add` / `*commit`.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

void run(const std::string& args) {
    CLI::App app{"tiny git"};
    app.require_subcommand(1);   // exactly one subcommand

    auto add = app.add_subcommand("add", "Add files");
    std::string file;
    bool force = false;
    add->add_option("file", file)->required();
    add->add_flag("-f,--force", force);

    auto commit = app.add_subcommand("commit", "Record changes");
    std::string message;
    commit->add_option("-m,--message", message)->required();

    try {
        app.parse(args);
    } catch (const CLI::ParseError& e) {
        fmt::print("error: {}\n", e.what());
        return;
    }

    if (*add)                      // true if "add" was used
        fmt::print("adding {}{}\n", file, force ? " (forced)" : "");
    else if (*commit)
        fmt::print("committing: {}\n", message);
}

int main() {
    run("add main.cpp");
    run("add -f notes.txt");
    run("commit -m \"first commit\"");
    run("commit");
    run("push");
}
```

</CppRun>

Output:

```text
adding main.cpp
adding notes.txt (forced)
committing: first commit
error: --message is required
error: A subcommand is required
```

### 2. Dispatching subcommands with `callback()`

Register a callback on each subcommand so parsing automatically runs the right handler without an `if`/`else` chain.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int main() {
    CLI::App app{"tiny git"};
    app.name("git");
    app.require_subcommand(1);

    // callbacks: each subcommand runs its own code, no if/else chain in main
    auto add = app.add_subcommand("add", "Add files");
    auto file = std::make_shared<std::string>();
    add->add_option("file", *file)->required();
    add->callback([file] { fmt::print("adding {}\n", *file); });

    auto status = app.add_subcommand("status", "Show the working tree status");
    status->callback([] { fmt::print("nothing to commit\n"); });

    fmt::print("{}\n", app.help());

    app.parse("status");
    app.parse("add README.md");
}
```

</CppRun>

Output:

```text
tiny git


git [OPTIONS] SUBCOMMAND


OPTIONS:
  -h,     --help              Print this help message and exit

SUBCOMMANDS:
  add                         Add files
  status                      Show the working tree status

nothing to commit
adding README.md
```

---

## Notes & gotchas

- **Unknown subcommands report a generic error:** Passing an unrecognized word like `push` triggers `"A subcommand is required"` rather than `"unknown command"`, because CLI11 only sees that no registered subcommand matched.
- **Mind captured variable lifetimes in callbacks:** A callback runs during `app.parse()`. If you set up subcommands inside a helper function, store their bound options in a `std::shared_ptr` or a struct that outlives `parse()`.
- **Subcommands can be nested:** Since every subcommand is a `CLI::App`, you can call `sub->add_subcommand(...)` to build multi-level CLIs (like `git remote add`).

---

## See also

- [Your first command-line app](/languages/cpp/CLI11/01-first-app) — creating a `CLI::App` and binding options
- [Positionals, required options and errors](/languages/cpp/CLI11/02-positionals-and-errors) — required arguments and `CLI::ParseError`
- [Pitfalls](/languages/cpp/CLI11/06-pitfalls) — common CLI11 surprises including subcommand errors

## Official reference

- [CLI11 book: Subcommands](https://cliutils.github.io/CLI11/book/chapters/subcommands.html)
