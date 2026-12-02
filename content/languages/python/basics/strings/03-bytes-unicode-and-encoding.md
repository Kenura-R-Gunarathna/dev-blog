---
title: "Bytes, Unicode and encoding"
date: 2026-12-02
description: "The difference between str and bytes, encoding and decoding with UTF-8, error handlers, ord/chr, and Unicode normalisation."
tags: [python, basics, unicode]
lang: python
topic: fundamentals
---

# Bytes, Unicode and encoding

Python 3 draws a hard line between **text** (`str`, a sequence of Unicode code points) and **binary data** (`bytes`, a sequence of integers 0–255). Converting text to bytes is **encoding**; bytes to text is **decoding**. Files, sockets, HTTP bodies and subprocess output are bytes at the boundary — decode them as early as possible and encode as late as possible.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>b"raw bytes" &nbsp; bytes([72, 105]) &nbsp; bytearray(<i>n</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>text</i>.encode(encoding="utf-8", errors="strict")</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>data</i>.decode(encoding="utf-8", errors="strict")</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>ord(<i>char</i>) &nbsp; chr(<i>code_point</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>open(<i>path</i>, encoding="utf-8") &nbsp; open(<i>path</i>, "rb")</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** `bytes` literals allow only ASCII characters (use `\x..` escapes for others); `bytearray` is the mutable version.
- **(2)** `str` → `bytes`. UTF-8 is the default and the right choice almost always.
- **(3)** `bytes` → `str`. `errors` can be `"strict"` (raise), `"replace"` (use `�`), `"ignore"`, `"backslashreplace"` or `"surrogateescape"`.
- **(4)** Convert between a one-character string and its integer code point.
- **(5)** Text-mode files encode/decode for you — **always pass `encoding=`**; binary mode (`"b"`) returns raw `bytes`.

---

## Explanation

A **code point** is a number assigned by Unicode (`"A"` is U+0041, `"é"` is U+00E9, `"🐍"` is U+1F40D). An **encoding** is a rule for turning code points into bytes. UTF-8 uses 1 byte for ASCII and 2–4 bytes for everything else, so `len()` of a `str` and of its encoded `bytes` often differ.

Indexing `bytes` gives an **`int`**, not a one-byte `bytes` object — slicing gives `bytes`.

Some characters can be written in more than one way: `"é"` may be a single code point (U+00E9) or `"e"` followed by a combining accent (U+0301). They look identical but compare unequal. `unicodedata.normalize("NFC", s)` converts both to the same canonical form; do this before comparing or storing user input.

---

## Examples

### 1. `str` vs `bytes`

```python
text = "café 🐍"
data = text.encode("utf-8")
print(type(text).__name__, len(text), text)
print(type(data).__name__, len(data), data)
print(data[0], data[:3], list(data[3:5]))
print(data.decode("utf-8") == text)
print(data.hex(" "))
```

Output:

```text
str 6 café 🐍
bytes 10 b'caf\xc3\xa9 \xf0\x9f\x90\x8d'
99 b'caf' [195, 169]
True
63 61 66 c3 a9 20 f0 9f 90 8d
```

### 2. Mixing them is an error

```python
print(b"abc" == "abc")
print(b"id=" + "42")
```

Output:

```text
False
Traceback (most recent call last):
  File "example.py", line 2, in <module>
    print(b"id=" + "42")
          ~~~~~~~^~~~~~
TypeError: can't concat str to bytes
```

### 3. Error handlers

```python
latin = "naïve".encode("latin-1")
print(latin)
print(latin.decode("utf-8", errors="replace"))
print(latin.decode("utf-8", errors="backslashreplace"))
print("naïve €".encode("ascii", errors="ignore"))
print("naïve €".encode("ascii", errors="xmlcharrefreplace"))
print(latin.decode("utf-8"))
```

Output:

```text
b'na\xefve'
na�ve
na\xefve
b'nave '
b'na&#239;ve &#8364;'
Traceback (most recent call last):
  File "example.py", line 7, in <module>
    print(latin.decode("utf-8"))
          ~~~~~~~~~~~~^^^^^^^^^
UnicodeDecodeError: 'utf-8' codec can't decode byte 0xef in position 2: invalid continuation byte
```

A `UnicodeDecodeError` almost always means "these bytes were written with a different encoding than the one you're decoding with".

### 4. `ord`, `chr` and escapes

```python
for ch in "Aé€🐍":
    print(ch, ord(ch), hex(ord(ch)), len(ch.encode()))
print(chr(65), chr(0x1F600), "€", "\U0001F40D", "\N{SNAKE}")
print("A" < "a" < "é", sorted(["b", "B", "a", "A"]))
```

Output:

```text
A 65 0x41 1
é 233 0xe9 2
€ 8364 0x20ac 3
🐍 128013 0x1f40d 4
A 😀 € 🐍 🐍
True ['A', 'B', 'a', 'b']
```

String comparison is by code point, so uppercase sorts before lowercase. Use `sorted(words, key=str.casefold)` for human ordering.

### 5. Normalisation

```python
import unicodedata

composed = "café"            # é as one code point
decomposed = "café"         # e + combining acute accent
print(composed, decomposed, composed == decomposed)
print(len(composed), len(decomposed))
nfc = unicodedata.normalize("NFC", decomposed)
print(nfc == composed, len(nfc))
print([unicodedata.name(c) for c in decomposed[-2:]])
```

Output:

```text
café café False
4 5
True 4
['LATIN SMALL LETTER E', 'COMBINING ACUTE ACCENT']
```

### 6. Reading and writing files

```python
from pathlib import Path

p = Path("greeting.txt")
p.write_text("héllo\n", encoding="utf-8")
print(p.read_bytes())
print(repr(p.read_text(encoding="utf-8")))
p.unlink()
```

Output:

```text
b'h\xc3\xa9llo\n'
'héllo\n'
```

---

## Notes / Pitfalls

- **Always specify `encoding="utf-8"`** when opening text files. Without it Python uses the platform's locale encoding (often cp1252 on Windows). Python 3.15 makes UTF-8 the default (PEP 686), but explicit is still clearer; `python -X utf8` opts in on older versions.
- **`str(b"abc")` doesn't decode** — it gives the repr `"b'abc'"`. Use `.decode()`.
- **`len()` is not display width.** Emoji with skin tones or flags are several code points; CJK characters are double-width in terminals.
- **Don't guess encodings by trial and error** across your codebase; decide on UTF-8 at every boundary (files, DB, HTTP).
- **`errors="ignore"` silently loses data.** Prefer `"replace"` or `"backslashreplace"` so problems stay visible.

---

## See also

- [String basics: indexing and slicing](./01-string-basics-indexing-and-slicing)
- [String methods cookbook](./02-string-methods-cookbook) — `casefold()` for comparisons
- [Input, argparse & environment](../program-structure/04-input-argparse-and-environment) — reading stdin

## Official reference

- [Unicode HOWTO](https://docs.python.org/3/howto/unicode.html)
- [Binary sequence types — `bytes`, `bytearray`](https://docs.python.org/3/library/stdtypes.html#binary-sequence-types-bytes-bytearray-memoryview)
- [Codec error handlers](https://docs.python.org/3/library/codecs.html#error-handlers) · [`unicodedata`](https://docs.python.org/3/library/unicodedata.html)

Next: [`for` and `range`](../loops/01-for-and-range)
