---
title: "Comments and docstrings"
date: 2026-12-02
description: "Writing # comments and PEP 257 docstrings, choosing Google or NumPy style, and reading docs back with help() and inspect."
tags: [python, basics, documentation]
lang: python
topic: fundamentals
---

# Comments and docstrings

Python has two kinds of in-code documentation. A **comment** (`#`) is for readers of the source and is thrown away by the compiler. A **docstring** is a string literal placed first in a module, class or function body; Python stores it in `__doc__`, so tools like `help()`, IDEs and documentation generators can show it.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code># <i>comment to end of line</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code><i>statement</i>  # <i>inline comment</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>def <i>name</i>(...):<br>&nbsp;&nbsp;&nbsp;&nbsp;"""<i>Summary line.</i><br><br>&nbsp;&nbsp;&nbsp;&nbsp;<i>Longer description.</i><br>&nbsp;&nbsp;&nbsp;&nbsp;"""</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>help(<i>obj</i>) &nbsp;/&nbsp; <i>obj</i>.__doc__ &nbsp;/&nbsp; inspect.getdoc(<i>obj</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** A full-line comment. Python has no block-comment syntax; put `#` on every line.
- **(2)** An inline comment — PEP 8 asks for at least **two spaces** before the `#` and one after.
- **(3)** A docstring: the **first statement** of a module, class or function, written with triple double quotes.
- **(4)** Ways to read a docstring back at runtime.

---

## Explanation

**Comments should explain *why*, not *what*.** `i += 1  # increment i` adds nothing; `i += 1  # skip the header row` does.

**PEP 257** sets the docstring conventions:

- Always use `"""triple double quotes"""`, even for one-liners.
- The first line is a short **summary** ending in a period, written as a command ("Return the area…", not "Returns…" or "This function…").
- For multi-line docstrings: summary, blank line, details, and the closing `"""` on its own line.
- Document what the caller needs — arguments, return value, exceptions raised, side effects — not implementation details.

Since **type hints** already state the types, modern docstrings usually describe *meaning* and *constraints* and skip repeating `int` or `str`.

A triple-quoted string that is *not* the first statement is just an unused expression — sometimes abused as a block comment. It is not stored anywhere and linters will flag it; prefer `#`.

---

## Examples

### 1. Docstrings become `__doc__`

```python
"""Geometry helpers."""


def area(width: float, height: float = 1.0) -> float:
    """Return the area of a rectangle.

    Both sides must be non-negative.
    """
    return width * height  # height defaults to 1 for 1-D "lengths"


print(__doc__)
print(area.__doc__.splitlines()[0])
print(area.__annotations__)
```

Output:

```text
Geometry helpers.
Return the area of a rectangle.
{'width': <class 'float'>, 'height': <class 'float'>, 'return': <class 'float'>}
```

### 2. `help()` formats signature and docstring together

```python
def area(width: float, height: float = 1.0) -> float:
    """Return the area of a rectangle.

    Both sides must be non-negative.
    """
    return width * height


help(area)
```

Output:

```text
Help on function area in module __main__:

area(width: float, height: float = 1.0) -> float
    Return the area of a rectangle.

    Both sides must be non-negative.
```

In the REPL, `help(area)` opens a pager (press <kbd>q</kbd> to quit). `inspect.getdoc(area)` returns the cleaned-up text with indentation removed.

### 3. Google style

The most common style in application code; readable as plain text and understood by Sphinx (`napoleon`) and mkdocstrings.

```python
def fetch_user(user_id: int, *, timeout: float = 5.0) -> dict[str, str]:
    """Fetch a user record from the API.

    Args:
        user_id: Primary key of the user.
        timeout: Seconds to wait before giving up.

    Returns:
        The decoded JSON body, e.g. ``{"name": "Ada"}``.

    Raises:
        KeyError: If no user with ``user_id`` exists.
    """
    ...
```

### 4. NumPy style

Common in scientific libraries (NumPy, pandas, SciPy); uses underlined section headers.

```python
def moving_average(values: list[float], window: int = 3) -> list[float]:
    """Compute a simple moving average.

    Parameters
    ----------
    values : list of float
        Input samples, oldest first.
    window : int, default 3
        Number of samples per average.

    Returns
    -------
    list of float
        ``len(values) - window + 1`` averages.
    """
    return [sum(values[i:i + window]) / window
            for i in range(len(values) - window + 1)]


print(moving_average([1, 2, 3, 4, 5]))
```

Output:

```text
[2.0, 3.0, 4.0]
```

### 5. Class and module docstrings

```python
class Stack:
    """A last-in, first-out container."""

    def push(self, item: object) -> None:
        """Add *item* to the top of the stack."""


print(Stack.__doc__)
print(Stack.push.__doc__)
```

Output:

```text
A last-in, first-out container.
Add *item* to the top of the stack.
```

---

## Notes / Pitfalls

- **Indentation in `__doc__`** <span class="std-badge">since 3.13</span>: the compiler now strips common leading whitespace from docstrings. On 3.12 `__doc__` keeps the indentation; use `inspect.getdoc()` for consistent text on every version.
- **`python -OO` removes docstrings**, so never put logic that depends on `__doc__` in production code.
- **Pick one style per project** (Google or NumPy) and configure your linter — Ruff's `pydocstyle` rules (`D`) can enforce it with `convention = "google"`.
- **Commented-out code rots.** Delete it; version control remembers.
- **`# type: ignore` and `# noqa`** are special comments read by type checkers and linters — keep them as narrow as possible (`# type: ignore[attr-defined]`).

---

## See also

- [Type hints](../variables-and-types/04-type-hints) — the other half of self-documenting signatures
- [`print` and f-strings](./02-print-and-f-strings)
- [Input, argparse & environment](./04-input-argparse-and-environment) — argparse uses your docstring as help text

## Official reference

- [PEP 257 — Docstring conventions](https://peps.python.org/pep-0257/)
- [PEP 8 — Comments](https://peps.python.org/pep-0008/#comments)
- [Google Python style guide — docstrings](https://google.github.io/styleguide/pyguide.html#38-comments-and-docstrings)

Next: [Input, argparse & environment](./04-input-argparse-and-environment)
