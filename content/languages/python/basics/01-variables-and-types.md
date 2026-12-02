---
title: "Variables, Types & Type Hints"
date: 2026-12-02
description: "Python variables, modern 3.10+ type annotations (int | None), f-string formatting, truthiness, and is vs ==."
tags: [python, basics]
lang: python
topic: basics
---

# Variables, Types & Type Hints

Python variables are dynamically bound names pointing to objects, and modern Python (3.10+) supports clean built-in type hints (`list[str]`, `int | None`) checked by `pyright` or `mypy`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>port: int = 8080</code>
    <span class="syntax-num">(1) Typed variable</span>
  </div>
  <div class="syntax-row">
    <code>token: str | None = None</code>
    <span class="syntax-num">(2) Optional union (3.10+)</span>
  </div>
  <div class="syntax-row">
    <code>f"rate={rate:.2f} Hz ({n=})"</code>
    <span class="syntax-num">(3) f-string with formatting &amp; debug =</span>
  </div>
</div>

---

## Core Types & Formatting

```python
count: int = 42               # arbitrary-precision integers (never overflows)
ratio: float = 3.14159        # IEEE-754 64-bit float
active: bool = True
label: str = "esp32-s3"
raw: bytes = b"\x4d\x50\x33\x53"
nothing: None = None

# Useful f-string specifiers
print(f"{ratio:.2f}")         # 3.14
print(f"{count:04d}")         # 0042
print(f"{255:#x}")            # 0xff
print(f"{count=}")            # count=42 (quick debugging!)
```

---

## Truthiness & `is` vs `==`

Falsy values in Python: `False`, `None`, `0`, `0.0`, `""`, `[]`, `{}`, `set()`, `()`. Everything else is truthy.

```python
# Always compare to None with `is` / `is not`, NEVER `==`
if token is None:
    print("missing")

# `==` checks value equality; `is` checks object identity
a = [1, 2]
b = [1, 2]
print(a == b)  # True
print(a is b)  # False
```

> [!WARNING]
> **Mutable default argument trap:** Never write `def add(item, items=[]):` — the default list is shared across every call! Use `items: list[int] | None = None` and initialize `if items is None: items = []`.
