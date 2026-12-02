---
title: "print and f-strings"
date: 2026-12-02
description: "Controlling print() output with sep, end, file and flush, and formatting values with f-strings and the format spec mini-language."
tags: [python, basics, formatting]
lang: python
topic: fundamentals
---

# `print` and f-strings

`print()` writes values to standard output; f-strings (`f"..."`) build the text. Together with the **format spec mini-language** after a `:` inside the braces, they cover almost all everyday formatting — padding, alignment, decimals, thousands separators, percentages and number bases.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>print(*<i>objects</i>, sep=" ", end="\n", file=sys.stdout, flush=False)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>f"text {<i>expression</i>} text"</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>f"{<i>expression</i>!<i>conversion</i>:<i>format_spec</i>}"</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>f"{<i>expression</i>=}"</code>
    <span class="syntax-num">(4) <span class="std-badge">since 3.8</span></span>
  </div>
  <div class="syntax-row">
    <code>[[<i>fill</i>]<i>align</i>][<i>sign</i>][#][0][<i>width</i>][<i>grouping</i>][.<i>precision</i>][<i>type</i>]</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** `print` converts each object with `str()`, joins them with `sep`, appends `end`, writes to `file`, and optionally flushes the buffer.
- **(2)** Any expression can go inside the braces — names, calls, arithmetic, method calls.
- **(3)** `!r` / `!s` / `!a` apply `repr()`, `str()` or `ascii()` first; the `format_spec` after `:` controls layout.
- **(4)** The `=` specifier prints the expression text, `=`, and its `repr` — ideal for debugging.
- **(5)** The format spec: `align` is `<` left, `>` right, `^` centre, `=` pad after sign; `grouping` is `,` or `_`; common `type`s are `d`, `f`, `e`, `%`, `b`, `o`, `x`, `X`, `s`.

---

## Explanation

f-strings are evaluated at runtime, in the current scope, every time the line executes. Since Python 3.12 (PEP 701) you can reuse the same quote type inside the braces and split expressions across lines, so `f"{user["name"]}"` is legal.

The format spec is passed to the value's `__format__` method, so each type defines what it accepts: numbers understand precision and grouping, `datetime` understands `%Y-%m-%d`, strings understand width and alignment. To produce a literal brace, double it inside the f-string (shown in example 4).

---

## Examples

### 1. `sep`, `end`, `file` and `flush`

```python
import sys

print("a", "b", "c")
print("a", "b", "c", sep=", ")
print("2026", "12", "02", sep="-")
print("no newline", end=" | ")
print("same line")
print("warning: disk almost full", file=sys.stderr)
print("progress...", flush=True)  # write immediately, even when piped
```

Output:

```text
a b c
a, b, c
2026-12-02
no newline | same line
progress...
warning: disk almost full
```

(The stderr line may appear in a different position — stdout and stderr are separate streams.)

### 2. Width, alignment and fill

```python
name, qty, price = "widget", 7, 3.5

print(f"|{name:<10}|{qty:>5}|{price:^9.2f}|")
print(f"|{name:*^12}|")
print(f"|{qty:05}|{-qty:05}|")
print(f"|{qty:+}|{-qty:+}|")
for item, cost in [("tea", 2.5), ("cake", 12.25)]:
    print(f"{item:.<10}{cost:.>8.2f}")
```

Output:

```text
|widget    |    7|  3.50   |
|***widget***|
|00007|-0007|
|+7|-7|
tea...........2.50
cake.........12.25
```

### 3. Precision, grouping, percentages and bases

```python
x = 1234567.891
ratio = 0.4567
n = 255

print(f"{x:.2f}")       # fixed-point, 2 decimals
print(f"{x:,.2f}")      # thousands separator
print(f"{x:_.1f}")      # underscore separator
print(f"{x:.3e}")       # scientific
print(f"{ratio:.1%}")   # multiply by 100, add %
print(f"{n:b} {n:o} {n:x} {n:X}")
print(f"{n:#b} {n:#o} {n:#x}")
print(f"{n:08b}")
print(f"{1_000_000:,d}")
```

Output:

```text
1234567.89
1,234,567.89
1_234_567.9
1.235e+06
45.7%
11111111 377 ff FF
0b11111111 0o377 0xff
11111111
1,000,000
```

### 4. Debugging with `=`, conversions and nested fields

```python
from datetime import date

user = "ada"
items = [1, 2, 3]
width, digits = 10, 3

print(f"{user=}")
print(f"{len(items) = }")
print(f"{user!r} vs {user!s}")
print(f"{3.14159265:{width}.{digits}f}|")
print(f"{date(2026, 12, 2):%d %b %Y}")
print(f"{{literal braces}} and {user}")
```

Output:

```text
user='ada'
len(items) = 3
'ada' vs ada
     3.142|
02 Dec 2026
{literal braces} and ada
```

Width and precision can themselves be `{fields}` — useful for column widths computed at runtime.

### 5. `str.format` and `%`-formatting (older styles)

You will meet these in older code and in logging calls. They use the same spec mini-language.

```python
print("{} has {:,} rows".format("users", 12345))
print("{name:>8}|{0:.1f}".format(2.25, name="pi-ish"))
print("%s scored %.1f%% (%d/%d)" % ("ada", 92.5, 37, 40))
```

Output:

```text
users has 12,345 rows
  pi-ish|2.2
ada scored 92.5% (37/40)
```

Note `2.25` rounds to `2.2`: it is round-half-to-even on the exact binary value (see [numbers](../variables-and-types/02-numbers-int-float-decimal)).

---

## Notes / Pitfalls

- **Precision on a non-number fails:** `f"{'abc':.2f}"` raises `ValueError: Unknown format code 'f' for object of type 'str'`.
- **`print` adds spaces for you.** `print("x =", x)` already separates with a space; don't add your own trailing space in the first string.
- **Don't build log messages with f-strings** in hot paths: `logging` accepts `log.info("user %s", name)` and only formats if the message is emitted.
- **Output is buffered** when piped to a file or another program; use `flush=True` (or `python -u`) for progress output that must appear immediately.
- **`!r` is your friend** for debugging strings — it shows quotes and escape characters like `\n` that `str()` hides.

---

## See also

- [Running Python & the main guard](./01-running-python-and-the-main-guard)
- [String basics](../strings/01-string-basics-indexing-and-slicing) — quotes, escapes and raw strings
- [String methods cookbook](../strings/02-string-methods-cookbook) — `center`, `zfill`, `ljust`

## Official reference

- [Format specification mini-language](https://docs.python.org/3/library/string.html#formatspec)
- [f-strings (formatted string literals)](https://docs.python.org/3/reference/lexical_analysis.html#f-strings)
- [`print()`](https://docs.python.org/3/library/functions.html#print)

Next: [Comments and docstrings](./03-comments-and-docstrings)
