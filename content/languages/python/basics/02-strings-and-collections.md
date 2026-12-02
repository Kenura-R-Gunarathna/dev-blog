---
title: "Strings, Lists, Dicts & Comprehensions"
date: 2026-12-02
description: "Slicing, string manipulation, list, tuple, dict, set operations, and list/dict comprehensions in Python."
tags: [python, basics, strings, collections]
lang: python
topic: basics
---

# Strings, Lists, Dicts & Comprehensions

## 1. Strings & Slicing

Strings are immutable Unicode sequences. Slicing `s[start:stop:step]` works identically on `str`, `list`, and `tuple`:

```python
s = "  esp32-s3,nrf52840  "
clean = s.strip()                  # "esp32-s3,nrf52840"
parts = clean.split(",")           # ["esp32-s3", "nrf52840"]
joined = " | ".join(parts)         # "esp32-s3 | nrf52840"

word = "build123d"
word[:5]                           # "build"
word[-4:]                          # "123d"
word[::-1]                         # "d321dliub" (reversed)
word.startswith("build")           # True
word.replace("123d", "CAD")        # "buildCAD"
```

---

## 2. Core Collections

| Type | Syntax | Mutable? | Ordered? | Use When |
|---|---|---|---|---|
| `list` | `[1, 2, 3]` | Yes | Yes | Ordered sequence you append/mutate |
| `tuple` | `(10, 20)` | No | Yes | Fixed records, coordinates, dict keys |
| `dict` | `{"a": 1}` | Yes | Yes (insertion) | Key → value lookup |
| `set` | `{1, 2, 3}` | Yes | No | Fast membership (`x in s`) & deduplication |

```python
# Dict safe lookup & merging (Python 3.9+)
cfg = {"host": "localhost", "port": 8080}
timeout = cfg.get("timeout", 30)          # 30 (no KeyError)
merged = cfg | {"port": 9000, "tls": True} # new merged dict

# Unpacking
x, y, *rest = [1, 2, 3, 4, 5]             # x=1, y=2, rest=[3, 4, 5]
```

---

## 3. Comprehensions

Comprehensions replace verbose `for` + `.append()` loops cleanly:

```python
nums = [1, 2, 3, 4, 5, 6]

evens_sq = [n * n for n in nums if n % 2 == 0]        # [4, 16, 36]
index_map = {n: n * n for n in nums}                  # {1: 1, 2: 4, ...}
unique_len = {len(w) for w in ["go", "cpp", "rust"]}  # {2, 3, 4}
```
