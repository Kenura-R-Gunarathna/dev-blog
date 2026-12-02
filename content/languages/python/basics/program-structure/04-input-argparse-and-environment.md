---
title: "Input, argparse & environment"
date: 2026-12-02
description: "Getting data into a Python program with input(), sys.argv, argparse, os.environ and standard input."
tags: [python, basics, cli]
lang: python
topic: fundamentals
---

# Input, argparse & environment

A program can receive data in four common ways: **interactive prompts** (`input()`), **command-line arguments** (`sys.argv`, or better `argparse`), **environment variables** (`os.environ`) and **standard input** piped from another program (`sys.stdin`). Everything arrives as `str` — converting and validating is your job.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>text</i> = input(<i>prompt</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>sys.argv  # [<i>script</i>, <i>arg1</i>, <i>arg2</i>, ...]</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>parser = argparse.ArgumentParser(description=...)<br>parser.add_argument(<i>name_or_flags</i>, type=..., default=..., help=...)<br>args = parser.parse_args()</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>os.environ[<i>key</i>] &nbsp;/&nbsp; os.environ.get(<i>key</i>, <i>default</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>for <i>line</i> in sys.stdin: ...</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Prints `prompt` (no newline), reads one line, and returns it **without** the trailing newline. Raises `EOFError` if input ends.
- **(2)** A `list[str]` of raw arguments; index `0` is the script name.
- **(3)** Declarative argument parsing with type conversion, defaults, validation, `--help` and error messages for free.
- **(4)** A mapping of the process environment. `[key]` raises `KeyError` if missing; `.get` returns a default.
- **(5)** Iterates lines lazily from standard input, **including** the trailing `"\n"`.

---

## Explanation

`input()` is for small interactive tools and exercises; real CLIs should take arguments so they can be scripted. Reading `sys.argv` by hand is fine for one positional value, but as soon as you need flags, defaults or `--help`, use `argparse` (stdlib) — or a third-party library like Typer or Click.

Environment variables are the standard way to pass **configuration and secrets** (ports, URLs, API tokens) to programs in containers and CI. Treat them like any other untrusted string: provide defaults and convert types explicitly.

---

## Examples

### 1. `input()` and converting the result

```python
# ask.py
name = input("Name: ")
age = int(input("Age: "))
print(f"Hi {name.strip()}, next year you'll be {age + 1}.")
```

```bash
printf 'Ada\n36\n'  | python ask.py
printf 'Ada\nabc\n' | python ask.py
```

Output:

```text
Name: Age: Hi Ada, next year you'll be 37.
Name: Age: Traceback (most recent call last):
  File "ask.py", line 2, in <module>
    age = int(input("Age: "))
ValueError: invalid literal for int() with base 10: 'abc'
```

(When input is piped, the typed text is not echoed, so the prompts run together.) Wrap conversions in `try`/`except ValueError` and re-prompt in interactive tools.

### 2. Raw `sys.argv`

```python
# argv_demo.py
import sys

print(sys.argv)
print(f"script: {sys.argv[0]}, args: {sys.argv[1:]}")
```

```bash
python argv_demo.py hello "two words" 42
```

Output:

```text
['argv_demo.py', 'hello', 'two words', '42']
script: argv_demo.py, args: ['hello', 'two words', '42']
```

The shell does the splitting and quote removal; `42` is still a string.

### 3. A real CLI with `argparse`

```python
# resize.py
"""Resize images to a maximum width."""
import argparse
from pathlib import Path


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path, help="images to resize")
    parser.add_argument("-w", "--width", type=int, default=800,
                        help="max width in px (default: %(default)s)")
    parser.add_argument("-f", "--format", choices=["png", "jpg", "webp"], default="png")
    parser.add_argument("-v", "--verbose", action="store_true", help="print each file")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = parse_args()
    print(args)
    for f in args.files:
        if args.verbose:
            print(f"{f} -> {f.stem}.{args.format} @ {args.width}px")
```

```bash
python resize.py -v --width 640 a.png b.jpg
python resize.py -w big a.png
python resize.py --help
```

Output:

```text
Namespace(files=[PosixPath('a.png'), PosixPath('b.jpg')], width=640, format='png', verbose=True)
a.png -> a.png @ 640px
b.jpg -> b.png @ 640px
usage: resize.py [-h] [-w WIDTH] [-f {png,jpg,webp}] [-v] files [files ...]
resize.py: error: argument -w/--width: invalid int value: 'big'
usage: resize.py [-h] [-w WIDTH] [-f {png,jpg,webp}] [-v] files [files ...]

Resize images to a maximum width.

positional arguments:
  files                 images to resize

options:
  -h, --help            show this help message and exit
  -w, --width WIDTH     max width in px (default: 800)
  -f, --format {png,jpg,webp}
  -v, --verbose         print each file
```

Invalid input exits with code `2` and a usage line. Accepting an optional `argv` parameter lets tests call `parse_args(["-w", "10", "x.png"])` directly. (Python 3.12 prints `-w WIDTH, --width WIDTH` in the help; 3.13 shortened it.)

### 4. Environment variables

```python
# env_demo.py
import os

home = os.environ["HOME"]
debug = os.environ.get("APP_DEBUG", "0") == "1"
port = int(os.getenv("APP_PORT", "8000"))
print(f"{home=} {debug=} {port=}")
print(os.environ["MISSING_VAR"])
```

```bash
APP_DEBUG=1 HOME=/home/ada python env_demo.py
```

Output:

```text
home='/home/ada' debug=True port=8000
Traceback (most recent call last):
  File "env_demo.py", line 7, in <module>
    print(os.environ["MISSING_VAR"])
          ~~~~~~~~~~^^^^^^^^^^^^^^^
  File "<frozen os>", line 714, in __getitem__
KeyError: 'MISSING_VAR'
```

Use `os.environ[...]` for **required** settings (fail fast at startup) and `.get()` with a default for optional ones.

### 5. Reading piped lines from stdin

```python
# wc.py
import sys

total = 0
for line_no, line in enumerate(sys.stdin, start=1):
    line = line.rstrip("\n")
    total += len(line.split())
    print(f"{line_no}: {line!r}")
print(f"words: {total}")
```

```bash
printf 'the quick fox\njumps over\n\nthe lazy dog\n' | python wc.py
```

Output:

```text
1: 'the quick fox'
2: 'jumps over'
3: ''
4: 'the lazy dog'
words: 8
```

`sys.stdin.read()` slurps everything at once; iterating line by line keeps memory flat for huge inputs.

---

## Notes / Pitfalls

- **Everything is a string.** `"5" + 1` raises `TypeError`; convert with `int()`/`float()` and handle `ValueError`.
- **`bool("false")` is `True`** — any non-empty string is truthy. Compare env flags explicitly (`== "1"` or `.lower() in {"1", "true", "yes"}`).
- **`input()` raises `EOFError`** on <kbd>Ctrl</kbd>+<kbd>D</kbd> or empty piped input, and `KeyboardInterrupt` on <kbd>Ctrl</kbd>+<kbd>C</kbd>.
- **`argparse` `type=bool` is a trap** — it converts any non-empty string to `True`. Use `action="store_true"` or `argparse.BooleanOptionalAction` (gives `--flag/--no-flag`).
- **Never print secrets** read from the environment, even in debug output.

---

## See also

- [Running Python & the main guard](./01-running-python-and-the-main-guard) — `sys.exit` and exit codes
- [Bool, None and truthiness](../variables-and-types/03-bool-none-and-truthiness)
- [Numbers: int, float, Decimal](../variables-and-types/02-numbers-int-float-decimal) — `int()` and `float()` conversions

## Official reference

- [`argparse` tutorial](https://docs.python.org/3/howto/argparse.html)
- [`input()`](https://docs.python.org/3/library/functions.html#input)
- [`os.environ`](https://docs.python.org/3/library/os.html#os.environ)

Next: [Operators](./05-operators)
