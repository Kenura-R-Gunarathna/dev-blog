---
title: "Type hints"
date: 2026-12-02
description: "Annotating variables and functions with built-in generics, X | None, Literal, TypedDict, Callable and type parameters, and checking them with mypy or pyright."
tags: [python, basics, typing]
lang: python
topic: fundamentals
---

# Type hints

Type hints are **annotations** that describe what types a variable, parameter or return value should have. Python itself **does not enforce them at runtime** — they are read by static checkers (mypy, pyright), editors and libraries such as Pydantic. Used consistently, they catch bugs before the code runs and act as always-up-to-date documentation.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>name</i>: <i>type</i> = <i>value</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>def <i>f</i>(<i>arg</i>: <i>type</i>, <i>opt</i>: <i>type</i> | None = None) -&gt; <i>return_type</i>:</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>list[int] &nbsp; dict[str, float] &nbsp; tuple[int, str] &nbsp; tuple[int, ...] &nbsp; set[str]</code>
    <span class="syntax-num">(3) <span class="std-badge">since 3.9</span></span>
  </div>
  <div class="syntax-row">
    <code>int | str &nbsp; int | None</code>
    <span class="syntax-num">(4) <span class="std-badge">since 3.10</span></span>
  </div>
  <div class="syntax-row">
    <code>type <i>Alias</i> = <i>type</i> &nbsp;&nbsp; def <i>f</i>[T](<i>x</i>: T) -&gt; T:</code>
    <span class="syntax-num">(5) <span class="std-badge">since 3.12</span></span>
  </div>
</div>

- **(1)** Variable annotation. Usually only needed when the type can't be inferred, e.g. an empty list: `names: list[str] = []`.
- **(2)** Parameter and return annotations. Functions that return nothing are annotated `-> None`.
- **(3)** Built-in collections are generic directly — no need for `typing.List` or `typing.Dict`.
- **(4)** Union with `|`. `X | None` replaces `Optional[X]`; `int | str` replaces `Union[int, str]`.
- **(5)** The `type` statement for aliases and inline type parameters for generic functions and classes (PEP 695).

---

## Explanation

The most useful types, all available in 3.12:

| Need | Write |
|---|---|
| Optional value | `str \| None` |
| One of several fixed values | `Literal["r", "w", "a"]` (from `typing`) |
| Dict with known keys | a `TypedDict` subclass |
| Function/callback | `Callable[[int, str], bool]` (from `collections.abc`) |
| Read-only input collection | `Sequence[int]`, `Mapping[str, int]`, `Iterable[str]` (from `collections.abc`) |
| Anything (opt out) | `Any` — or `object` if you only pass it through |

**Accept abstract, return concrete.** Parameters typed as `Iterable[str]` accept lists, tuples, sets and generators; return values typed `list[str]` tell callers exactly what they get.

**Running a checker.** Add one as a dev dependency and run it in CI:

```bash
uv add --dev mypy        # or: uv add --dev pyright
uv run mypy src/
```

---

## Examples

### 1. No runtime enforcement

```python
def add(a: int, b: int) -> int:
    return a + b


print(add(2, 3))
print(add("2", "3"))          # runs fine — hints are not checked
print(add.__annotations__)
```

Output:

```text
5
23
{'a': <class 'int'>, 'b': <class 'int'>, 'return': <class 'int'>}
```

A static checker catches the second call without running anything:

```bash
uv run mypy typed.py
```

```text
typed.py:6: error: Argument 1 to "add" has incompatible type "str"; expected "int"  [arg-type]
typed.py:6: error: Argument 2 to "add" has incompatible type "str"; expected "int"  [arg-type]
Found 2 errors in 1 file (checked 1 source file)
```

### 2. Collections, optionals and unions

```python
def find_user(users: dict[int, str], user_id: int) -> str | None:
    return users.get(user_id)


def parse_port(value: str | int) -> int:
    return value if isinstance(value, int) else int(value)


users = {1: "ada", 2: "linus"}
name = find_user(users, 3)
print(name.upper() if name is not None else "not found")   # checker forces the None check
print(parse_port("8080") + parse_port(1))
pairs: list[tuple[str, int]] = [("a", 1), ("b", 2)]
print(pairs)
```

Output:

```text
not found
8081
[('a', 1), ('b', 2)]
```

### 3. `Literal`, `TypedDict` and `Callable`

```python
from collections.abc import Callable
from typing import Literal, NotRequired, TypedDict

type Mode = Literal["r", "w", "a"]


class Movie(TypedDict):
    title: str
    year: int
    rating: NotRequired[float]


def open_log(path: str, mode: Mode = "r") -> str:
    return f"open {path} in mode {mode!r}"


def apply(fn: Callable[[int], int], values: list[int]) -> list[int]:
    return [fn(v) for v in values]


m: Movie = {"title": "Arrival", "year": 2016}
print(m, type(m).__name__)
print(open_log("app.log", "a"))
print(apply(lambda x: x * 10, [1, 2, 3]))
```

Output:

```text
{'title': 'Arrival', 'year': 2016} dict
open app.log in mode 'a'
[10, 20, 30]
```

A `TypedDict` is a plain `dict` at runtime; only the checker knows its shape. `open_log("x", "rw")` would be a type error.

### 4. Generic functions and classes <span class="std-badge">since 3.12</span>

```python
from collections.abc import Sequence


def first[T](items: Sequence[T]) -> T:
    return items[0]


class Box[T]:
    def __init__(self, item: T) -> None:
        self.item = item

    def get(self) -> T:
        return self.item


print(first([3, 1, 2]), first("xyz"))
b = Box(42)                 # checker infers Box[int]
print(b.get() + 1)
```

Output:

```text
3 x
43
```

Before 3.12 you would write `T = TypeVar("T")` and subclass `Generic[T]`; you'll still see that in older code.

---

## Notes / Pitfalls

- **`Optional[X]` does not mean "optional argument".** It means `X | None`. An argument is optional only if it has a **default**.
- **`list[int]` is not compatible with `list[float]`** (lists are mutable, so they're invariant). Accept `Sequence[float]` instead.
- **Forward references:** on 3.12–3.13, a class referring to itself inside its own body must quote the name (`-> "Node"`) or use `typing.Self`. Python 3.14 evaluates annotations lazily (PEP 649), so the quotes are no longer needed.
- **`Any` is contagious** — it silently disables checking wherever it flows. Prefer `object` or a precise type.
- **Want runtime validation?** Use Pydantic, `beartype`, or explicit `isinstance` checks; annotations alone do nothing.

---

## See also

- [Variables and dynamic typing](./01-variables-and-dynamic-typing)
- [Comments and docstrings](../program-structure/03-comments-and-docstrings) — docstrings complement hints
- [Defining functions and arguments](../functions/01-defining-functions-and-arguments)

## Official reference

- [`typing` module](https://docs.python.org/3/library/typing.html)
- [Typing cheat sheet (mypy)](https://mypy.readthedocs.io/en/stable/cheat_sheet_py3.html)
- [PEP 695 — Type parameter syntax](https://peps.python.org/pep-0695/)

Next: [String basics: indexing and slicing](../strings/01-string-basics-indexing-and-slicing)
