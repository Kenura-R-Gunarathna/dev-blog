---
title: "Dataclasses"
date: 2026-12-02
description: "Using @dataclass with field(), default_factory, frozen, order, slots, kw_only and __post_init__ to write data-holding classes without boilerplate."
tags: [python, basics, classes]
lang: python
topic: fundamentals
---

# Dataclasses

`@dataclass` reads the type-annotated fields in a class body and generates `__init__`, `__repr__`, and `__eq__` for you. It is the default choice for classes that mainly hold data: configs, records, messages, and value objects.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>@dataclass<br>class <i>Name</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>field</i>: <i>type</i><br>&nbsp;&nbsp;&nbsp;&nbsp;<i>field</i>: <i>type</i> = <i>default</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>field</i>: <i>type</i> = field(default_factory=<i>callable</i>, repr=True, compare=True)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@dataclass(frozen=True, order=True)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>@dataclass(slots=True, kw_only=True)</code>
    <span class="syntax-num">(4) <span class="std-badge">since 3.10</span></span>
  </div>
  <div class="syntax-row">
    <code>def __post_init__(self) -&gt; None: ...</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — every annotated class attribute becomes a field, in order. Fields with defaults must come after fields without (unless `kw_only`).
- **(2)** — `dataclasses.field()` customizes one field: `default_factory` builds a fresh default per instance, `repr=False` hides it from `__repr__`, `compare=False` excludes it from `==` and ordering, `init=False` drops it from `__init__`.
- **(3)** — `frozen=True` makes instances immutable (and hashable); `order=True` generates `<`, `<=`, `>`, `>=` comparing fields as a tuple.
- **(4)** — `slots=True` generates `__slots__` (less memory, no stray attributes); `kw_only=True` makes every field keyword-only.
- **(5)** — `__post_init__` runs at the end of the generated `__init__`, for validation or derived fields.

---

## Explanation

The decorator inspects `__annotations__` at class-creation time and writes the methods as if you had typed them by hand. Nothing happens at runtime that a normal class could not do; you just skip the boilerplate.

Type hints are **not enforced**. `Point(x="oops")` runs fine; a type checker such as `pyright` or `mypy` catches it.

---

## Examples

### 1. Generated `__init__`, `__repr__`, `__eq__`

```python
from dataclasses import dataclass


@dataclass
class Point:
    x: float
    y: float = 0.0


p = Point(1.5)
print(p)
print(p == Point(1.5, 0.0))
print(Point(y=2, x=1))
```

Output:

```text
Point(x=1.5, y=0.0)
True
Point(x=1, y=2)
```

### 2. Mutable defaults need `default_factory`

A plain `list` default is rejected because it would be shared by every instance. `field(default_factory=list)` calls `list()` once per object.

```python
from dataclasses import dataclass, field


@dataclass
class Order:
    id: int
    items: list[str] = field(default_factory=list)
    secret: str = field(default="", repr=False)


a, b = Order(1, secret="x"), Order(2)
a.items.append("bolt")
print(a, b)

try:
    @dataclass
    class Broken:
        items: list[str] = []
except ValueError as e:
    print("ValueError:", e)
```

Output:

```text
Order(id=1, items=['bolt']) Order(id=2, items=[])
ValueError: mutable default <class 'list'> for field items is not allowed: use default_factory
```

### 3. `frozen` and `order`

Frozen instances raise on assignment and become hashable, so they work as `dict` keys and in sets. `order=True` compares fields left to right, like tuples.

```python
from dataclasses import dataclass, replace


@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int
    patch: int = 0


versions = [Version(1, 10), Version(1, 2, 5), Version(0, 9)]
print(sorted(versions))
print(max(versions))
print({Version(1, 0): "stable"})

v = Version(1, 2)
print(replace(v, patch=1))   # copy with changes
v.major = 2
```

Output:

```text
[Version(major=0, minor=9, patch=0), Version(major=1, minor=2, patch=5), Version(major=1, minor=10, patch=0)]
Version(major=1, minor=10, patch=0)
{Version(major=1, minor=0, patch=0): 'stable'}
Version(major=1, minor=2, patch=1)
Traceback (most recent call last):
  File "example.py", line 18, in <module>
    v.major = 2
    ^^^^^^^
  File "<string>", line 4, in __setattr__
dataclasses.FrozenInstanceError: cannot assign to field 'major'
```

### 4. `slots` and `kw_only` <span class="std-badge">since 3.10</span>

`kw_only=True` forces callers to name every argument, which keeps long constructors readable and lets defaulted fields appear in any order. `slots=True` blocks typos that would otherwise silently create new attributes.

```python
from dataclasses import dataclass


@dataclass(slots=True, kw_only=True)
class Config:
    host: str = "localhost"
    port: int
    debug: bool = False


cfg = Config(port=8080)
print(cfg)

try:
    Config("example.com", 80)
except TypeError as e:
    print("TypeError:", e)

try:
    cfg.prot = 9090          # typo
except AttributeError as e:
    print("AttributeError:", e)
```

Output:

```text
Config(host='localhost', port=8080, debug=False)
TypeError: Config.__init__() takes 1 positional argument but 3 were given
AttributeError: 'Config' object has no attribute 'prot'
```

### 5. Validation and derived fields with `__post_init__`

Use `field(init=False)` for values computed from other fields, and raise in `__post_init__` to reject bad input.

```python
from dataclasses import dataclass, field, asdict


@dataclass
class Rect:
    width: float
    height: float
    area: float = field(init=False)

    def __post_init__(self) -> None:
        if self.width <= 0 or self.height <= 0:
            raise ValueError(f"sides must be positive, got {self.width}x{self.height}")
        self.area = self.width * self.height


r = Rect(3, 4)
print(r)
print(asdict(r))
Rect(-1, 2)
```

Output:

```text
Rect(width=3, height=4, area=12)
{'width': 3, 'height': 4, 'area': 12}
Traceback (most recent call last):
  File "example.py", line 19, in <module>
    Rect(-1, 2)
  File "<string>", line 5, in __init__
  File "example.py", line 12, in __post_init__
    raise ValueError(f"sides must be positive, got {self.width}x{self.height}")
ValueError: sides must be positive, got -1x2
```

---

## Notes / Pitfalls

- **Field order matters.** Without `kw_only`, a field without a default after one with a default raises `TypeError: non-default argument 'b' follows default argument` at class creation.
- **`eq=True` (default) sets `__hash__` to `None`** for mutable dataclasses, so they cannot go in sets. Use `frozen=True` if you need hashing.
- **`frozen` is shallow.** A frozen dataclass holding a `list` can still have that list mutated.
- **`__post_init__` with `frozen=True`** cannot assign `self.x = ...`; use `object.__setattr__(self, "x", value)` there.
- **`kw_only` per field:** put `_: KW_ONLY` (from `dataclasses`) in the body and every field after it becomes keyword-only.
- **No runtime type checking.** For validating untrusted input (JSON, env vars) use a library like `pydantic` or check in `__post_init__`.

---

## See also

- [Classes and objects](./01-classes-and-objects) — what the decorator writes for you
- [Dunder methods & properties](./04-dunder-methods-and-properties) — `__eq__`, `__hash__`, and ordering by hand
- [Tuples and unpacking](../collections/02-tuples-and-unpacking) — `namedtuple`, the lighter immutable alternative
- [Scope, defaults & the mutable default trap](../functions/02-scope-defaults-and-mutable-default-trap) — why `default_factory` exists

Next: [Inheritance, ABCs & Protocols](./03-inheritance-abcs-and-protocols)
