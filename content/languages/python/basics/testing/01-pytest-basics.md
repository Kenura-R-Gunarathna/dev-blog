---
title: "pytest basics"
date: 2026-12-02
description: "Installing pytest with uv, how test discovery works, plain assert with rich failure introspection, pytest.raises, pytest.approx, and the -k, -x and -v flags."
tags: [python, basics, testing]
lang: python
topic: fundamentals
---

# `pytest` basics

`pytest` is the de-facto test runner for Python. A test is just a function whose name starts with `test_`, and a check is just a plain `assert` statement — pytest rewrites the assertion so that, when it fails, you see the actual values that were compared instead of a bare `AssertionError`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>uv add --dev pytest</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>def test_<i>name</i>(): assert <i>expression</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>with pytest.raises(<i>ExcType</i>, match=<i>regex</i>): <i>...</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>assert <i>actual</i> == pytest.approx(<i>expected</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>uv run pytest [-v] [-x] [-k <i>expr</i>] [<i>path</i>[::<i>test</i>]]</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Adds pytest to the project's `dev` dependency group in `pyproject.toml` (it is not shipped to users of your package).
2. A test function. No base class, no `self.assertEqual` — any expression that must be truthy.
3. Passes only if the block raises `ExcType` (or a subclass); `match` is searched with `re.search` against `str(exc)`.
4. Compares floats (or lists/dicts of floats) with a tolerance — default relative `1e-6`.
5. Runs tests. `-v` verbose (one line per test), `-x` stop at first failure, `-k` select tests by name expression.

---

## Explanation

**Discovery.** When you run `pytest` with no arguments it starts from `testpaths` (if configured) or the current directory and collects:

1. files named `test_*.py` or `*_test.py`,
2. inside them, functions named `test_*` at module level,
3. and methods named `test_*` inside classes named `Test*` (with no `__init__`).

**Assertion rewriting.** pytest rewrites `assert` statements in test modules at import time, so a failure reports the evaluated sub-expressions and a diff for strings, lists and dicts.

A typical layout for a small project created with `uv init`:

```text
demo/
├── pyproject.toml
├── calc.py
└── tests/
    └── test_calc.py
```

Tell pytest where the tests are and that the project root should be importable:

```toml
# pyproject.toml
[tool.pytest.ini_options]
pythonpath = ["."]
testpaths = ["tests"]
```

---

## Examples

### 1. A first test file

```python
# calc.py
def add(a: float, b: float) -> float:
    return a + b


def mean(values: list[float]) -> float:
    if not values:
        raise ValueError("mean() of empty list")
    return sum(values) / len(values)


def slugify(title: str) -> str:
    return "-".join(title.lower().split())
```

```python
# tests/test_calc.py
import pytest

from calc import add, mean, slugify


def test_add():
    assert add(2, 3) == 5


def test_mean():
    assert mean([1, 2, 3, 4]) == 2.5


def test_mean_empty_raises():
    with pytest.raises(ValueError, match="empty"):
        mean([])


def test_float_sum():
    assert add(0.1, 0.2) == pytest.approx(0.3)   # 0.30000000000000004 is "close enough"


def test_slugify():
    assert slugify("Hello  Big World") == "hello-big-world"
```

Output:

```text
$ uv run pytest
============================= test session starts ==============================
platform darwin -- Python 3.12.13, pytest-9.2.0, pluggy-1.7.0
rootdir: ~/demo
configfile: pyproject.toml
testpaths: tests
collected 5 items

tests/test_calc.py .....                                                 [100%]

============================== 5 passed in 0.09s ===============================
```

Each `.` is one passing test. Without `pytest.approx`, `test_float_sum` would fail because `0.1 + 0.2 != 0.3` in binary floating point.

### 2. Reading a failure

Plain `assert` is enough — pytest shows both sides and a diff.

```python
# tests/test_fail.py
from calc import slugify


def test_slugify_punctuation():
    assert slugify("Hello, World!") == "hello-world"


def test_config_dict():
    expected = {"host": "localhost", "port": 8080, "debug": False}
    actual = {"host": "localhost", "port": 8000, "debug": False}
    assert actual == expected
```

Output:

```text
$ uv run pytest tests/test_fail.py
...
=================================== FAILURES ===================================
___________________________ test_slugify_punctuation ___________________________

    def test_slugify_punctuation():
>       assert slugify("Hello, World!") == "hello-world"
E       AssertionError: assert 'hello,-world!' == 'hello-world'
E
E         - hello-world
E         + hello,-world!
E         ?      +      +

tests/test_fail.py:5: AssertionError
_______________________________ test_config_dict _______________________________

    def test_config_dict():
        expected = {"host": "localhost", "port": 8080, "debug": False}
        actual = {"host": "localhost", "port": 8000, "debug": False}
>       assert actual == expected
E       AssertionError: assert {'host': 'loc...debug': False} == {'host': 'loc...debug': False}
E
E         Omitting 2 identical items, use -vv to show
E         Differing items:
E         {'port': 8000} != {'port': 8080}
E         Use -v to get more diff

tests/test_fail.py:11: AssertionError
=========================== short test summary info ============================
FAILED tests/test_fail.py::test_slugify_punctuation - AssertionError: assert ...
FAILED tests/test_fail.py::test_config_dict - AssertionError: assert {'host':...
============================== 2 failed in 0.02s ===============================
```

The `-` line is the expected value, `+` is what you got, and `?` marks the differing characters.

### 3. Selecting tests: `-v`, `-k`, `-x`

```text
$ uv run pytest -v -k "mean and not empty"
...
collecting ... collected 5 items / 4 deselected / 1 selected

tests/test_calc.py::test_mean PASSED                                     [100%]

======================= 1 passed, 4 deselected in 0.10s ========================

$ uv run pytest -x -q tests/test_fail.py
...
tests/test_fail.py:5: AssertionError
=========================== short test summary info ============================
FAILED tests/test_fail.py::test_slugify_punctuation - AssertionError: assert ...
!!!!!!!!!!!!!!!!!!!!!!!!!! stopping after 1 failures !!!!!!!!!!!!!!!!!!!!!!!!!!!
1 failed in 0.08s
```

`-k` matches substrings of test names (and supports `and`, `or`, `not`). You can also target one test directly: `uv run pytest tests/test_calc.py::test_mean`.

---

## Notes / Pitfalls

- **Name it right or it won't run.** A file called `calc_tests.py` or a function called `check_add` is silently ignored. `collected 0 items` usually means a naming problem.
- **`pytest.raises` fails when nothing is raised:** you get `Failed: DID NOT RAISE <class 'ValueError'>`. Keep only the one call that should raise inside the `with` block.
- **Never compare floats with `==`.** Use `pytest.approx` (or `math.isclose` in non-test code).
- **`assert` with parentheses is a trap:** `assert (x == 1, "msg")` asserts a non-empty tuple and always passes. Write `assert x == 1, "msg"`.
- **Import errors at collection** (`ModuleNotFoundError: No module named 'calc'`) mean the project root isn't on `sys.path` — set `pythonpath` as above, or use a `src/` layout with an installed package.
- Other useful flags: `-q` quieter, `--lf` rerun last failures, `-s` don't capture `print` output, `--pdb` drop into the debugger on failure.

---

## See also

- [Fixtures](./02-fixtures) — sharing setup and teardown between tests
- [Parametrize and marks](./03-parametrize-and-marks) — one test, many inputs
- [Exceptions: try / except / else / finally](../errors/01-exceptions-try-except-else-finally) — what `pytest.raises` is checking for
- [Projects with uv](../modules/02-projects-with-uv-and-virtual-environments) — dependency groups and `uv run`

Next: [Fixtures](./02-fixtures)
