---
title: "Classes and objects"
date: 2026-12-02
description: "Defining classes with __init__ and self, instance vs class attributes, methods, and readable __repr__/__str__ output."
tags: [python, basics, classes]
lang: python
topic: fundamentals
---

# Classes and objects

A **class** bundles data (attributes) and behaviour (methods) into a new type. Calling the class creates an **instance**, and `__init__` fills it with per-object state. Reach for a class when several functions keep passing the same group of values around.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>class <i>Name</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>class_attr</i> = <i>value</i><br>&nbsp;&nbsp;&nbsp;&nbsp;def __init__(self, <i>params</i>) -&gt; None:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;self.<i>attr</i> = <i>value</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>obj</i> = <i>Name</i>(<i>args</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>obj</i>.<i>method</i>(<i>args</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** — the class body. Names assigned directly in the body (`class_attr`) are **class attributes**, shared by every instance. `__init__` is the initializer; `self` is the new instance.
- **(2)** — calling the class creates an object, then runs `__init__(obj, args)` on it.
- **(3)** — calling a method. Python passes `obj` as `self` automatically, so `obj.method(x)` is `Name.method(obj, x)`.

---

## Explanation

1. `Name(args)` first calls `__new__` to allocate an empty object (you rarely touch this).
2. Python then calls `__init__(self, args)`, which sets instance attributes on `self`.
3. Attribute lookup `obj.x` checks the **instance** first, then the **class**, then base classes.
4. Assigning `obj.x = ...` always writes to the **instance**, shadowing a class attribute of the same name.

`self` is not a keyword, just a strong convention for the first parameter of instance methods.

---

## Examples

### 1. A basic class with methods

```python
class Account:
    def __init__(self, owner: str, balance: float = 0.0) -> None:
        self.owner = owner
        self.balance = balance

    def deposit(self, amount: float) -> None:
        self.balance += amount

    def withdraw(self, amount: float) -> bool:
        if amount > self.balance:
            return False
        self.balance -= amount
        return True


acc = Account("ada", 100)
acc.deposit(50)
print(acc.withdraw(500))
print(acc.owner, acc.balance)
print(Account.deposit(acc, 1), acc.balance)  # what acc.deposit(1) really does
```

Output:

```text
False
ada 150
None 151
```

### 2. Instance vs class attributes

Class attributes live once on the class. Instances see them until they assign their own value with the same name.

```python
class Sensor:
    unit = "C"          # class attribute, shared
    count = 0

    def __init__(self, name: str) -> None:
        self.name = name  # instance attribute
        Sensor.count += 1


a = Sensor("inlet")
b = Sensor("outlet")
b.unit = "F"            # creates an instance attribute on b only

print(a.unit, b.unit, Sensor.unit)
print(Sensor.count)
print(vars(a), vars(b))
```

Output:

```text
C F C
2
{'name': 'inlet'} {'name': 'outlet', 'unit': 'F'}
```

### 3. `__repr__` and `__str__`

`__repr__` is the unambiguous developer view (used by the REPL, containers, and `{x!r}`). `__str__` is the friendly view used by `print()` and `str()`. If only `__repr__` is defined, `str()` falls back to it.

```python
class Point:
    def __init__(self, x: float, y: float) -> None:
        self.x, self.y = x, y

    def __repr__(self) -> str:
        return f"Point(x={self.x!r}, y={self.y!r})"

    def __str__(self) -> str:
        return f"({self.x}, {self.y})"


p = Point(1, 2.5)
print(p)
print(repr(p))
print([p, Point(0, 0)])
print(f"{p} vs {p!r}")
```

Output:

```text
(1, 2.5)
Point(x=1, y=2.5)
[Point(x=1, y=2.5), Point(x=0, y=0)]
(1, 2.5) vs Point(x=1, y=2.5)
```

### 4. Forgetting `self`

Every instance method receives the instance as its first argument. Leaving the parameter out gives a confusing argument-count error.

```python
class Greeter:
    def hello():
        return "hi"


Greeter().hello()
```

Output:

```text
Traceback (most recent call last):
  File "example.py", line 6, in <module>
    Greeter().hello()
TypeError: Greeter.hello() takes 0 positional arguments but 1 was given
```

---

## Notes / Pitfalls

- **Mutable class attributes are shared.** `tags = []` in the class body is one list for all instances; `self.tags.append(...)` mutates it for everyone. Create mutable state in `__init__` instead.
- **Default `__repr__` is unhelpful** (`<__main__.Point object at 0x...>`). Always add one, or use a [dataclass](./02-dataclasses) which generates it.
- **No real privacy.** A leading underscore (`_cache`) means "internal by convention". Double underscore (`__secret`) triggers name mangling to `_Name__secret`, which avoids subclass clashes but is not access control.
- **Prefer plain functions** when there is no state to hold. A class with only `__init__` and one method is often just a function.

---

## See also

- [Dataclasses](./02-dataclasses) — generate `__init__`, `__repr__`, and `__eq__` for you
- [Inheritance, ABCs & Protocols](./03-inheritance-abcs-and-protocols) — sharing behaviour between classes
- [Dunder methods & properties](./04-dunder-methods-and-properties) — make objects work with `len`, `==`, `for`, and `with`
- [The `collections` module](../collections/05-collections-module) — ready-made container types

Next: [Dataclasses](./02-dataclasses)
