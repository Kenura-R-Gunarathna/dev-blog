---
title: "Functions, Dataclasses & Context Managers"
date: 2026-12-02
description: "Type-annotated functions, keyword-only arguments, *args/**kwargs, @dataclass, and resource cleanup with context managers."
tags: [python, basics, functions, dataclasses]
lang: python
topic: basics
---

# Functions, Dataclasses & Context Managers

## 1. Functions, Keyword-Only Args & `*args / **kwargs`

```python
def connect(host: str, port: int = 5432, *, tls: bool = True) -> str:
    """Everything after `*` must be passed by keyword."""
    scheme = "https" if tls else "http"
    return f"{scheme}://{host}:{port}"

connect("db.internal", tls=False)

# Variadic forwarding
def log_call(fn, *args, **kwargs):
    print("calling", fn.__name__, args, kwargs)
    return fn(*args, **kwargs)
```

---

## 2. `@dataclass` (Zero-Boilerplate Structs)

Use `@dataclass(slots=True)` (or `frozen=True` for immutable value objects) instead of writing manual `__init__`, `__repr__`, and `__eq__`:

```python
from dataclasses import dataclass, field

@dataclass(slots=True)
class PartSpec:
    name: str
    od_mm: float
    id_mm: float = 0.0
    tags: list[str] = field(default_factory=list) # safe per-instance default!

spacer = PartSpec("M03", od_mm=12.0, id_mm=8.2)
print(spacer) # PartSpec(name='M03', od_mm=12.0, id_mm=8.2, tags=[])
```

---

## 3. Context Managers (`with`)

`with` guarantees deterministic cleanup (closing files, sockets, locks, temp dirs) even if an exception is raised:

```python
from pathlib import Path

with Path("report.csv").open("w", encoding="utf-8") as f:
    f.write("part,mass_g\n")
```
