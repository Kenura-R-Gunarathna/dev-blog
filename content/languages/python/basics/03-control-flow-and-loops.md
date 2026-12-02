---
title: "Control Flow, Loops & match"
date: 2026-12-02
description: "Python if/elif, structural pattern matching (match/case), for loops with enumerate and zip, while, and lazy generators."
tags: [python, basics, loops]
lang: python
topic: basics
---

# Control Flow, Loops & `match`

## 1. `if / elif / else` & Ternary Expressions

```python
if temp > 85:
    status = "critical"
elif temp > 65:
    status = "warm"
else:
    status = "ok"

# Inline conditional expression
label = "pass" if score >= 90 else "retry"
```

---

## 2. Structural Pattern Matching (`match / case`, Python 3.10+)

```python
def handle(cmd: list[str]) -> str:
    match cmd:
        case ["led", color, ("on" | "off") as action]:
            return f"Set {color} LED -> {action}"
        case ["quit" | "exit"]:
            return "bye"
        case _:
            return "unknown command"
```

---

## 3. Idiomatic Loops (`enumerate`, `zip`, `items`)

Avoid manual `for i in range(len(items)):` — use Python's built-in iterators instead:

```python
# Index + value
for i, name in enumerate(["blue", "green", "off"], start=1):
    print(i, name)

# Iterate two sequences in lockstep (strict=True catches length mismatch!)
for name, pin in zip(["bclk", "lrc", "dout"], [5, 6, 7], strict=True):
    print(f"{name} -> GPIO {pin}")

# Iterate dict keys & values
for key, val in cfg.items():
    print(key, val)

# Lazy generator expression (O(1) memory)
total = sum(x * x for x in range(1_000_000))
```
