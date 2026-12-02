---
title: "Custom exceptions & context managers"
date: 2026-12-02
description: "Designing exception hierarchies for your own code and guaranteeing cleanup with with, contextlib.contextmanager, suppress and ExitStack."
tags: [python, basics, errors]
lang: python
topic: fundamentals
---

# Custom exceptions & context managers

Your own exception classes let callers catch **your** failures precisely (`except PaymentError`) instead of guessing at `ValueError`. Context managers (`with`) are the other half of robust error handling: they guarantee that files, locks, connections, and temporary state are cleaned up whether the block succeeds or raises.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>class <i>AppError</i>(Exception): ...<br>class <i>NotFound</i>(<i>AppError</i>): ...</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>with <i>expr</i> as <i>name</i>, <i>expr2</i> as <i>name2</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>body</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@contextmanager<br>def <i>cm</i>():<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>setup</i><br>&nbsp;&nbsp;&nbsp;&nbsp;try:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;yield <i>value</i><br>&nbsp;&nbsp;&nbsp;&nbsp;finally:<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<i>teardown</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>with suppress(<i>ExcType</i>): ...</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>with ExitStack() as stack:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>x</i> = stack.enter_context(<i>cm</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

- **(1)** — subclass `Exception` (never `BaseException`). One base class per library or app, specific subclasses under it.
- **(2)** — `with` calls `expr.__enter__()`, binds the result to `name`, runs `body`, then always calls `__exit__`. Several managers in one `with` are exited in reverse order. Parenthesized multi-line `with (a as x, b as y):` works since 3.10.
- **(3)** — `contextlib.contextmanager` turns a generator into a context manager: code before `yield` is `__enter__`, the yielded value is bound by `as`, code after is `__exit__`.
- **(4)** — `contextlib.suppress` ignores the listed exceptions inside the block.
- **(5)** — `contextlib.ExitStack` manages a **dynamic** number of context managers and closes them all, in reverse order, on exit.

---

## Explanation

**Exception hierarchies.** `except` matches subclasses, so a tree like `AppError → StorageError → NotFound` lets callers choose granularity: catch `NotFound` to handle one case, or `AppError` to handle everything your code raises. Store useful data as attributes, not just in the message.

**Context managers.** A `with` block is roughly:

```py
mgr = expr
name = mgr.__enter__()
try:
    body
except BaseException as e:
    if not mgr.__exit__(type(e), e, e.__traceback__):
        raise
else:
    mgr.__exit__(None, None, None)
```

The generator form hides this: an exception in `body` is re-raised **at the `yield`**, so wrap `yield` in `try`/`finally` to make the teardown unconditional.

---

## Examples

### 1. An exception hierarchy with extra data

```python
class AppError(Exception):
    """Base for everything this app raises."""


class NotFoundError(AppError):
    def __init__(self, kind: str, key: object) -> None:
        super().__init__(f"{kind} {key!r} not found")
        self.kind, self.key = kind, key


class PermissionDeniedError(AppError):
    pass


USERS = {1: "ada"}


def get_user(uid: int) -> str:
    if uid not in USERS:
        raise NotFoundError("user", uid)
    return USERS[uid]


for uid in [1, 42]:
    try:
        print(get_user(uid))
    except NotFoundError as e:
        print(f"404: {e} (kind={e.kind}, key={e.key})")

print(issubclass(NotFoundError, AppError))
try:
    raise PermissionDeniedError("admins only")
except AppError as e:
    print(f"{type(e).__name__}: {e}")
```

Output:

```text
ada
404: user 42 not found (kind=user, key=42)
True
PermissionDeniedError: admins only
```

### 2. A generator-based context manager

```python
from contextlib import contextmanager


@contextmanager
def tag(name: str):
    print(f"<{name}>")
    try:
        yield name.upper()
    finally:
        print(f"</{name}>")


with tag("div") as t:
    print("  body sees", t)

try:
    with tag("p"):
        raise RuntimeError("boom")
except RuntimeError as e:
    print("caught:", e)
```

Output:

```text
<div>
  body sees DIV
</div>
<p>
</p>
caught: boom
```

The closing tag prints even though the block raised, and the error still reaches the caller.

### 3. Temporarily changing state

A classic use: set something, run the block, restore it no matter what.

```python
import os
from contextlib import contextmanager


@contextmanager
def env_var(key: str, value: str):
    old = os.environ.get(key)
    os.environ[key] = value
    try:
        yield
    finally:
        if old is None:
            del os.environ[key]
        else:
            os.environ[key] = old


with env_var("APP_MODE", "test"):
    print("inside:", os.environ["APP_MODE"])
print("after:", os.environ.get("APP_MODE"))
```

Output:

```text
inside: test
after: None
```

### 4. `suppress` and `ExitStack`

`suppress` replaces a `try`/`except`/`pass`. `ExitStack` opens however many resources you need and closes all of them, even if opening a later one fails.

```python
from contextlib import ExitStack, suppress
from pathlib import Path

with suppress(FileNotFoundError):
    Path("does-not-exist.tmp").unlink()
print("unlink skipped quietly")

names = ["a.txt", "b.txt", "c.txt"]
with ExitStack() as stack:
    files = [stack.enter_context(open(n, "w")) for n in names]
    for f in files:
        f.write(f.name)
    stack.callback(print, "stack closing")
    print("all open:", not any(f.closed for f in files))
print("all closed:", all(f.closed for f in files))

for n in names:
    Path(n).unlink()
```

Output:

```text
unlink skipped quietly
all open: True
stack closing
all closed: True
```

`stack.callback(fn, *args)` registers any cleanup function; callbacks run last-in, first-out.

---

## Notes / Pitfalls

- **Name exceptions with an `Error` suffix** (`NotFoundError`), matching the standard library.
- **Call `super().__init__(message)`** in custom `__init__`, otherwise `str(e)` and pickling misbehave.
- **Don't over-engineer the tree.** One base class plus a handful of subclasses that callers actually handle differently is enough.
- **Subclass a built-in when it fits**, e.g. `class InvalidPortError(AppError, ValueError)`, so existing `except ValueError` code keeps working.
- **Forgetting `try`/`finally` around `yield`** in a `@contextmanager` means teardown is skipped when the block raises.
- **A `@contextmanager` generator must yield exactly once.** Yielding twice raises `RuntimeError: generator didn't stop`.
- **`suppress` ends the block at the error.** Statements after the failing line inside the `with` do not run.
- **Async code** uses `async with`, `@asynccontextmanager`, and `AsyncExitStack` from the same module.

---

## See also

- [Exceptions: try / except / else / finally](./01-exceptions-try-except-else-finally) — catching, chaining, and `except*`
- [Dunder methods & properties](../classes/04-dunder-methods-and-properties) — writing `__enter__`/`__exit__` by hand
- [Generators and `yield`](../functions/05-generators-and-yield) — what `@contextmanager` is built on
- [Inheritance, ABCs & Protocols](../classes/03-inheritance-abcs-and-protocols) — how class hierarchies work

Next: [pytest basics](../testing/01-pytest-basics)
