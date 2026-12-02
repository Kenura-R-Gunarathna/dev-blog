---
title: "Advanced Typing"
date: 2026-12-02
description: "Generics with PEP 695 syntax, ParamSpec, TypeVarTuple, overload, Protocol, TypeGuard and TypeIs, Self, Annotated, variance, and NewType."
tags: [python, advanced, typing]
lang: python
topic: advanced
---

# Advanced Typing

Type hints are ignored at runtime (mostly) but let `pyright` or `mypy` prove whole classes of bugs impossible. The basics — `list[str]`, `int | None`, `TypedDict` — are in [Variables & types](../basics/01-variables-and-types). This page covers the tools you need when writing **reusable, generic code**: decorators that preserve signatures, containers parameterised over types, structural interfaces, and narrowing helpers.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>def first[T](xs: list[T]) -&gt; T: ...</code><span class="syntax-num">(1)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>class Box[T: (int, str)]: ...</code><span class="syntax-num">(2)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>type Pair[T] = tuple[T, T]</code><span class="syntax-num">(3)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>def deco[**P, R](f: Callable[P, R]) -&gt; Callable[P, R]: ...</code><span class="syntax-num">(4)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>def args[*Ts](*a: *Ts) -&gt; tuple[*Ts]: ...</code><span class="syntax-num">(5)</span><span class="std-badge">since 3.12</span></div>
  <div class="syntax-row"><code>class Box[T = int]: ...</code><span class="syntax-num">(6)</span><span class="std-badge">since 3.13</span></div>
</div>

1. PEP 695 generic function — `T` is scoped to the function; no `TypeVar("T")` boilerplate.
2. Generic class with a **constraint** (`T` must be exactly `int` or `str`). Use `[T: Base]` for an **upper bound**.
3. Generic type alias (`TypeAliasType`), evaluated lazily.
4. `**P` declares a `ParamSpec` — captures a callable's full parameter list.
5. `*Ts` declares a `TypeVarTuple` — a variadic list of types.
6. PEP 696 type parameter **defaults**.

On 3.11 and earlier, the equivalent is `T = TypeVar("T")`, `P = ParamSpec("P")`, `Ts = TypeVarTuple("Ts")` and inheriting from `Generic[T]`.

---

## Explanation

| Tool | Purpose |
| --- | --- |
| `TypeVar` / `[T]` | "same type in, same type out" |
| `ParamSpec` / `[**P]` | decorators that keep the wrapped function's signature |
| `TypeVarTuple` / `[*Ts]` | variadic generics (shapes, `*args` of mixed types) |
| `@overload` | several signatures for one implementation |
| `Protocol` | structural ("duck") interfaces — no inheritance needed |
| `TypeGuard` / `TypeIs` | user-defined narrowing functions |
| `Self` | "an instance of whatever subclass this is called on" |
| `Annotated[T, meta]` | attach runtime metadata (validation, docs) to a type |
| `NewType` | zero-cost distinct type (`UserId` vs plain `int`) |

**Variance** describes whether `Box[Dog]` can be used where `Box[Animal]` is expected. Immutable containers (`Sequence`, `tuple`) are **covariant** (yes), mutable ones (`list`, `dict`) are **invariant** (no — you could append a `Cat`), and callables are **contravariant** in their arguments. With PEP 695 syntax the checker *infers* variance from usage; with old-style `TypeVar` you declare `covariant=True`/`contravariant=True`.

---

## Examples

### 1. PEP 695 generics and aliases

```python
from collections.abc import Sequence

def first[T](xs: Sequence[T]) -> T:
    return xs[0]

class Stack[T]:
    def __init__(self) -> None:
        self._items: list[T] = []
    def push(self, item: T) -> None:
        self._items.append(item)
    def pop(self) -> T:
        return self._items.pop()

def largest[N: (int, float)](a: N, b: N) -> N:   # constrained
    return a if a > b else b

type Pair[T] = tuple[T, T]

s = Stack[int]()
s.push(1); s.push(2)
print(first("abc"), s.pop(), largest(3, 7))
print(Pair, Pair.__value__, Stack.__type_params__)
```

Output:

```text
a 2 7
Pair tuple[T, T] (T,)
```

### 2. `ParamSpec`: a signature-preserving decorator

Without `ParamSpec`, a decorator returning `Callable[..., R]` erases argument types. With it, callers keep full checking.

```python
import functools
from collections.abc import Callable

def logged[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    @functools.wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"-> {func.__name__}{args}")
        return func(*args, **kwargs)
    return wrapper

@logged
def scale(x: float, *, factor: float = 2.0) -> float:
    return x * factor

print(scale(3, factor=10))
# scale("3")  -> pyright: "str" is not assignable to "float"
```

Output:

```text
-> scale(3,)
30
```

### 3. `TypeVarTuple` and `@overload`

```python
from typing import overload, Literal

def as_tuple[*Ts](*args: *Ts) -> tuple[*Ts]:
    return args

t = as_tuple(1, "a", 2.5)        # inferred: tuple[int, str, float]

@overload
def read(path: str, binary: Literal[True]) -> bytes: ...
@overload
def read(path: str, binary: Literal[False] = ...) -> str: ...
def read(path: str, binary: bool = False) -> str | bytes:
    return b"raw" if binary else "text"

print(t, read("f", True), read("f"))
```

Output:

```text
(1, 'a', 2.5) b'raw' text
```

The overloads exist only for the checker; at runtime only the last, undecorated `read` runs. `reveal_type(read("f", True))` shows `bytes`.

### 4. `Protocol` and `runtime_checkable`

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class SupportsClose(Protocol):
    def close(self) -> None: ...

class File:
    def close(self) -> None: print("file closed")

class Socket:
    def close(self) -> None: print("socket closed")

def shutdown(*resources: SupportsClose) -> None:
    for r in resources:
        r.close()

shutdown(File(), Socket())                 # no inheritance needed
print(isinstance(File(), SupportsClose), isinstance(42, SupportsClose))
```

Output:

```text
file closed
socket closed
True False
```

`isinstance` against a runtime-checkable protocol only checks that the **names exist**, not their signatures.

### 5. `TypeGuard` vs `TypeIs` <span class="std-badge">TypeIs since 3.13</span>

```python
from typing import TypeGuard, TypeIs

def all_str(xs: list[object]) -> TypeGuard[list[str]]:
    return all(isinstance(x, str) for x in xs)

def is_int(x: int | str) -> TypeIs[int]:
    return isinstance(x, int)

def handle(v: int | str) -> str:
    if is_int(v):
        return f"int {v + 1}"           # narrowed to int
    return f"str {v.upper()}"           # TypeIs also narrows the else-branch to str

items: list[object] = ["a", "b"]
if all_str(items):
    print(" ".join(items))              # list[str] here
print(handle(1), handle("x"))
```

Output:

```text
a b
int 2 str X
```

Use `TypeIs` when the narrowed type is a subtype of the input (most cases); it narrows both branches. `TypeGuard` only narrows the positive branch but allows non-subtype results like `list[object]` to `list[str]`. On 3.12, import `TypeIs` from `typing_extensions`.

### 6. `Self`, `Annotated`, `NewType`

```python
from typing import Self, Annotated, NewType, get_type_hints
from dataclasses import dataclass

class Builder:
    def __init__(self) -> None: self.parts: list[str] = []
    def add(self, p: str) -> Self:          # subclasses get their own type back
        self.parts.append(p)
        return self

class HtmlBuilder(Builder):
    def render(self) -> str: return "".join(self.parts)

UserId = NewType("UserId", int)

@dataclass
class User:
    id: UserId
    name: Annotated[str, "max_len=20"]

print(HtmlBuilder().add("<b>").add("hi").render())   # .render() type-checks
u = User(UserId(7), "ada")
print(u.id, type(u.id).__name__)                       # NewType is int at runtime
print(get_type_hints(User, include_extras=True)["name"])
```

Output:

```text
<b>hi
7 int
typing.Annotated[str, 'max_len=20']
```

Libraries like Pydantic and FastAPI read `Annotated` metadata at runtime to drive validation and dependency injection.

---

## Pitfalls

- **Mutable containers are invariant.** `def f(x: list[float])` rejects a `list[int]`. Accept `Sequence[float]` (read-only, covariant) instead.
- **`NewType` is not a class.** You can't subclass it or `isinstance` against it — it's an identity function at runtime.
- **Don't mix syntaxes.** A PEP 695 class can't also inherit `Generic[T]`, and old `TypeVar`s can't be used inside `[T]` scopes.
- **Annotations are lazily evaluated from 3.14** (PEP 649). Code that reads `__annotations__` directly should switch to `annotationlib.get_annotations()` / `typing.get_type_hints()`.
- **`@overload` order matters**: checkers pick the first matching overload, so put the most specific first.

---

## See also

- [Variables & types (basics)](../basics/01-variables-and-types) — everyday annotations
- [Data model deep dive](./01-data-model-deep-dive) — `__class_getitem__`
- [Pythonic design patterns](./12-design-patterns-pythonic) — dependency injection with `Protocol`
- [typing docs](https://docs.python.org/3/library/typing.html) · [Typing spec](https://typing.python.org/en/latest/spec/)

---

Next: [asyncio deep dive →](./05-asyncio-deep-dive)
