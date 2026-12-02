---
title: "String methods cookbook"
date: 2026-12-02
description: "The everyday str methods — split, join, strip, replace, find, startswith, case conversion, is* tests, partition, removeprefix and padding — each with output."
tags: [python, basics, strings]
lang: python
topic: fundamentals
---

# String methods cookbook

Strings come with dozens of methods. Because strings are immutable, **every method returns a new value** and leaves the original untouched — so you must assign or use the result. This page groups the methods you'll reach for daily, each with real output.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>s</i>.split(<i>sep</i>=None, maxsplit=-1) &nbsp; <i>sep</i>.join(<i>iterable</i>)</code>
    <span class="syntax-num">(1) split / join</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.strip(<i>chars</i>) &nbsp; <i>s</i>.removeprefix(<i>p</i>) &nbsp; <i>s</i>.removesuffix(<i>x</i>)</code>
    <span class="syntax-num">(2) trimming</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.find(<i>sub</i>) &nbsp; <i>s</i>.index(<i>sub</i>) &nbsp; <i>s</i>.startswith(<i>prefix_or_tuple</i>) &nbsp; <i>s</i>.replace(<i>old</i>, <i>new</i>, <i>count</i>)</code>
    <span class="syntax-num">(3) search / replace</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>.lower() &nbsp; <i>s</i>.casefold() &nbsp; <i>s</i>.isdigit() &nbsp; <i>s</i>.partition(<i>sep</i>) &nbsp; <i>s</i>.zfill(<i>width</i>)</code>
    <span class="syntax-num">(4) case / tests / layout</span>
  </div>
</div>

- **(1)** `split()` with no argument splits on **runs of whitespace** and drops empty strings; with a `sep` it splits on that exact string and keeps empties. `join` is called on the **separator**.
- **(2)** `strip(chars)` removes any of the given **characters** from both ends; `removeprefix`/`removesuffix` (3.9+) remove an exact **substring** once.
- **(3)** `find` returns `-1` when missing; `index` raises `ValueError`. `startswith`/`endswith` accept a tuple of options.
- **(4)** Case conversion, character-class tests, splitting at the first separator, and padding.

---

## Explanation

Method chaining works naturally because each call returns a new string: `line.strip().lower().split(",")`. For anything more complex than fixed substrings — patterns, character classes, repeated groups — move to the `re` module.

---

## Examples

### 1. Splitting

```python
print("  a  b\tc\n".split())
print("a,b,,c".split(","))
print("k=v=w".split("=", 1), "k=v=w".rsplit("=", 1))
print("/usr/local/bin".split("/"))
print("one\ntwo\r\nthree\n".splitlines())
print("one\ntwo\n".split("\n"))
```

Output:

```text
['a', 'b', 'c']
['a', 'b', '', 'c']
['k', 'v=w'] ['k=v', 'w']
['', 'usr', 'local', 'bin']
['one', 'two', 'three']
['one', 'two', '']
```

`splitlines()` handles `\r\n` and doesn't produce a trailing empty string — prefer it for text with lines.

### 2. Joining

```python
words = ["red", "green", "blue"]
print(", ".join(words))
print("".join(reversed("stressed")))
print("\n".join(f"- {w}" for w in words))
nums = [1, 2, 3]
print("+".join(str(n) for n in nums), "=", sum(nums))
```

Output:

```text
red, green, blue
desserts
- red
- green
- blue
1+2+3 = 6
```

`join` only accepts strings — `",".join([1, 2])` raises `TypeError: sequence item 0: expected str instance, int found`.

### 3. Stripping and removing prefixes

```python
raw = "\t  hello world \n"
print(repr(raw.strip()), repr(raw.lstrip()), repr(raw.rstrip()))
print("xxhixyx".strip("xy"))                  # a SET of characters
print("report.csv.csv".removesuffix(".csv"))
print("https://example.com".removeprefix("https://"))
print("https://example.com".lstrip("htps:/"))  # surprise!
```

Output:

```text
'hello world' 'hello world \n' '\t  hello world'
hi
report.csv
example.com
example.com
```

The last line only works by luck: `lstrip("htps:/")` strips any of those characters, so `"https://shop.com"` would become `"op.com"`. Use `removeprefix` for exact prefixes.

### 4. Searching and replacing

```python
s = "the cat sat on the mat"
print(s.find("the"), s.find("the", 1), s.rfind("the"), s.find("dog"))
print(s.count("at"), s.replace("at", "og"), s.replace("the", "a", 1))
filename = "photo.JPG"
print(filename.lower().endswith((".jpg", ".jpeg", ".png")))
print(s.startswith("cat", 4))
print(s.index("dog"))
```

Output:

```text
0 15 15 -1
3 the cog sog on the mog a cat sat on the mat
True
True
Traceback (most recent call last):
  File "example.py", line 7, in <module>
    print(s.index("dog"))
          ~~~~~~~^^^^^^^
ValueError: substring not found
```

### 5. Case conversion

```python
s = "hello wORLD, it's python"
print(s.upper())
print(s.lower())
print(s.title())
print(s.capitalize())
print(s.swapcase())
print("Straße".lower(), "Straße".casefold())
print("STRASSE".casefold() == "Straße".casefold())
```

Output:

```text
HELLO WORLD, IT'S PYTHON
hello world, it's python
Hello World, It'S Python
Hello world, it's python
HELLO World, IT'S PYTHON
straße strasse
True
```

`title()` capitalises after **any** non-letter (note `It'S`). Use `casefold()` for case-insensitive comparisons.

### 6. Character tests

```python
for s in ["123", "12.5", "-4", "²", "abc", "abc123", "   ", ""]:
    print(f"{s!r:8} digit={s.isdigit()!s:5} decimal={s.isdecimal()!s:5} "
          f"alpha={s.isalpha()!s:5} alnum={s.isalnum()!s:5} space={s.isspace()}")
```

Output:

```text
'123'    digit=True  decimal=True  alpha=False alnum=True  space=False
'12.5'   digit=False decimal=False alpha=False alnum=False space=False
'-4'     digit=False decimal=False alpha=False alnum=False space=False
'²'      digit=True  decimal=False alpha=False alnum=True  space=False
'abc'    digit=False decimal=False alpha=True  alnum=True  space=False
'abc123' digit=False decimal=False alpha=False alnum=True  space=False
'   '    digit=False decimal=False alpha=False alnum=False space=True
''       digit=False decimal=False alpha=False alnum=False space=False
```

None of these validate numbers like `"-4"` or `"12.5"`. To check "is this a number?", try `float(s)` and catch `ValueError`.

### 7. `partition` and padding

```python
print("key=value=x".partition("="))
print("no-separator".partition("="))
print("a.b.c".rpartition("."))
print(repr("hi".center(10, "*")), repr("hi".ljust(6)), repr("hi".rjust(6, ".")))
print("42".zfill(5), "-42".zfill(5))
```

Output:

```text
('key', '=', 'value=x')
('no-separator', '', '')
('a.b', '.', 'c')
'****hi****' 'hi    ' '....hi'
00042 -0042
```

`partition` always returns a 3-tuple, so `key, _, value = line.partition("=")` never fails to unpack.

---

## Notes / Pitfalls

- **Forgetting to assign:** `s.strip()` on its own line does nothing useful — write `s = s.strip()`.
- **`strip`/`lstrip`/`rstrip` take a character set**, not a substring (see example 3).
- **`split(" ")` ≠ `split()`**: the former keeps empty strings for repeated spaces.
- **`in` beats `find` for yes/no questions:** `if "x" in s:` is clearer than `if s.find("x") != -1:`.
- **`isdigit()` accepts superscripts** like `"²"`, which `int()` rejects. Use `isdecimal()` or `try: int(s)`.

---

## See also

- [String basics: indexing and slicing](./01-string-basics-indexing-and-slicing)
- [Bytes, Unicode and encoding](./03-bytes-unicode-and-encoding) — `casefold` and normalisation
- [`print` and f-strings](../program-structure/02-print-and-f-strings) — format-spec padding

## Official reference

- [String methods](https://docs.python.org/3/library/stdtypes.html#string-methods)
- [`re` — regular expressions](https://docs.python.org/3/library/re.html)

Next: [Bytes, Unicode and encoding](./03-bytes-unicode-and-encoding)
