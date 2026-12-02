---
title: "Metaclasses & Class Creation"
date: 2026-12-02
description: "What the class statement really does, how type() builds classes, __prepare__ and metaclass hooks, and when to prefer class decorators or __init_subclass__."
tags: [python, advanced, metaclasses]
lang: python
topic: advanced
---

# Metaclasses & Class Creation

Classes are objects too, and the object that creates them is their **metaclass** — `type` by default. A `class` statement is syntactic sugar for calling the metaclass with a name, a tuple of bases, and a namespace dict. Custom metaclasses let you intercept that call, but in modern Python you rarely need one: `__init_subclass__` and class decorators cover most use cases with far less magic.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>type(name, bases, namespace, **kwds)</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>class Name(Base, metaclass=Meta, **kwds): ...</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>def __prepare__(mcls, name, bases, **kwds): ...</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>def __new__(mcls, name, bases, ns, **kwds): ...</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>def __call__(cls, *args, **kwargs): ...</code><span class="syntax-num">(5)</span></div>
</div>

1. Three-argument `type` creates a class dynamically.
2. Selects a metaclass; extra keywords flow to `__prepare__`, `__new__`, `__init__`, and `__init_subclass__`.
3. Metaclass classmethod returning the mapping used as the class body's namespace.
4. Builds the class object from the populated namespace.
5. Defined on the metaclass, it controls what `Name(...)` does — i.e. instance creation.

---

## Explanation

When Python executes `class Name(Base, metaclass=Meta): body`, it:

1. **Resolves MRO entries** and determines the most-derived metaclass among `Meta` and the metaclasses of all bases.
2. **Prepares the namespace**: `ns = Meta.__prepare__("Name", bases, **kwds)` (a plain `dict` by default).
3. **Executes the body** inside `ns` — every `def` and assignment lands in it.
4. **Creates the class**: `cls = Meta("Name", bases, ns, **kwds)`, which runs `Meta.__new__` then `Meta.__init__`. Inside `type.__new__`, Python calls `__set_name__` on every descriptor and then `__init_subclass__` on the parent.
5. **Applies class decorators** bottom-up, then binds the result to `Name`.

```mermaid
flowchart LR
    A["find metaclass"] --> B["__prepare__"]
    B --> C["exec class body"]
    C --> D["Meta.__new__"]
    D --> E["__set_name__ and __init_subclass__"]
    E --> F["Meta.__init__"]
    F --> G["class decorators"]
```

### Choosing the right tool

| Need | Use |
| --- | --- |
| Register / validate subclasses | `__init_subclass__` |
| Modify one class after creation (add methods, wrap) | class decorator |
| Control the class body namespace (ordering, duplicates) | metaclass `__prepare__` |
| Change how instances are created (singletons, caching) | metaclass `__call__` (or a factory function) |
| Change behaviour of the *class object* itself (`len(MyEnum)`, `Model[...]`) | metaclass methods |

---

## Examples

### 1. Building a class with `type()`

```python
def speak(self): return f"{self.name} says woof"

Dog = type("Dog", (object,), {"name": "Rex", "speak": speak})
print(Dog, Dog().speak(), type(Dog))

class Same:            # equivalent class statement
    name = "Rex"
print(type(Same) is type(Dog))
```

Output:

```text
<class '__main__.Dog'> Rex says woof <class 'type'>
True
```

### 2. Tracing every step of class creation

```python
class Meta(type):
    @classmethod
    def __prepare__(mcls, name, bases, **kwds):
        print(f"1 __prepare__ {name} kwds={kwds}")
        return {}

    def __new__(mcls, name, bases, ns, **kwds):
        print(f"3 __new__ {name} public names={[k for k in ns if not k.startswith('__')]}")
        return super().__new__(mcls, name, bases, ns, **kwds)   # forwards to __init_subclass__

    def __init__(cls, name, bases, ns, **kwds):
        print(f"5 __init__ {name}")
        super().__init__(name, bases, ns)

class Desc:
    def __set_name__(self, owner, name): print(f"4 __set_name__ {name}")

class Base(metaclass=Meta):
    def __init_subclass__(cls, **kwds): print(f"4 __init_subclass__ {cls.__name__} {kwds}")

def deco(cls):
    print(f"6 decorator {cls.__name__}")
    return cls

print("--- defining Child")
@deco
class Child(Base, flavour="spicy"):
    print("2 body executes")
    field = Desc()
```

Output:

```text
1 __prepare__ Base kwds={}
3 __new__ Base public names=[]
5 __init__ Base
--- defining Child
1 __prepare__ Child kwds={'flavour': 'spicy'}
2 body executes
3 __new__ Child public names=['field']
4 __set_name__ field
4 __init_subclass__ Child {'flavour': 'spicy'}
5 __init__ Child
6 decorator Child
```

Note that `__init_subclass__` is implicitly a classmethod and is never called for `Base` itself — only for its subclasses.

### 3. `__prepare__`: rejecting duplicate definitions

A custom namespace sees every assignment in the class body, in order — useful for catching accidental redefinitions.

```python
class NoDupesDict(dict):
    def __setitem__(self, key, value):
        if key in self and not key.startswith("__"):
            raise TypeError(f"duplicate definition of {key!r}")
        super().__setitem__(key, value)

class NoDupes(type):
    @classmethod
    def __prepare__(mcls, name, bases):
        return NoDupesDict()

    def __new__(mcls, name, bases, ns):
        return super().__new__(mcls, name, bases, dict(ns))

try:
    class Handlers(metaclass=NoDupes):
        def on_click(self): ...
        def on_key(self): ...
        def on_click(self): ...   # copy-paste bug
except TypeError as e:
    print("TypeError:", e)
```

Output:

```text
TypeError: duplicate definition of 'on_click'
```

### 4. Metaclass `__call__`: per-argument instance cache

```python
class Interned(type):
    def __init__(cls, *args):
        super().__init__(*args)
        cls._cache = {}

    def __call__(cls, *args):
        if args not in cls._cache:
            cls._cache[args] = super().__call__(*args)   # runs __new__ + __init__
        return cls._cache[args]

class Color(metaclass=Interned):
    def __init__(self, name):
        print(f"creating {name}")
        self.name = name

a, b, c = Color("red"), Color("red"), Color("blue")
print(a is b, a is c, len(Color._cache))
```

Output:

```text
creating red
creating blue
True False 2
```

### 5. The same registry three ways

```python
# (a) class decorator — explicit, opt-in
REGISTRY = {}
def register(cls):
    REGISTRY[cls.__name__.lower()] = cls
    return cls

@register
class Alpha: ...

# (b) __init_subclass__ — automatic for every subclass
class Command:
    commands = {}
    def __init_subclass__(cls, **kw):
        super().__init_subclass__(**kw)
        Command.commands[cls.__name__.lower()] = cls

class Build(Command): ...

# (c) metaclass — also automatic, but heavier and conflicts with other metaclasses
class RegMeta(type):
    seen = {}
    def __new__(mcls, name, bases, ns):
        cls = super().__new__(mcls, name, bases, ns)
        mcls.seen[name.lower()] = cls
        return cls

class Deploy(metaclass=RegMeta): ...

print(list(REGISTRY), list(Command.commands), list(RegMeta.seen))
```

Output:

```text
['alpha'] ['build'] ['deploy']
```

Prefer (a) or (b). Reach for (c) only when you also need `__prepare__`, `__call__`, or methods on the class object.

---

## Pitfalls

- **Metaclass conflicts.** A class can't inherit from two bases whose metaclasses aren't in a subclass relationship (`TypeError: metaclass conflict`). This bites when mixing ORMs, ABCs (`ABCMeta`), and `Enum`.
- **Forgetting to forward `**kwds`.** `type.__new__` and `type.__init__` reject unknown keywords; strip or forward them deliberately.
- **`__prepare__` mapping must be converted.** `type.__new__` copies the namespace into a real `dict`, so per-key behaviour only applies while the body executes.
- **Magic costs readability.** Every metaclass is something future readers must reverse-engineer. If `__init_subclass__` or a decorator works, use it.

---

## See also

- [Data model deep dive](./01-data-model-deep-dive) — `__init_subclass__` and `__class_getitem__`
- [Descriptors & properties](./02-descriptors-and-properties) — `__set_name__`
- [Pythonic design patterns](./12-design-patterns-pythonic) — registries via decorators
- [Python docs: Customizing class creation](https://docs.python.org/3/reference/datamodel.html#customizing-class-creation)

---

Next: [Advanced typing →](./04-advanced-typing)
