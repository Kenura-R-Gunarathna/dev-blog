---
title: "Config files and environment variables"
date: 2026-11-09
description: "Loading settings from TOML/INI config files, overriding them with environment variables and flags, and exporting configs with config_to_str."
tags: [cpp, cli11]
lang: cpp
topic: cli
---

# Config files and environment variables

Real-world CLI tools rarely get all their settings from one place: defaults live in a config file, deployment tweaks come from environment variables, and one-off overrides come from command-line flags. CLI11 feeds all three layers into the exact same bound options with no extra parser needed.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>app.set_config( <i>option_name</i>, <i>default_filename</i>, <i>description</i> );</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>opt</i>-&gt;envname( <i>var_name</i> );</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>app.config_to_str( <i>default_also</i> );</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`option_name`, `default_filename`** *(1)* — registers a config flag (e.g. `"--config"`) that reads TOML or INI files; if `default_filename` is non-empty, CLI11 loads it automatically when present.
- **`var_name`** *(2)* — environment variable name to fall back to when the option isn't passed on the command line.
- **`default_also`** *(3)* — when `true`, `config_to_str()` includes options that kept their defaults; when `false`, it emits only explicitly set options.

---

## Explanation

CLI11 maps config file keys directly to your option names (dropping leading dashes) and resolves conflicts in a fixed priority order:

1. **Command-line flags** (highest priority — always win)
2. **Environment variables** (`->envname(...)`)
3. **Config file** (`set_config(...)`)
4. **C++ variable defaults** (lowest priority)

Going the other direction, `app.config_to_str()` serializes the active option values back into config-file format, which is handy for a `--write-config` flag or logging effective settings at startup.

---

## Examples

### 1. Reading settings from a config file

Attach a TOML/INI config file with `app.set_config()`; keys in the file populate your matching options automatically.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <fstream>

int main() {
    // Write a config file so this example is self-contained
    std::ofstream("server.toml") << "port = 9000\n"
                                    "host = \"0.0.0.0\"\n";

    CLI::App app;
    int port = 8080;
    std::string host = "localhost";

    app.set_config("--config", "server.toml", "Read settings from a file");
    app.add_option("--port", port);
    app.add_option("--host", host);

    app.parse("");
    fmt::print("server: {}:{}\n", host, port);
}
```

</CppRun>

Output:

```text
server: 0.0.0.0:9000
```

### 2. Environment variables and priority order

Chain `->envname("APP_LOG")` to read from the environment, and see how CLI flags override both the config file and environment variables.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>
#include <cstdlib>
#include <fstream>

int main() {
    std::ofstream("server.toml") << "port = 9000\n"
                                    "host = \"0.0.0.0\"\n";

    // Simulate: export APP_LOG=debug
    setenv("APP_LOG", "debug", 1);

    CLI::App app;
    int port = 8080;
    std::string host = "localhost";
    std::string log = "info";

    app.set_config("--config", "server.toml", "Read settings from a file");
    app.add_option("--port", port);
    app.add_option("--host", host);
    app.add_option("--log", log)->envname("APP_LOG");

    // No CLI flags: values come from the config file and environment
    app.parse("");
    fmt::print("from file/env: {}:{} log={}\n", host, port, log);

    // CLI flags override both the config file and the environment variable
    app.parse("--port 1234 --log warn");
    fmt::print("with flags:    {}:{} log={}\n", host, port, log);
}
```

</CppRun>

Output:

```text
from file/env: 0.0.0.0:9000 log=debug
with flags:    0.0.0.0:1234 log=warn
```

### 3. Saving settings back to a config file

Serialize the parsed options back into config text with `app.config_to_str(true)`.

<CppRun>

```cpp
#include <CLI/CLI.hpp>
#include <fmt/core.h>

int main() {
    CLI::App app;
    int port = 8080;
    std::string host = "localhost";
    std::string log = "info";

    app.add_option("--port", port);
    app.add_option("--host", host);
    app.add_option("--log", log);

    app.parse("--host 0.0.0.0 --port 1234 --log warn");

    // true includes default values as well as explicitly set options
    fmt::print("{}", app.config_to_str(true));
}
```

</CppRun>

Output:

```text
port=1234
host="0.0.0.0"
log="warn"
```

---

## Notes & gotchas

- **Default config files load automatically:** Passing `"server.toml"` as the second argument to `set_config` loads that file even when `--config` isn't passed; users can still override it with `--config other.toml`.
- **`setenv` is POSIX-only:** In the second example, `setenv` simulates an environment variable on Linux/macOS (Windows uses `_putenv_s`). In real apps, the shell or deployment environment sets the variable instead of your code.
- **Control what `config_to_str()` exports:** Pass `true` to include options that kept their defaults, or `false` to emit only options that were explicitly supplied during parsing.

---

## See also

- [Your first command-line app](/languages/cpp/CLI11/01-first-app) — defining options, flags, and defaults
- [Validators: checking values](/languages/cpp/CLI11/03-validators) — validating values whether they come from flags, env vars, or files
- [Pitfalls](/languages/cpp/CLI11/06-pitfalls) — subtle CLI11 behaviors when reusing apps or parsing vectors

## Official reference

- [CLI11 book: Config files](https://cliutils.github.io/CLI11/book/chapters/config.html)
- [CLI11 book: Options, environment variables](https://cliutils.github.io/CLI11/book/chapters/options.html)
