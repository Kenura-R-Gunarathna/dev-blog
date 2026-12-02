---
title: "String basics: indexing and slicing"
date: 2026-12-02
description: "Creating Python strings with single, double, triple and raw quotes, escape sequences, immutability, indexing, slicing with steps, len() and the in operator."
tags: [python, basics, strings]
lang: python
topic: fundamentals
---

# String basics: indexing and slicing

A Python `str` is an **immutable sequence of Unicode code points**. You can index it, slice it, loop over it and test membership like any other sequence — but you can never change it in place; every "modification" builds a new string.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>'single' &nbsp; "double" &nbsp; """triple""" &nbsp; '''triple'''</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>r"raw \n stays as backslash-n"</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>[<i>i</i>] &nbsp;&nbsp; <i>s</i>[-1]</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>s</i>[<i>start</i>:<i>stop</i>:<i>step</i>]</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>len(<i>s</i>) &nbsp;&nbsp; <i>sub</i> in <i>s</i> &nbsp;&nbsp; <i>s</i> + <i>t</i> &nbsp;&nbsp; <i>s</i> * <i>n</i></code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** Single and double quotes are identical; pick one (PEP 8 doesn't mind, Ruff/Black default to `"`) and use the other to avoid escaping. Triple quotes span lines.
- **(2)** A **raw** string treats backslashes literally — essential for regular expressions and Windows paths.
- **(3)** Zero-based indexing; negative indexes count from the end (`-1` is the last character). Out of range raises `IndexError`.
- **(4)** Slicing returns a new string from `start` (inclusive) to `stop` (exclusive), taking every `step`-th character. All three parts are optional, and out-of-range bounds are clamped silently.
- **(5)** Length in code points, substring test, concatenation, repetition.

---

## Explanation

Think of indexes as pointing **between** characters:

```text
 +---+---+---+---+---+---+
 | P | y | t | h | o | n |
 +---+---+---+---+---+---+
 0   1   2   3   4   5   6
-6  -5  -4  -3  -2  -1
```

`s[1:4]` is everything between positions 1 and 4 → `"yth"`. A slice's length is `stop - start` (for positive step), which makes `s[:n] + s[n:] == s` always true.

Common escape sequences: `\n` newline, `\t` tab, `\\` backslash, `\'` and `\"` quotes, `\u00e9` / `\N{EM DASH}` Unicode characters, `\x41` hex byte value. Adjacent string literals are **concatenated at compile time**, which is handy for wrapping long strings inside parentheses.

Python has no separate `char` type: `s[0]` is just a string of length 1.

---

## Examples

### 1. Quotes, escapes and raw strings

```python
print('She said "hi"')
print("It's fine")
print("tab:\tend\nnew line, backslash: \\")
print("caf\u00e9 \N{EM DASH} \x41")
print(r"C:\new\table", len(r"\n"), len("\n"))
long = ("adjacent literals "
        "are joined")
print(long)
print("""line one
line two""")
```

Output:

```text
She said "hi"
It's fine
tab:	end
new line, backslash: \
café — A
C:\new\table 2 1
adjacent literals are joined
line one
line two
```

### 2. Indexing

```python
s = "Python"
print(s[0], s[5], s[-1], s[-6])
print(len(s), s[len(s) - 1])
print(s[6])
```

Output:

```text
P n n P
6 n
Traceback (most recent call last):
  File "example.py", line 4, in <module>
    print(s[6])
          ~^^^
IndexError: string index out of range
```

### 3. Slicing with start, stop and step

```python
s = "Python"
print(s[1:4], s[:2], s[2:], s[:])
print(s[-3:], s[:-3])
print(s[::2], s[1::2])
print(s[::-1])               # reverse
print(s[4:1:-1])             # walk backwards from 4 down to 2
print(repr(s[10:20]), s[-100:2])   # out of range: clamped, no error
```

Output:

```text
yth Py thon Python
hon Pyt
Pto yhn
nohtyP
oht
'' Py
```

### 4. Immutability

```python
s = "hello"
t = "J" + s[1:]              # build a new string instead
print(t, s)
s[0] = "J"
```

Output:

```text
Jello hello
Traceback (most recent call last):
  File "example.py", line 4, in <module>
    s[0] = "J"
    ~^^^
TypeError: 'str' object does not support item assignment
```

### 5. `len`, `in`, `+`, `*` and iteration

```python
word = "banana"
print(len(word), "nan" in word, "x" not in word)
print("-" * 10)
print(word + "!" * 3)
print([c for c in word if c != "a"])
print(word.count("a"), "".join(sorted(set(word))))
```

Output:

```text
6 True True
----------
banana!!!
['b', 'n', 'n']
3 abn
```

---

## Notes / Pitfalls

- **Raw strings can't end in a single backslash:** `r"C:\dir\"` is a `SyntaxError`. Use `pathlib.Path` for paths instead.
- **Unknown escapes warn:** `"\d"` triggers a `SyntaxWarning` about an invalid escape sequence (since 3.12; it will become an error in a future version). Use `r"\d"` for regex.
- **Building strings in a loop with `+=`** creates a new string each time; collect parts in a list and `"".join(parts)` at the end.
- **`len()` counts code points, not bytes or visible characters.** Emoji and combining accents may count as more than one — see [bytes, Unicode and encoding](./03-bytes-unicode-and-encoding).
- **Slices copy.** For huge strings, avoid repeated slicing in tight loops; use indexes or `str.find` with start positions.

---

## See also

- [String methods cookbook](./02-string-methods-cookbook)
- [`print` and f-strings](../program-structure/02-print-and-f-strings) — formatting strings
- [`for` and `range`](../loops/01-for-and-range) — iterating over characters

## Official reference

- [Text sequence type — `str`](https://docs.python.org/3/library/stdtypes.html#text-sequence-type-str)
- [String and bytes literals](https://docs.python.org/3/reference/lexical_analysis.html#string-and-bytes-literals)
- [Common sequence operations](https://docs.python.org/3/library/stdtypes.html#common-sequence-operations)

Next: [String methods cookbook](./02-string-methods-cookbook)
