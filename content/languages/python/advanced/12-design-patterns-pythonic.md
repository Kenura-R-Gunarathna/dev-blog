---
title: "Pythonic Design Patterns"
date: 2026-12-02
description: "Duck typing, EAFP, dependency injection with Protocols, decorator registries, context-managed resources, dataclass value objects, and singledispatch."
tags: [python, advanced, design-patterns]
lang: python
topic: advanced
---

# Pythonic Design Patterns

Many classic Gang-of-Four patterns exist to work around missing language features. Python has first-class functions, decorators, protocols, context managers, and dataclasses, so most patterns shrink to a few lines — or disappear. This page collects the idioms that replace them. Each one builds on earlier pages; the links point to the mechanics.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row"><code>try: x = d[k]</code> <code>except KeyError: ...</code><span class="syntax-num">(1)</span></div>
  <div class="syntax-row"><code>class Repo(Protocol): def get(self, id: int) -&gt; User: ...</code><span class="syntax-num">(2)</span></div>
  <div class="syntax-row"><code>@registry.register("name")</code><span class="syntax-num">(3)</span></div>
  <div class="syntax-row"><code>@dataclass(frozen=True, slots=True)</code><span class="syntax-num">(4)</span></div>
  <div class="syntax-row"><code>@functools.singledispatch</code> · <code>@fn.register</code><span class="syntax-num">(5)</span></div>
</div>

1. **EAFP** — "easier to ask forgiveness than permission": attempt the operation, handle the failure.
2. A **structural interface** for dependency injection — implementations don't inherit from it.
3. A decorator that records a function or class in a lookup table (plugin / strategy registry).
4. An immutable, hashable **value object** with compact storage.
5. Type-based dispatch on the first argument — an open alternative to `isinstance` chains and the Visitor pattern.

---

## Explanation

| Classic pattern | Pythonic replacement |
| --- | --- |
| Interface + implements | duck typing, `typing.Protocol` |
| Strategy / Command | pass a function (or any callable) |
| Factory / Registry | dict of callables filled by a decorator |
| Template method / try-finally cleanup | context manager |
| Value object / immutable DTO | `@dataclass(frozen=True)` |
| Visitor / type switch | `functools.singledispatch` or `match` |
| Singleton | a module-level instance (modules are imported once) |
| Iterator | generators (see [Iterators & generators](./10-iterators-generators-and-itertools-advanced)) |

**Duck typing** means code depends on *behaviour* ("has `.read()`"), not on class hierarchy. `Protocol` ([Advanced typing](./04-advanced-typing)) makes that duck typing statically checkable.

**EAFP vs LBYL.** "Look before you leap" (`if key in d: d[key]`) does two lookups and is racy when another thread or process can change state in between (files, dicts shared between threads). EAFP does one operation and handles the exception. Use LBYL when the failure case is common *and* cheap to test.

---

## Examples

### 1. EAFP and duck typing

```python
import io

def first_line(source) -> str:
    """Accepts anything with .readline(): files, sockets, StringIO..."""
    try:
        return source.readline().rstrip("\n")
    except AttributeError:
        raise TypeError(f"{type(source).__name__} is not readable") from None

config = {"port": "8080"}

def get_int(cfg: dict, key: str, default: int) -> int:
    try:
        return int(cfg[key])
    except (KeyError, ValueError):     # missing OR malformed, one handler
        return default

print(first_line(io.StringIO("hello\nworld")))
print(get_int(config, "port", 80), get_int(config, "timeout", 30))
try:
    first_line(42)
except TypeError as e:
    print("TypeError:", e)
```

Output:

```text
hello
8080 30
TypeError: int is not readable
```

### 2. Dependency injection with a `Protocol`

Business logic depends on an interface; tests inject a fake. No DI framework required — just constructor parameters.

```python
from dataclasses import dataclass, field
from typing import Protocol

class Mailer(Protocol):
    def send(self, to: str, body: str) -> None: ...

class Clock(Protocol):
    def now(self) -> str: ...

@dataclass
class SignupService:
    mailer: Mailer
    clock: Clock

    def register(self, email: str) -> None:
        self.mailer.send(email, f"Welcome! Joined at {self.clock.now()}")

# --- test doubles: no inheritance from Mailer/Clock needed ---
@dataclass
class FakeMailer:
    outbox: list[tuple[str, str]] = field(default_factory=list)
    def send(self, to: str, body: str) -> None:
        self.outbox.append((to, body))

class FixedClock:
    def now(self) -> str: return "2026-12-02T09:00"

mailer = FakeMailer()
SignupService(mailer, FixedClock()).register("ada@example.com")
print(mailer.outbox)
```

Output:

```text
[('ada@example.com', 'Welcome! Joined at 2026-12-02T09:00')]
```

In production you'd pass `SmtpMailer()` and `SystemClock()`; wiring happens once, in `main()`. Testing patterns are covered in [Exceptions & testing](../basics/05-exceptions-and-testing).

### 3. A registry via decorators (strategy + factory)

```python
from collections.abc import Callable

type Exporter = Callable[[list[dict]], str]
EXPORTERS: dict[str, Exporter] = {}

def exporter(name: str):
    def decorator(fn: Exporter) -> Exporter:
        EXPORTERS[name] = fn
        return fn                      # return unchanged so it's still callable
    return decorator

@exporter("csv")
def to_csv(rows):
    keys = list(rows[0])
    return "\n".join([",".join(keys)] + [",".join(str(r[k]) for k in keys) for r in rows])

@exporter("tsv")
def to_tsv(rows):
    return "\n".join("\t".join(str(v) for v in r.values()) for r in rows)

rows = [{"id": 1, "name": "ada"}, {"id": 2, "name": "linus"}]
print(EXPORTERS["csv"](rows))
print(sorted(EXPORTERS))
```

Output:

```text
id,name
1,ada
2,linus
['csv', 'tsv']
```

For class hierarchies, the same idea works automatically with `__init_subclass__` ([Data model](./01-data-model-deep-dive)); for third-party plugins, use [entry points](./11-packaging-and-publishing).

### 4. Context managers own resources

Any acquire/release pair — locks, transactions, temp dirs, changed settings — belongs in a context manager so cleanup can't be forgotten.

```python
import sqlite3
from contextlib import contextmanager

@contextmanager
def transaction(conn: sqlite3.Connection):
    try:
        yield conn.cursor()
        conn.commit()
    except Exception:
        conn.rollback()
        raise

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE acct (name TEXT, balance INT)")
conn.execute("INSERT INTO acct VALUES ('ada', 100)")
conn.commit()

try:
    with transaction(conn) as cur:
        cur.execute("UPDATE acct SET balance = balance - 150 WHERE name = 'ada'")
        raise ValueError("insufficient funds")      # simulated business rule
except ValueError as e:
    print("rolled back:", e)

print(conn.execute("SELECT balance FROM acct").fetchone())
```

Output:

```text
rolled back: insufficient funds
(100,)
```

### 5. Dataclass value objects

Value objects are compared by value, immutable, and validate themselves on construction.

```python
from dataclasses import dataclass, replace
from decimal import Decimal

@dataclass(frozen=True, slots=True)
class Money:
    amount: Decimal
    currency: str

    def __post_init__(self):
        if len(self.currency) != 3:
            raise ValueError(f"bad currency {self.currency!r}")
        object.__setattr__(self, "amount", Decimal(self.amount))   # normalise

    def __add__(self, other: "Money") -> "Money":
        if other.currency != self.currency:
            raise ValueError("currency mismatch")
        return replace(self, amount=self.amount + other.amount)

a, b = Money("10.50", "USD"), Money(Decimal("2.25"), "USD")
print(a + b, a == Money("10.50", "USD"))
print({a, Money("10.50", "USD")})          # hashable -> deduplicated
try:
    a.amount = Decimal(0)
except AttributeError as e:
    print(type(e).__name__, "- frozen")
```

Output:

```text
Money(amount=Decimal('12.75'), currency='USD') True
{Money(amount=Decimal('10.50'), currency='USD')}
FrozenInstanceError - frozen
```

Dataclass basics are in [Functions & dataclasses](../basics/04-functions-and-dataclasses).

### 6. `functools.singledispatch` — open type-based dispatch

```python
from functools import singledispatch
from dataclasses import dataclass
from datetime import date

@singledispatch
def to_json(obj) -> object:
    raise TypeError(f"can't serialise {type(obj).__name__}")

@to_json.register
def _(obj: int | float | str) -> object:      # union types since 3.11
    return obj

@to_json.register
def _(obj: date) -> str:
    return obj.isoformat()

@to_json.register
def _(obj: set | frozenset) -> list:
    return sorted(to_json(x) for x in obj)

@dataclass
class Point:
    x: int
    y: int

@to_json.register                              # can be added from any module
def _(obj: Point) -> dict:
    return {"x": obj.x, "y": obj.y}

for value in (date(2026, 12, 2), {3, 1, 2}, Point(1, 2)):
    print(to_json(value))
try:
    to_json(1 + 2j)
except TypeError as e:
    print("TypeError:", e)
```

Output:

```text
2026-12-02
[1, 2, 3]
{'x': 1, 'y': 2}
TypeError: can't serialise complex
```

Unlike an `if isinstance` chain, new types can be registered without editing the original function. For methods, use `functools.singledispatchmethod`.

---

## Pitfalls

- **EAFP can hide bugs.** Keep the `try` block to the single operation that may fail — a wide `try` catching `KeyError` will also swallow a `KeyError` from a typo three lines down.
- **Registries depend on import side effects.** A decorator only registers when its module is imported; make sure the package imports its plugin modules (or use entry points).
- **Over-abstracting.** A `Protocol` with one implementation and no tests needing a fake is just indirection. Introduce the seam when you need it.
- **`frozen=True` is shallow.** A frozen dataclass holding a `list` can still have that list mutated; use tuples or `frozenset` inside value objects.
- **Singletons via metaclass are rarely needed.** A module-level instance — or `@functools.cache` on a factory — is simpler and easy to replace in tests.

---

## See also

- [Advanced typing](./04-advanced-typing) — `Protocol`, `Self`
- [Iterators, generators & itertools](./10-iterators-generators-and-itertools-advanced) — `@contextmanager`, `ExitStack`
- [Metaclasses & class creation](./03-metaclasses-and-class-creation) — registry alternatives
- [functools docs](https://docs.python.org/3/library/functools.html) · [dataclasses docs](https://docs.python.org/3/library/dataclasses.html)

---

Next: [Back to the Advanced Python overview →](./index)
