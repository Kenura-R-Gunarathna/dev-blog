---
title: "Descriptors & Properties"
date: 2026-12-02
description: "The descriptor protocol behind property, methods, staticmethod and classmethod, plus __set_name__ and a reusable validated-field descriptor."
tags: [python, advanced, descriptors]
lang: python
topic: advanced
---

# Descriptors & Properties

A **descriptor** is any object that defines `__get__`, `__set__`, or `__delete__` and is stored as a **class attribute**. When you access that attribute through an instance, Python calls the descriptor's method instead of returning the object itself. `property`, bound methods, `staticmethod`, `classmethod`, `__slots__` members, and `functools.cached_property` are all descriptors — once you understand the protocol, they stop being magic.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>def __get__(self, instance, owner=None): ...</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>def __set__(self, instance, value): ...</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>def __delete__(self, instance): ...</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>def __set_name__(self, owner, name): ...</code><span class="syntax-num">(4)</span></div>
</div>

1. Called on read. `instance` is `None` when accessed on the class (`Owner.attr`); `owner` is the class.
2. Called on assignment `instance.attr = value`.
3. Called on `del instance.attr`.
4. Called once, at class creation, telling the descriptor which class and attribute name it was assigned to.

---

## Explanation

- A **data descriptor** defines `__set__` or `__delete__`. It **takes priority over** the instance `__dict__`.
- A **non-data descriptor** defines only `__get__`. The instance `__dict__` **wins** over it — which is why you can shadow a method by assigning to `obj.method`, and why `cached_property` can store its result in the instance dict and never be called again.

This precedence is the attribute lookup order from the [data model deep dive](./01-data-model-deep-dive#explanation).

| Built-in | Kind | What `__get__` returns |
| --- | --- | --- |
| function | non-data | a bound method (`types.MethodType(func, instance)`) |
| `staticmethod` | non-data | the underlying function unchanged |
| `classmethod` | non-data | a method bound to `owner` |
| `property` | data | `fget(instance)`; `__set__` calls `fset` or raises |
| `functools.cached_property` | non-data | computes once, stores in `instance.__dict__` |

---

## Examples

### 1. Watching the protocol fire

```python
class Loud:
    def __set_name__(self, owner, name):
        print(f"__set_name__: {owner.__name__}.{name}")
        self.name = name

    def __get__(self, instance, owner=None):
        print(f"__get__ instance={instance!r} owner={owner.__name__}")
        return 42 if instance is not None else self

    def __set__(self, instance, value):
        print(f"__set__ {self.name} = {value}")

class Thing:
    attr = Loud()
    def __repr__(self): return "<Thing>"

t = Thing()
print(t.attr)
t.attr = 7
print(Thing.attr.name)
```

Output:

```text
__set_name__: Thing.attr
__get__ instance=<Thing> owner=Thing
42
__set__ attr = 7
__get__ instance=None owner=Thing
attr
```

### 2. How functions become methods

Functions are non-data descriptors. Calling `__get__` by hand shows exactly what `obj.method` does:

```python
class Greeter:
    def __init__(self, name): self.name = name
    def hello(self): return f"hi from {self.name}"
    @staticmethod
    def util(): return "static"
    @classmethod
    def make(cls): return cls("factory")

g = Greeter("ada")
func = Greeter.__dict__["hello"]
bound = func.__get__(g, Greeter)
print(type(func).__name__, "->", type(bound).__name__, bound.__self__ is g)
print(bound())

print(Greeter.__dict__["util"].__get__(g, Greeter)())
print(Greeter.__dict__["make"].__get__(None, Greeter)().name)

g.hello = lambda: "shadowed"   # instance dict beats a non-data descriptor
print(g.hello())
```

Output:

```text
function -> method True
hi from ada
static
factory
shadowed
```

### 3. A minimal `property` in pure Python

`property` is just a data descriptor that stores getter/setter functions:

```python
class MyProperty:
    def __init__(self, fget, fset=None):
        self.fget, self.fset = fget, fset

    def __get__(self, instance, owner=None):
        return self if instance is None else self.fget(instance)

    def __set__(self, instance, value):
        if self.fset is None:
            raise AttributeError("read-only")
        self.fset(instance, value)

    def setter(self, fset):
        return type(self)(self.fget, fset)

class Temp:
    def __init__(self): self._c = 0.0

    @MyProperty
    def fahrenheit(self): return self._c * 9 / 5 + 32

    @fahrenheit.setter
    def fahrenheit(self, f): self._c = (f - 32) * 5 / 9

t = Temp()
t.fahrenheit = 212
print(t._c, t.fahrenheit)
t.__dict__["fahrenheit"] = "ignored"   # data descriptor still wins
print(t.fahrenheit)
```

Output:

```text
100.0 212.0
212.0
```

### 4. A reusable validated field

Writing the same `@property` boilerplate for every attribute gets old. A descriptor with `__set_name__` captures the attribute name and stores values in the instance dict under it — it can do so because, as a data descriptor, it still intercepts every read and write.

```python
from typing import Any, Callable

class Field:
    def __init__(self, *validators: Callable[[Any], None]):
        self.validators = validators

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner=None):
        if instance is None:
            return self
        try:
            return instance.__dict__[self.name]
        except KeyError:
            raise AttributeError(self.name) from None

    def __set__(self, instance, value):
        for check in self.validators:
            check(value)
        instance.__dict__[self.name] = value

def positive(v):
    if v <= 0: raise ValueError(f"must be > 0, got {v}")

def non_empty(v):
    if not v.strip(): raise ValueError("must not be empty")

class Product:
    name = Field(non_empty)
    price = Field(positive)

    def __init__(self, name: str, price: float):
        self.name, self.price = name, price

p = Product("Widget", 9.99)
print(p.name, p.price, vars(p))
for bad in [("", 1), ("Gadget", -5)]:
    try:
        Product(*bad)
    except ValueError as e:
        print("rejected:", e)
```

Output:

```text
Widget 9.99 {'name': 'Widget', 'price': 9.99}
rejected: must not be empty
rejected: must be > 0, got -5
```

### 5. `cached_property` — a non-data descriptor trick

```python
from functools import cached_property

class Report:
    def __init__(self, rows): self.rows = rows

    @cached_property
    def total(self):
        print("computing…")
        return sum(self.rows)

r = Report([1, 2, 3])
print(r.total, r.total, "total" in vars(r))
del r.total          # invalidate the cache
print(r.total)
```

Output:

```text
computing…
6 6 True
computing…
6
```

---

## Pitfalls

- **Descriptors only work as class attributes.** Putting `Field()` in `self.x = Field()` inside `__init__` just stores an object; the protocol is never triggered.
- **Don't store per-instance state on the descriptor.** `self.value = value` inside `__set__` is shared by *every* instance. Store in `instance.__dict__` (or a `WeakKeyDictionary` for slotted classes).
- **`cached_property` needs a `__dict__`.** It fails on `__slots__` classes, and since 3.12 it no longer holds a lock — concurrent first access from threads may compute twice.
- **Return `self` when `instance is None`.** Otherwise `Owner.attr` triggers your getter with no instance and confuses tools like `help()` and dataclasses.

---

## See also

- [Data model deep dive](./01-data-model-deep-dive) — the full attribute lookup order
- [Functions & dataclasses (basics)](../basics/04-functions-and-dataclasses) — `@property` and `@dataclass` usage
- [Python docs: Descriptor HowTo Guide](https://docs.python.org/3/howto/descriptor.html)

---

Next: [Metaclasses & class creation →](./03-metaclasses-and-class-creation)
