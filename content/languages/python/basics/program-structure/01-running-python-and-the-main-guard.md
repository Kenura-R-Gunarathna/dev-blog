---
title: "Running Python & the main guard"
date: 2026-12-02
description: "How to run Python code with python, uv run, and the REPL, and why scripts use if __name__ == \"__main__\" and sys.exit."
tags: [python, basics, program-structure]
lang: python
topic: fundamentals
---

# Running Python & the main guard

Every `.py` file is both a **script** you can run and a **module** other code can import. The `if __name__ == "__main__":` guard lets one file serve both roles: code under the guard runs only when the file is executed directly, never when it is imported.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>python <i>script.py</i> [<i>args...</i>]</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>uv run <i>script.py</i> [<i>args...</i>]</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>python -m <i>package.module</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>if __name__ == "__main__":<br>&nbsp;&nbsp;&nbsp;&nbsp;sys.exit(main())</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** Runs a file with whichever `python` is first on your `PATH` (or the active virtualenv).
- **(2)** Runs the file inside the project's uv-managed environment, syncing dependencies first. Outside a project it uses a temporary environment.
- **(3)** Runs a module by its **import name**, with the current directory on `sys.path`. Needed for files inside packages that use imports like `from .utils import x`.
- **(4)** The main guard. `__name__` is `"__main__"` when the file is the entry point, and the module's name (e.g. `"greet"`) when imported.

---

## Explanation

When Python starts a program it executes the entry file **top to bottom**. There is no special `main()` function — `def` statements just create function objects, and any bare statement (a `print`, a loop) runs immediately.

Python sets the global variable `__name__` for every module:

| How the file is loaded | `__name__` |
|---|---|
| `python greet.py` | `"__main__"` |
| `python -m greet` | `"__main__"` |
| `import greet` | `"greet"` |

Wrapping the entry-point logic in a `main()` function and calling it under the guard keeps imports side-effect free (tests and other modules can import your functions without triggering the program) and keeps variables out of the global scope.

**The REPL.** Running `python` (or `uv run python`) with no file starts the interactive interpreter with a `>>>` prompt; `python -i script.py` runs a script and then drops you into the REPL with its globals available. Exit with `exit()` or <kbd>Ctrl</kbd>+<kbd>D</kbd>.

---

## Examples

### 1. One file, two behaviours

```python
# greet.py
"""A tiny module that is also a runnable script."""

print(f"loading greet, __name__ = {__name__!r}")


def greet(name: str) -> str:
    return f"Hello, {name}!"


def main() -> None:
    print(greet("world"))


if __name__ == "__main__":
    main()
```

```bash
python greet.py
python -c "import greet; print(greet.greet('Ada'))"
```

Output:

```text
loading greet, __name__ = '__main__'
Hello, world!
loading greet, __name__ = 'greet'
Hello, Ada!
```

The top-level `print` runs in both cases; `main()` only runs when the file is the entry point.

### 2. Exit codes with `sys.exit`

Shells and CI systems read a process's **exit code**: `0` means success, anything else is failure. Returning an `int` from `main()` and passing it to `sys.exit` is the conventional pattern.

```python
# cli.py
import sys


def main(argv: list[str]) -> int:
    if not argv:
        print("usage: cli.py NAME", file=sys.stderr)
        return 2
    print(f"hi {argv[0]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
```

```bash
python cli.py Ada; echo "exit=$?"
python cli.py;     echo "exit=$?"
```

Output:

```text
hi Ada
exit=0
usage: cli.py NAME
exit=2
```

`sys.exit("some message")` is a shortcut that prints the message to **stderr** and exits with code `1`:

```bash
python -c 'import sys; sys.exit("fatal: config file missing")'; echo "exit=$?"
```

```text
fatal: config file missing
exit=1
```

### 3. Executable scripts with a shebang

On Linux and macOS, a first line starting with `#!` tells the OS which interpreter to use, so the file can run without typing `python`.

```bash
cat > hello <<'EOF'
#!/usr/bin/env python3
print("hello from a shebang script")
EOF
chmod +x hello
./hello
```

Output:

```text
hello from a shebang script
```

With uv you can use `#!/usr/bin/env -S uv run --script` together with an inline metadata block (PEP 723) so the script carries its own dependencies:

```python
#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["httpx"]
# ///
import httpx

print(httpx.get("https://example.com").status_code)
```

---

## Notes / Pitfalls

- **`sys.exit` raises an exception.** It raises `SystemExit`, so `finally` blocks and context managers still run — and a bare `except:` will swallow it. Catch `Exception`, not everything.
- **Don't name files after stdlib modules.** A local `random.py` or `json.py` shadows the real module for every import in that directory.
- **Relative imports need `-m`.** `python pkg/tool.py` fails with `ImportError: attempted relative import with no known parent package`; run `python -m pkg.tool` from the project root instead.
- **The shebang is ignored on Windows** by `cmd.exe`; use `py script.py` or `uv run`.
- **Use `uv run` in projects.** It guarantees the right interpreter and locked dependencies, so you never run against a stale global install.

---

## See also

- [`print` and f-strings](./02-print-and-f-strings) — writing output
- [Input, argparse & environment](./04-input-argparse-and-environment) — reading `sys.argv` properly
- [Python basics quick reference](../01-variables-and-types) — the condensed overview

## Official reference

- [`__main__` — top-level code environment](https://docs.python.org/3/library/__main__.html)
- [`sys.exit`](https://docs.python.org/3/library/sys.html#sys.exit)
- [uv: running scripts](https://docs.astral.sh/uv/guides/scripts/)

Next: [`print` and f-strings](./02-print-and-f-strings)
