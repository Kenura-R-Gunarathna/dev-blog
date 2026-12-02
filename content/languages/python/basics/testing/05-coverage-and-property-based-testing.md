---
title: "Coverage and property-based testing"
date: 2026-12-02
description: "Measuring which lines your tests run with pytest-cov, letting Hypothesis generate test inputs, running examples in docstrings with doctest, and how unittest compares."
tags: [python, basics, testing]
lang: python
topic: fundamentals
---

# Coverage and property-based testing

Once you have tests, two questions follow: *which code do they actually exercise?* and *did I think of the nasty inputs?* **Coverage** (`pytest-cov`) answers the first by recording every line executed during the test run. **Property-based testing** (`hypothesis`) attacks the second: instead of hand-picking examples, you state a rule that must hold for *all* inputs and let the library hunt for a counter-example.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>uv add --dev pytest-cov hypothesis</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>uv run pytest --cov=<i>package</i> --cov-report=term-missing</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@given(<i>st.text()</i>, <i>st.integers(min_value=1)</i>)<br>def test_<i>prop</i>(<i>s</i>, <i>n</i>): assert <i>...</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>&gt;&gt;&gt; <i>expression</i><br><i>expected output</i></code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>uv run pytest --doctest-modules</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Install both as dev-only dependencies.
2. Measure coverage of `package` (a module or package name, or a path) and list the line numbers that never ran.
3. A Hypothesis test: each argument is drawn from a **strategy** (`st`). The test runs ~100 times with different values.
4. A doctest: an interactive session pasted into a docstring.
5. Collect doctests from every module as extra test cases.

---

## Explanation

**Coverage** answers "was this line executed by any test?" — not "is this line correct?". 100% coverage with weak assertions proves little, but a line with 0% coverage is definitely untested. Use the `Missing` column to find forgotten branches (error paths are the usual suspects). Add `--cov-branch` to also check that both sides of every `if` were taken.

**Hypothesis** works in three steps:

1. Generate random inputs from the strategies, biased toward edge cases (empty strings, `0`, `-1`, huge numbers, unicode).
2. When an assertion fails, **shrink** the input to the smallest example that still fails.
3. Remember failing examples in a local `.hypothesis/` database and retry them first on the next run.

Good properties to test: **round-trips** (`decode(encode(x)) == x`), **invariants** (sorting keeps the same elements), **comparing to a simpler reference implementation**, and "never crashes".

---

## Examples

### 1. Finding untested lines with `pytest-cov`

```python
# textutil.py
def chunk(items: list, size: int) -> list[list]:
    """Split items into lists of at most `size` elements.

    >>> chunk([1, 2, 3, 4, 5], 2)
    [[1, 2], [3, 4], [5]]
    >>> chunk([], 3)
    []
    """
    if size <= 0:
        raise ValueError("size must be positive")
    return [items[i : i + size] for i in range(0, len(items), size)]


def run_length(s: str) -> list[tuple[str, int]]:
    out: list[tuple[str, int]] = []
    for ch in s:
        if out and out[-1][0] == ch:
            out[-1] = (ch, out[-1][1] + 1)
        else:
            out.append((ch, 1))
    return out


def unrun(pairs: list[tuple[str, int]]) -> str:
    return "".join(ch * n for ch, n in pairs)
```

```python
# tests/test_textutil.py
from textutil import chunk, run_length


def test_chunk():
    assert chunk([1, 2, 3], 2) == [[1, 2], [3]]


def test_run_length():
    assert run_length("aaab") == [("a", 3), ("b", 1)]
```

Output:

```text
$ uv run pytest --cov=textutil --cov-report=term-missing -q
..                                                                       [100%]
================================ tests coverage ================================
______________ coverage: platform darwin, python 3.12.13-final-0 _______________

Name          Stmts   Miss  Cover   Missing
-------------------------------------------
textutil.py      13      2    85%   10, 25
-------------------------------------------
TOTAL            13      2    85%
2 passed in 0.03s
```

Line 10 (the `ValueError` branch) and line 25 (`unrun`) never ran. Use `--cov-report=html` for a browsable report in `htmlcov/`, and `--cov-fail-under=90` to fail CI below a threshold.

### 2. Property-based tests with Hypothesis

```python
# tests/test_props.py
from hypothesis import given
from hypothesis import strategies as st

from textutil import chunk, run_length, unrun


@given(st.text())
def test_run_length_roundtrip(s):
    assert unrun(run_length(s)) == s


@given(st.lists(st.integers()), st.integers(min_value=1, max_value=10))
def test_chunk_preserves_items(items, size):
    chunks = chunk(items, size)
    assert [x for c in chunks for x in c] == items
    assert all(1 <= len(c) <= size for c in chunks)


@given(st.lists(st.floats(allow_nan=False)))
def test_mean_is_between_min_and_max(xs):
    m = sum(xs) / len(xs)
    assert min(xs) <= m <= max(xs)
```

Output:

```text
$ uv run pytest tests/test_props.py -q
..F                                                                      [100%]
...
xs = []

    @given(st.lists(st.floats(allow_nan=False)))
    def test_mean_is_between_min_and_max(xs):
>       m = sum(xs) / len(xs)
            ^^^^^^^^^^^^^^^^^
E       ZeroDivisionError: division by zero
E       Failing test case: test_mean_is_between_min_and_max(
E           xs=[],
E       )
```

The two round-trip/invariant properties held for hundreds of generated inputs. The third was "obviously true" but Hypothesis immediately tried the empty list. Fix the strategy with `min_size=1` and run again:

```text
$ uv run pytest tests/test_props.py -q
...
xs = [6.631497366565602e+16, 6.631497366565602e+16, 6.631497366565602e+16]

    @given(st.lists(st.floats(allow_nan=False), min_size=1))
    def test_mean_is_between_min_and_max(xs):
        m = sum(xs) / len(xs)
>       assert min(xs) <= m <= max(xs)
E       assert 6.6314973665656024e+16 <= 6.631497366565602e+16
```

Floating-point rounding makes the mean of three identical floats slightly *larger* than each of them. (The exact numbers Hypothesis finds will differ between runs.) This is the kind of bug example-based tests almost never catch.

### 3. Doctests: examples that are also tests

The `>>>` lines in `chunk`'s docstring above are executable. Run them on their own or as part of pytest:

```text
$ uv run python -m doctest textutil.py        # silent on success

$ uv run pytest --doctest-modules textutil.py -v
...
textutil.py::textutil.chunk PASSED                                       [100%]
============================== 1 passed in 0.01s ===============================
```

Doctests keep documentation honest, but they compare printed `repr` text exactly — keep them short and use real test files for anything involving setup, floats or dict-heavy output.

### 4. `unittest` for contrast

The standard library's `unittest` is xUnit-style: tests are methods on a `TestCase` subclass and checks are `self.assert*` methods.

```python
import unittest


def mean(values: list[float]) -> float:
    if not values:
        raise ValueError("mean() of empty list")
    return sum(values) / len(values)


class TestMean(unittest.TestCase):
    def setUp(self):                  # runs before every test method
        self.data = [1.0, 2.0, 3.0, 4.0]

    def test_mean(self):
        self.assertEqual(mean(self.data), 2.5)

    def test_empty(self):
        with self.assertRaises(ValueError):
            mean([])

    def test_close(self):
        self.assertAlmostEqual(mean([0.1, 0.2]), 0.15)


if __name__ == "__main__":
    unittest.main(verbosity=2)
```

Output:

```text
test_close (__main__.TestMean.test_close) ... ok
test_empty (__main__.TestMean.test_empty) ... ok
test_mean (__main__.TestMean.test_mean) ... ok

----------------------------------------------------------------------
Ran 3 tests in 0.000s

OK
```

pytest runs `unittest.TestCase` classes unchanged, so you can migrate gradually. For new code, plain functions + `assert` + fixtures are shorter.

---

## Notes / Pitfalls

- **Don't chase 100%.** Aim for high coverage of logic; trivial `__repr__`s and `if __name__ == "__main__":` blocks can be excluded with `# pragma: no cover`.
- **Coverage must start before your code is imported.** Use `pytest --cov`, not a manual `import coverage` halfway through a test.
- **Hypothesis tests are slower** than single examples (~100 runs each). Tune with `@settings(max_examples=...)`, and don't use function-scoped pytest fixtures with `@given` — they are not reset between generated examples (Hypothesis raises a health-check error).
- **Commit or ignore `.hypothesis/`?** Ignore it (add to `.gitignore`); pin important counter-examples with `@example(...)` instead.
- **Doctest output must match exactly**, including whitespace and `repr` formatting; dict and set ordering can make doctests flaky.

---

## See also

- [pytest basics](./01-pytest-basics) — running and selecting tests
- [Parametrize and marks](./03-parametrize-and-marks) — hand-written example tables
- [Lists](../collections/01-lists) — the slicing used by `chunk`
- [Projects with uv](../modules/02-projects-with-uv-and-virtual-environments) — dev dependency groups

Next: [Modules, packages and imports](../modules/01-modules-packages-and-imports)
