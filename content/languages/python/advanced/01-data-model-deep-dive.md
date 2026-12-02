---
title: "Data Model Deep Dive"
date: 2026-12-02
description: "How Python resolves attributes, when __getattr__ and __getattribute__ fire, and how __slots__, __class_getitem__ and __init_subclass__ hook into the object model."
tags: [python, advanced, data-model]
lang: python
topic: advanced
---

# Data Model Deep Dive

Every value in Python — ints, functions, classes, modules — is an **object** with an identity (`id()`), a type (`type()`), and a value. The *data model* is the set of dunder methods the interpreter calls to make objects behave like numbers, containers, callables, or attribute bags. This page covers the hooks that control **attribute access** and **class customisation**; for operator dunders like `__add__` and `__eq__`, see [Functions & dataclasses](../basics/04-functions-and-dataclasses).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>def __getattribute__(self, name): ...</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>def __getattr__(self, name): ...</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>__slots__ = ("x", "y")</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>def __class_getitem__(cls, item): ...</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>def __init_subclass__(cls, /, **kwargs): ...</code><span class="syntax-num">(5)</span></div>
</div>

1. Called for **every** attribute read (`obj.x`). The default is `object.__getattribute__`.
2. Called **only** when normal lookup raised `AttributeError` — a fallback.
3. Declares a fixed set of instance attributes, replacing the per-instance `__dict__`.
4. Implicit classmethod that makes `MyClass[int]` work (used by generics).
5. Implicit classmethod called on the **parent** whenever a subclass is created.

---

## Explanation

`object.__getattribute__(obj, name)` follows a fixed order:

1. Look up `name` on `type(obj).__mro__`. If found and it is a **data descriptor** (defines `__set__` or `__delete__`, e.g. `property`), call its `__get__` — it wins.
2. Otherwise look in the instance `obj.__dict__` (if it has one). If found, return it.
3. Otherwise, if step 1 found a **non-data descriptor** (e.g. a plain function), call its `__get__` — this is how methods become bound.
4. Otherwise, if step 1 found a plain class attribute, return it.
5. Otherwise raise `AttributeError` — at which point Python calls `__getattr__` if defined.

```mermaid
flowchart TD
    A["obj.name"] --> B{"data descriptor on type?"}
    B -- yes --> C["descriptor.__get__"]
    B -- no --> D{"in obj.__dict__?"}
    D -- yes --> E["return instance value"]
    D -- no --> F{"found on type?"}
    F -- "non-data descriptor" --> G["descriptor.__get__"]
    F -- "plain value" --> H["return class value"]
    F -- no --> I["AttributeError then __getattr__"]
```

Descriptors are covered in detail in [Descriptors & properties](./02-descriptors-and-properties). Note that **special method lookup** (`len(x)`, `x + y`) bypasses all of this: the interpreter looks dunders up on the *type* directly, so setting `obj.__len__ = ...` on an instance has no effect.

---

## Examples

### 1. Everything is an object

```python
def greet(): ...

for value in (42, "hi", greet, int, type):
    label = getattr(value, "__name__", repr(value))
    print(f"{label:<6} type={type(value).__name__:<9} is object: {isinstance(value, object)}")

greet.calls = 0          # functions have a __dict__ too
print(greet.__dict__)
print(type(type) is type, type(object) is type, object.__bases__)
```

Output:

```text
42     type=int       is object: True
'hi'   type=str       is object: True
greet  type=function  is object: True
int    type=type      is object: True
type   type=type      is object: True
{'calls': 0}
True True ()
```

`type` is its own type, and `object` is the root of every class hierarchy.

### 2. `__getattr__` vs `__getattribute__`

`__getattr__` is the safe, common choice — a fallback for missing names. `__getattribute__` intercepts *everything*, including `self.__dict__`, so it must delegate to `super()` to avoid infinite recursion.

```python
class Lazy:
    def __init__(self):
        self.real = "present"

    def __getattr__(self, name):          # only for missing attributes
        value = f"computed<{name}>"
        setattr(self, name, value)        # cache: next access skips __getattr__
        return value


class Traced:
    def __init__(self):
        self.x = 1

    def __getattribute__(self, name):     # every access
        print(f"  get {name!r}")
        return super().__getattribute__(name)


lazy = Lazy()
print(lazy.real, lazy.missing, "missing" in vars(lazy))

t = Traced()
print(t.x + 1)
```

Output:

```text
present computed<missing> True
  get 'x'
2
```

### 3. `__slots__` removes the instance `__dict__`

```python
import sys

class Plain:
    def __init__(self, x, y):
        self.x, self.y = x, y

class Slotted:
    __slots__ = ("x", "y")
    def __init__(self, x, y):
        self.x, self.y = x, y

p, s = Plain(1, 2), Slotted(1, 2)
print(hasattr(p, "__dict__"), hasattr(s, "__dict__"))
print(type(Slotted.__dict__["x"]).__name__)   # each slot is a descriptor

try:
    s.z = 3
except AttributeError as e:
    print("AttributeError:", e)
```

Output:

```text
True False
member_descriptor
AttributeError: 'Slotted' object has no attribute 'z' and no __dict__ for setting new attributes
```

On 3.12 the message is the shorter `'Slotted' object has no attribute 'z'` — 3.13 added the `__dict__` hint. Slots save memory (measured in [Memory management](./07-memory-management-and-gc)) and make attribute access slightly faster. `@dataclass(slots=True)` <span class="std-badge">since 3.10</span> generates them for you.

### 4. `__class_getitem__` — subscriptable classes

This is what lets `list[int]` work. Return a `types.GenericAlias` to behave like built-in generics:

```python
from types import GenericAlias

class Box:
    def __class_getitem__(cls, item):
        return GenericAlias(cls, item)

alias = Box[int]
print(alias, alias.__origin__, alias.__args__)
print(isinstance(alias(), Box))
```

Output:

```text
__main__.Box[int] <class '__main__.Box'> (<class 'int'>,)
True
```

In real code, inherit from `typing.Generic` or use PEP 695 syntax (`class Box[T]:`) — see [Advanced typing](./04-advanced-typing).

### 5. `__init_subclass__` — hooks without a metaclass

The parent gets a callback each time it's subclassed, and can receive keyword arguments from the class statement.

```python
class Plugin:
    registry: dict[str, type] = {}

    def __init_subclass__(cls, /, name: str, **kwargs):
        super().__init_subclass__(**kwargs)
        if not hasattr(cls, "run"):
            raise TypeError(f"{cls.__name__} must define run()")
        Plugin.registry[name] = cls

class Csv(Plugin, name="csv"):
    def run(self): return "parsing csv"

class Json(Plugin, name="json"):
    def run(self): return "parsing json"

print(Plugin.registry)
print(Plugin.registry["json"]().run())

try:
    class Broken(Plugin, name="broken"): pass
except TypeError as e:
    print("TypeError:", e)
```

Output:

```text
{'csv': <class '__main__.Csv'>, 'json': <class '__main__.Json'>}
parsing json
TypeError: Broken must define run()
```

---

## Pitfalls

- **Recursion in `__getattribute__`/`__setattr__`.** Writing `self.x` inside them calls them again. Always use `super().__getattribute__(name)` / `object.__setattr__(self, name, value)`.
- **`__getattr__` hides typos.** A catch-all `__getattr__` turns `obj.nmae` into a silent success. Raise `AttributeError` for names you don't handle, so `hasattr()` and `getattr(obj, n, default)` keep working.
- **Dunders on instances are ignored.** `obj.__len__ = lambda: 3` does not make `len(obj)` work — implicit special-method lookup goes through the type.
- **`__slots__` and inheritance.** A subclass without its own `__slots__` gets a `__dict__` back. Multiple inheritance from two classes with non-empty slots raises `TypeError` (layout conflict). Add `"__weakref__"` to slots if you need weak references.
- **Forgetting `super().__init_subclass__(**kwargs)`** breaks cooperative multiple inheritance.

---

## See also

- [Variables & types (basics)](../basics/01-variables-and-types) — names, objects, `is` vs `==`
- [Descriptors & properties](./02-descriptors-and-properties) — the mechanism behind step 1 and 3 of lookup
- [Metaclasses & class creation](./03-metaclasses-and-class-creation) — when `__init_subclass__` isn't enough
- [Python docs: Data model](https://docs.python.org/3/reference/datamodel.html)

---

Next: [Descriptors & properties →](./02-descriptors-and-properties)
