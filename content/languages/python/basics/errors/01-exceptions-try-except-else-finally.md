---
title: "Exceptions: try / except / else / finally"
date: 2026-12-02
description: "Catching specific exceptions, using else and finally, raising and chaining with raise from, exception groups with except*, and the EAFP vs LBYL styles."
tags: [python, basics, errors]
lang: python
topic: fundamentals
---

# Exceptions: `try` / `except` / `else` / `finally`

When something goes wrong, Python **raises** an exception object that unwinds the call stack until a matching `except` clause handles it. If nothing handles it, the program stops and prints a traceback. `try` lets you catch specific failures, run code only on success (`else`), and always clean up (`finally`).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>try:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>body</i><br>except <i>ExcType</i> as <i>e</i>:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>handler</i><br>else:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>on_success</i><br>finally:<br>&nbsp;&nbsp;&nbsp;&nbsp;<i>cleanup</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>except (<i>TypeA</i>, <i>TypeB</i>) as <i>e</i>:</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>raise <i>ExcType</i>(<i>message</i>) from <i>cause</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>except* <i>ExcType</i> as <i>eg</i>:</code>
    <span class="syntax-num">(4) <span class="std-badge">since 3.11</span></span>
  </div>
</div>

- **(1)** — `body` runs first. On an exception, the first `except` whose type matches (including subclasses) runs. `else` runs only if `body` raised nothing. `finally` runs **always**: after success, after a handled error, after an unhandled error, and even after `return`/`break`.
- **(2)** — one handler for several types, given as a tuple.
- **(3)** — raise a new exception; `from cause` records the original as `__cause__` so the traceback shows both. `raise` alone inside a handler re-raises the current exception.
- **(4)** — handles matching exceptions inside an `ExceptionGroup` (several errors raised at once, e.g. from `asyncio.TaskGroup`).

---

## Explanation

1. Run `body`.
2. If it raised, compare the exception against each `except` in order; the **first** match wins. No match: the exception keeps propagating (after `finally`).
3. If it did not raise, run `else`.
4. Run `finally`.

Keep `body` small: put only the line that can fail inside `try`, and the follow-up work in `else`. That way the handler cannot accidentally catch errors from code you did not mean to protect.

---

## Examples

### 1. All four clauses

```python
def parse_port(text: str) -> int | None:
    try:
        port = int(text)
    except ValueError as e:
        print(f"  bad input: {e}")
        return None
    else:
        print(f"  parsed {port}")
        return port
    finally:
        print("  finally runs no matter what")


for raw in ["8080", "http"]:
    print(f"{raw!r} -> {parse_port(raw)}")
```

Output:

```text
  parsed 8080
  finally runs no matter what
'8080' -> 8080
  bad input: invalid literal for int() with base 10: 'http'
  finally runs no matter what
'http' -> None
```

### 2. Catching specific exceptions, most specific first

`KeyError` and `IndexError` both subclass `LookupError`, so the order of handlers matters.

```python
config = {"retries": "3"}

for key in ["retries", "timeout", None]:
    try:
        value = int(config[key])
    except KeyError:
        print(f"{key!r}: missing")
    except (ValueError, TypeError) as e:
        print(f"{key!r}: {type(e).__name__}")
    except LookupError:
        print("never reached for KeyError")
    else:
        print(f"{key!r}: {value}")
```

Output:

```text
'retries': 3
'timeout': missing
None: missing
```

### 3. Re-raising with context: `raise ... from`

Translate a low-level error into one that makes sense to the caller, while keeping the original in the traceback.

```python
class ConfigError(Exception):
    pass


def get_port(settings: dict[str, str]) -> int:
    try:
        return int(settings["port"])
    except KeyError as e:
        raise ConfigError("'port' is required in settings") from e


get_port({"host": "localhost"})
```

Output:

```text
Traceback (most recent call last):
  File "example.py", line 7, in get_port
    return int(settings["port"])
               ~~~~~~~~^^^^^^^^
KeyError: 'port'

The above exception was the direct cause of the following exception:

Traceback (most recent call last):
  File "example.py", line 12, in <module>
    get_port({"host": "localhost"})
  File "example.py", line 9, in get_port
    raise ConfigError("'port' is required in settings") from e
ConfigError: 'port' is required in settings
```

Without `from e` you would see "During handling of the above exception, another exception occurred", which reads like a bug in the handler. Use `from None` to hide the original entirely.

### 4. Exception groups and `except*` <span class="std-badge">since 3.11</span>

An `ExceptionGroup` bundles several unrelated errors, for example from validating many fields or running concurrent tasks. Each `except*` clause takes the matching part of the group; several clauses can run for one group.

```python
def validate(user: dict) -> None:
    errors: list[Exception] = []
    age = user.get("age")
    if not user.get("name"):
        errors.append(ValueError("name is empty"))
    if not isinstance(age, int):
        errors.append(TypeError("age must be an int"))
    elif age < 0:
        errors.append(ValueError("age is negative"))
    if errors:
        raise ExceptionGroup("invalid user", errors)


try:
    validate({"name": "", "age": "ten"})
except* ValueError as eg:
    print("value problems:", [str(e) for e in eg.exceptions])
except* TypeError as eg:
    print("type problems:", [str(e) for e in eg.exceptions])
```

Output:

```text
value problems: ['name is empty']
type problems: ['age must be an int']
```

A plain (non-group) exception raised inside the `try` is also matched by `except*`: Python wraps it in a group first, so `eg.exceptions` is a one-element tuple. You cannot mix `except` and `except*` in the same `try`.

### 5. EAFP vs LBYL

**LBYL** ("look before you leap") checks first; **EAFP** ("easier to ask forgiveness than permission") just tries and handles failure. EAFP is idiomatic Python: it avoids race conditions (the file may vanish between the check and the open) and double lookups.

```python
from pathlib import Path

path = Path("missing-settings.toml")

# LBYL
if path.exists():
    text = path.read_text()
else:
    text = ""
print("LBYL:", repr(text))

# EAFP
try:
    text = path.read_text()
except FileNotFoundError:
    text = ""
print("EAFP:", repr(text))
```

Output:

```text
LBYL: ''
EAFP: ''
```

---

## Notes / Pitfalls

- **Never use a bare `except:`** (or `except BaseException:`). It also catches `KeyboardInterrupt` and `SystemExit`, so Ctrl+C stops working. Catch the narrowest type you can; `except Exception` is the broadest reasonable catch, usually only at the top level of a program, and should log the error.
- **Don't silence errors.** `except Exception: pass` hides bugs. If ignoring really is correct, say so with `contextlib.suppress(SomeError)`.
- **`e` is deleted after the handler.** The `as e` name is unbound when the `except` block ends; copy it to another variable if you need it later.
- **`return` in `finally` overrides everything,** including an in-flight exception. Avoid it (3.14 emits a `SyntaxWarning`).
- **Use `raise` (bare) to re-raise** with the original traceback after logging; `raise e` works too but adds the current line to the traceback.
- **`e.add_note("...")`** <span class="std-badge">since 3.11</span> attaches extra context that is printed under the exception message.

---

## See also

- [Custom exceptions & context managers](./02-custom-exceptions-and-context-managers) — your own exception hierarchy and cleanup with `with`
- [Dunder methods & properties](../classes/04-dunder-methods-and-properties) — `__enter__`/`__exit__`
- [Inheritance, ABCs & Protocols](../classes/03-inheritance-abcs-and-protocols) — why `except LookupError` also catches `KeyError`

Next: [Custom exceptions & context managers](./02-custom-exceptions-and-context-managers)
