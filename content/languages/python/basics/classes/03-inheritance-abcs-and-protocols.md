---
title: "Inheritance, ABCs & Protocols"
date: 2026-12-02
description: "Subclassing with super(), enforcing interfaces with abc.ABC and @abstractmethod, and structural typing with typing.Protocol."
tags: [python, basics, classes]
lang: python
topic: fundamentals
---

# Inheritance, ABCs & Protocols

Python gives you three ways to say "these classes share an interface": **inheritance** (reuse a parent's code), **abstract base classes** (a parent that forces subclasses to implement certain methods), and **protocols** (any class with the right methods qualifies, no inheritance needed). Pick the lightest one that does the job.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>class <i>Child</i>(<i>Base</i>):<br>&nbsp;&nbsp;&nbsp;&nbsp;def __init__(self, ...) -&gt; None:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;super().__init__(...)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>class <i>Shape</i>(ABC):<br>&nbsp;&nbsp;&nbsp;&nbsp;@abstractmethod<br>&nbsp;&nbsp;&nbsp;&nbsp;def area(self) -&gt; float: ...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>class <i>SupportsClose</i>(Protocol):<br>&nbsp;&nbsp;&nbsp;&nbsp;def close(self) -&gt; None: ...</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>from typing import override<br>@override</code>
    <span class="syntax-num">(4) <span class="std-badge">since 3.12</span></span>
  </div>
</div>

- **(1)** — `Child` inherits every attribute and method of `Base` and may override them. `super()` returns a proxy for the next class in the method resolution order (MRO), usually the parent.
- **(2)** — a class deriving from `abc.ABC` with at least one `@abstractmethod` cannot be instantiated. Subclasses become instantiable only once they implement every abstract method.
- **(3)** — a `typing.Protocol` describes required methods. Any class with matching methods satisfies it for the type checker, without inheriting from it ("duck typing, checked").
- **(4)** — `@override` marks a method as overriding a parent method; type checkers flag it if the parent has no such method (typo protection).

---

## Explanation

- **Lookup** walks the MRO: `Child.__mro__` lists the classes searched for an attribute, in order. With single inheritance it is just child → parent → `object`.
- **`super()`** follows the MRO, not just "the parent", which is what makes cooperative multiple inheritance work.
- **ABCs** check at **instantiation time** (runtime) that abstract methods were overridden.
- **Protocols** are checked by **static type checkers** (`pyright`, `mypy`). At runtime nothing happens unless you add `@runtime_checkable` and call `isinstance`.

---

## Examples

### 1. Overriding and `super()`

```python
class Animal:
    def __init__(self, name: str) -> None:
        self.name = name

    def speak(self) -> str:
        return "..."

    def describe(self) -> str:
        return f"{self.name} says {self.speak()}"


class Dog(Animal):
    def __init__(self, name: str, breed: str) -> None:
        super().__init__(name)      # let the parent set self.name
        self.breed = breed

    def speak(self) -> str:
        return "Woof"


d = Dog("Rex", "collie")
print(d.describe())
print(isinstance(d, Animal), issubclass(Dog, Animal))
print([c.__name__ for c in Dog.__mro__])
```

Output:

```text
Rex says Woof
True True
['Dog', 'Animal', 'object']
```

`describe` lives on `Animal`, but `self.speak()` finds `Dog.speak` first: overridden methods are picked by the object's actual class.

### 2. Abstract base classes

```python
from abc import ABC, abstractmethod
import math


class Shape(ABC):
    @abstractmethod
    def area(self) -> float: ...

    def report(self) -> str:                # concrete helper shared by all
        return f"{type(self).__name__}: {self.area():.2f}"


class Circle(Shape):
    def __init__(self, r: float) -> None:
        self.r = r

    def area(self) -> float:
        return math.pi * self.r ** 2


class Square(Shape):
    pass                                     # forgot area()


print(Circle(1).report())
Square()
```

Output:

```text
Circle: 3.14
Traceback (most recent call last):
  File "example.py", line 26, in <module>
    Square()
TypeError: Can't instantiate abstract class Square without an implementation for abstract method 'area'
```

The error appears the moment you try to create the object, not later when `area()` would be called.

### 3. Protocols: structural typing

`Duck` and `Robot` never mention `Quacker`, yet both are accepted wherever a `Quacker` is expected because they have a matching `quack` method.

```python
from typing import Protocol, runtime_checkable


@runtime_checkable
class Quacker(Protocol):
    def quack(self) -> str: ...


class Duck:
    def quack(self) -> str:
        return "Quack!"


class Robot:
    def quack(self) -> str:
        return "BEEP quack"


class Cat:
    def meow(self) -> str:
        return "Meow"


def chorus(items: list[Quacker]) -> None:
    for item in items:
        print(item.quack())


chorus([Duck(), Robot()])
print(isinstance(Robot(), Quacker), isinstance(Cat(), Quacker))
```

Output:

```text
Quack!
BEEP quack
True False
```

Passing `Cat()` to `chorus` would still run until the `.quack()` call fails, but `pyright`/`mypy` report it before you run anything.

### 4. Cooperative multiple inheritance

Each `super()` call moves to the next class in the MRO, so every class's method runs exactly once.

```python
class Base:
    def setup(self) -> list[str]:
        return ["Base"]


class Logging(Base):
    def setup(self) -> list[str]:
        return ["Logging", *super().setup()]


class Caching(Base):
    def setup(self) -> list[str]:
        return ["Caching", *super().setup()]


class Service(Logging, Caching):
    def setup(self) -> list[str]:
        return ["Service", *super().setup()]


print(Service().setup())
print([c.__name__ for c in Service.__mro__])
```

Output:

```text
['Service', 'Logging', 'Caching', 'Base']
['Service', 'Logging', 'Caching', 'Base', 'object']
```

---

## Notes / Pitfalls

- **Forgetting `super().__init__()`** in a subclass `__init__` means the parent's attributes are never set, and you get `AttributeError` later.
- **Prefer composition** (holding another object as an attribute) over deep inheritance trees. Two levels is usually plenty.
- **ABC vs Protocol:** use an ABC when you own the hierarchy and want shared code plus a runtime check; use a Protocol when you want to accept third-party classes you cannot modify.
- **`@runtime_checkable` only checks method names**, not signatures or return types.
- **Generic syntax** <span class="std-badge">since 3.12</span>: `class Box[T]: ...` and `class Reader[T](Protocol): ...` replace the older `TypeVar` boilerplate.

---

## See also

- [Classes and objects](./01-classes-and-objects) — instance and class attributes
- [Dataclasses](./02-dataclasses) — dataclasses can inherit from each other too
- [Dunder methods & properties](./04-dunder-methods-and-properties) — the protocols Python itself uses (`__len__`, `__iter__`, ...)
- [Custom exceptions](../errors/02-custom-exceptions-and-context-managers) — inheritance in practice with exception hierarchies

Next: [Dunder methods & properties](./04-dunder-methods-and-properties)
