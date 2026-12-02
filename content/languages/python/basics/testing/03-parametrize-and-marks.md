---
title: "Parametrize and marks"
date: 2026-12-02
description: "Running one pytest test over many inputs with parametrize and readable ids, and tagging tests with skip, skipif, xfail and custom marks."
tags: [python, basics, testing]
lang: python
topic: fundamentals
---

# Parametrize and marks

Copy-pasting a test five times to check five inputs is noise. `@pytest.mark.parametrize` turns one test function into many test cases, each reported separately. The same `@pytest.mark.*` decorator family also **marks** tests — skip them, expect them to fail, or tag them so you can select groups like "everything except slow tests".

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>@pytest.mark.parametrize("<i>a</i>, <i>b</i>", [(<i>a1</i>, <i>b1</i>), (<i>a2</i>, <i>b2</i>)], ids=<i>...</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>pytest.param(<i>a1</i>, <i>b1</i>, id="<i>name</i>", marks=<i>mark</i>)</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@pytest.mark.skip(reason=<i>...</i>) / @pytest.mark.skipif(<i>cond</i>, reason=<i>...</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>@pytest.mark.xfail(reason=<i>...</i>, strict=False)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>@pytest.mark.<i>custom_name</i> &nbsp;→&nbsp; uv run pytest -m "<i>expr</i>"</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Argument names (a comma-separated string or a tuple of strings) and a list of value tuples. One test case per tuple.
2. Wraps one case to give it a readable id or attach marks to just that case.
3. Skip unconditionally, or only when `cond` is true (e.g. wrong OS or Python version).
4. Expected failure: the test still runs, but failing is reported as `XFAIL` instead of `FAILED`.
5. Your own tag, selected or excluded with `-m`.

---

## Explanation

- Parametrize generates test ids from the values: `test_slugify[Hello World-hello-world]`. Long or unreadable values (objects, big dicts) get ids like `obj0`, so pass `ids=[...]` or use `pytest.param(..., id=...)`.
- Stacking two `parametrize` decorators produces the **cartesian product** of both lists.
- Outcome letters in the summary: `.` passed, `F` failed, `s` skipped, `x` xfailed, `X` xpassed (unexpectedly passed).
- `-rsx` adds the reasons for skips and xfails to the short summary.
- Custom marks should be **registered** in `pyproject.toml`; unknown marks trigger `PytestUnknownMarkWarning` (a typo like `@pytest.mark.slwo` would otherwise silently select nothing).

---

## Examples

### 1. One test, many inputs

```python
import pytest

from calc import slugify    # def slugify(t): return "-".join(t.lower().split())


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("Hello World", "hello-world"),
        ("  padded  ", "padded"),
        ("ALL CAPS", "all-caps"),
    ],
)
def test_slugify(title, expected):
    assert slugify(title) == expected


@pytest.mark.parametrize(
    "n, is_even",
    [
        pytest.param(0, True, id="zero"),
        pytest.param(7, False, id="odd"),
        pytest.param(-4, True, id="negative"),
    ],
)
def test_even(n, is_even):
    assert (n % 2 == 0) is is_even


@pytest.mark.parametrize("x", [1, 2])
@pytest.mark.parametrize("y", [10, 20])
def test_grid(x, y):                 # 2 x 2 = 4 cases
    assert x < y
```

Output:

```text
$ uv run pytest tests/test_param.py -v
...
collecting ... collected 10 items

tests/test_param.py::test_slugify[Hello World-hello-world] PASSED        [ 10%]
tests/test_param.py::test_slugify[  padded  -padded] PASSED              [ 20%]
tests/test_param.py::test_slugify[ALL CAPS-all-caps] PASSED              [ 30%]
tests/test_param.py::test_even[zero] PASSED                              [ 40%]
tests/test_param.py::test_even[odd] PASSED                               [ 50%]
tests/test_param.py::test_even[negative] PASSED                          [ 60%]
tests/test_param.py::test_grid[10-1] PASSED                              [ 70%]
tests/test_param.py::test_grid[10-2] PASSED                              [ 80%]
tests/test_param.py::test_grid[20-1] PASSED                              [ 90%]
tests/test_param.py::test_grid[20-2] PASSED                              [100%]

============================== 10 passed in 0.01s ==============================
```

If one case fails, the others still run and the failing id tells you exactly which input broke. You can rerun a single case with `uv run pytest "tests/test_param.py::test_even[odd]"`.

### 2. `skip`, `skipif`, `xfail` and a custom mark

```python
import sys

import pytest


@pytest.mark.skip(reason="feature not built yet")
def test_export_pdf():
    ...


@pytest.mark.skipif(sys.platform == "win32", reason="POSIX paths only")
def test_posix_path():
    assert "/".join(["usr", "bin"]) == "usr/bin"


@pytest.mark.xfail(reason="float rounding bug #42")
def test_known_bug():
    assert round(2.675, 2) == 2.68     # 2.675 is really 2.67499999... -> 2.67


@pytest.mark.xfail(strict=True, reason="should fail")
def test_unexpectedly_passes():
    assert 1 + 1 == 2                  # passing is now an error


@pytest.mark.slow
def test_big_computation():
    assert sum(range(10_000_000)) == 49999995000000
```

```toml
# pyproject.toml
[tool.pytest.ini_options]
markers = [
    "slow: tests that take more than a second",
]
```

Output:

```text
$ uv run pytest tests/test_marks.py -v -rsx
...
tests/test_marks.py::test_export_pdf SKIPPED (feature not built yet)     [ 20%]
tests/test_marks.py::test_posix_path PASSED                              [ 40%]
tests/test_marks.py::test_known_bug XFAIL (float rounding bug #42)       [ 60%]
tests/test_marks.py::test_unexpectedly_passes FAILED                     [ 80%]
tests/test_marks.py::test_big_computation PASSED                         [100%]

=================================== FAILURES ===================================
___________________________ test_unexpectedly_passes ___________________________
[XPASS(strict)] should fail
=========================== short test summary info ============================
SKIPPED [1] tests/test_marks.py:6: feature not built yet
XFAIL tests/test_marks.py::test_known_bug - float rounding bug #42
============== 1 failed, 2 passed, 1 skipped, 1 xfailed in 0.14s ===============
```

### 3. Selecting by mark with `-m`

```text
$ uv run pytest -m slow -q
.                                                                        [100%]
1 passed, 14 deselected in 0.13s

$ uv run pytest -m "not slow" -q
...
1 failed, 11 passed, 1 skipped, 1 deselected, 1 xfailed in 0.02s
```

A common CI setup runs `-m "not slow"` on every push and the full suite nightly.

---

## Notes / Pitfalls

- **Argument names must match** the test's parameters exactly; a mismatch is a collection error (`function uses no argument 'x'`).
- **Single-argument cases don't need tuples:** `@pytest.mark.parametrize("n", [1, 2, 3])`. But a one-element tuple written `(1)` is just `1` — if you do use tuples, write `(1,)`.
- **Mutable parameter values are shared** between cases created from the same object. Don't mutate them inside the test.
- **Prefer `strict=True` on `xfail`** (or set `xfail_strict = true` in config) so that when the bug is fixed the suite tells you to remove the mark.
- **Skip from inside a test** with `pytest.skip("reason")` when the condition is only known at runtime, and skip a whole module when an optional dependency is missing with `np = pytest.importorskip("numpy")`.
- Add `--strict-markers` (e.g. via `addopts`) to turn unregistered marks into errors.
- Fixtures can be parametrized too: `@pytest.fixture(params=["sqlite", "postgres"])` and read `request.param` inside the fixture.

---

## See also

- [pytest basics](./01-pytest-basics) — running and selecting tests with `-k`
- [Fixtures](./02-fixtures) — setup shared across parametrized cases
- [Coverage and property-based testing](./05-coverage-and-property-based-testing) — let Hypothesis generate the inputs for you
- [Tuples and unpacking](../collections/02-tuples-and-unpacking) — the tuples each case is made of

Next: [Mocking](./04-mocking)
