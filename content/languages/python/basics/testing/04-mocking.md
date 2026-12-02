---
title: "Mocking"
date: 2026-12-02
description: "Replacing real dependencies in tests with unittest.mock: Mock and MagicMock, patch, side_effect, autospec, where to patch, and pytest-mock's mocker fixture."
tags: [python, basics, testing]
lang: python
topic: fundamentals
---

# Mocking

A **mock** is a stand-in object that records how it was called and returns whatever you tell it to. You use mocks to cut a test off from slow or unpredictable things — the network, the clock, a payment API — and to check that your code *talked to* a dependency correctly. Python ships this in the standard library as `unittest.mock`; the `pytest-mock` plugin wraps it in a fixture.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>m = MagicMock(); m.<i>attr</i>.return_value = <i>value</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>m.side_effect = <i>exception</i> | <i>iterable</i> | <i>function</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>with patch("<i>module.name</i>", return_value=<i>...</i>, autospec=True) as <i>mock</i>: <i>...</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>m.assert_called_once_with(<i>*args</i>, <i>**kwargs</i>)</code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>def test_x(mocker): mocker.patch("<i>module.name</i>", <i>...</i>)</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. A mock where every attribute and call returns another mock, unless you configure `return_value`.
2. Instead of returning: raise an exception, return successive items from an iterable, or call a function with the same arguments.
3. Temporarily replace `name` inside `module` with a mock; restored when the block ends. Also usable as a decorator.
4. Assert on recorded calls. Also `assert_called_with`, `assert_not_called`, `call_count`, `call_args`, `call_args_list`.
5. `pytest-mock` (`uv add --dev pytest-mock`): same API, automatically undone after the test — no `with` or decorator stacking.

---

## Explanation

- **`Mock` vs `MagicMock`:** `MagicMock` also supports magic methods (`len(m)`, `m[0]`, `with m:`, iteration). Use `MagicMock` unless you have a reason not to.
- **Where to patch:** `patch` replaces a *name in a namespace*. Patch the name where it is **looked up**, not where it is defined. If `report.py` does `from weather import describe`, then `report` has its own reference called `report.describe` — that is what you patch.
- **`autospec=True`** builds the mock from the real object's signature, so calling it with the wrong arguments, or using an attribute that doesn't exist, fails just like the real thing would.

---

## Examples

### 1. Configuring and inspecting a `MagicMock`

```python
from unittest.mock import MagicMock

sender = MagicMock()
sender.send.return_value = True

ok = sender.send("ada@example.com", subject="Hi")
print(ok)
print(sender.send.call_count)
print(sender.send.call_args)
sender.send.assert_called_once_with("ada@example.com", subject="Hi")

# side_effect: raise, or return values in sequence
sender.retry.side_effect = [ConnectionError("down"), "sent"]
try:
    sender.retry()
except ConnectionError as e:
    print("first call:", e)
print("second call:", sender.retry())

print(sender.method_calls)
```

Output:

```text
True
1
call('ada@example.com', subject='Hi')
first call: down
second call: sent
[call.send('ada@example.com', subject='Hi'), call.retry(), call.retry()]
```

A failed assertion reads like this — `sender.send.assert_called_with("bob@example.com")` raises:

```text
AssertionError: expected call not found.
Expected: send('bob@example.com')
  Actual: send('ada@example.com', subject='Hi')
```

### 2. `patch` and *where* to patch

```python
# weather.py
import json
from urllib.request import urlopen


def fetch_json(url: str) -> dict:
    with urlopen(url) as resp:            # real network call
        return json.load(resp)


def describe(city: str) -> str:
    data = fetch_json(f"https://api.example.com/weather?city={city}")
    return f"{city}: {data['temp_c']:.0f}°C, {data['sky']}"
```

```python
# report.py
from weather import describe              # report now holds its own reference


def daily_report(cities: list[str]) -> str:
    return "\n".join(describe(c) for c in cities)
```

```python
# tests/test_mock.py
from unittest.mock import patch

import report
import weather


def test_describe_with_patch():
    fake = {"temp_c": 21.4, "sky": "sunny"}
    with patch("weather.fetch_json", return_value=fake) as mock_fetch:
        assert weather.describe("Colombo") == "Colombo: 21°C, sunny"
    mock_fetch.assert_called_once_with("https://api.example.com/weather?city=Colombo")


@patch("report.describe")                 # patched where report looks it up
def test_daily_report(mock_describe):
    mock_describe.side_effect = lambda c: f"{c}: ok"
    assert report.daily_report(["A", "B"]) == "A: ok\nB: ok"
    assert mock_describe.call_count == 2


def test_wrong_target():
    with patch("weather.describe", return_value="patched"):   # report never sees this
        assert report.daily_report(["A"]) == "patched"
```

Output:

```text
$ uv run pytest tests/test_mock.py -q --tb=line
..F                                                                      [100%]
=================================== FAILURES ===================================
E   socket.gaierror: [Errno 8] nodename nor servname provided, or not known

During handling of the above exception, another exception occurred:
E   urllib.error.URLError: <urlopen error [Errno 8] nodename nor servname provided, or not known>
.../urllib/request.py:1347: urllib.error.URLError: <urlopen error [Errno 8] nodename nor servname provided, or not known>
=========================== short test summary info ============================
FAILED tests/test_mock.py::test_wrong_target - urllib.error.URLError: <url...
1 failed, 2 passed in 0.12s
```

`test_wrong_target` patched `weather.describe`, but `report.daily_report` still called its own `report.describe` → the real function → a real network request.

### 3. `autospec` catches wrong calls

```python
from unittest.mock import patch

import weather


def test_autospec_catches_typos():
    with patch("weather.fetch_json", autospec=True) as mock_fetch:
        mock_fetch.return_value = {"temp_c": 30, "sky": "rain"}
        weather.describe("Kandy")
        mock_fetch("a", "b")          # fetch_json takes one argument
```

```text
$ uv run pytest tests/test_spec.py -q --tb=short
...
E   TypeError: too many positional arguments
=========================== short test summary info ============================
FAILED tests/test_spec.py::test_autospec_catches_typos - TypeError: too ma...
```

Without `autospec`, a plain `MagicMock` would happily accept `mock_fetch("a", "b")` — or `mock.fetch_jsn(...)` with a typo — and the test would pass while testing nothing.

### 4. The `mocker` fixture (`pytest-mock`)

```python
import pytest

import weather


def test_describe_with_mocker(mocker):
    mock_fetch = mocker.patch("weather.fetch_json", return_value={"temp_c": 18.6, "sky": "fog"})
    assert weather.describe("Nuwara Eliya") == "Nuwara Eliya: 19°C, fog"
    mock_fetch.assert_called_once()


def test_side_effect_exception(mocker):
    mocker.patch("weather.fetch_json", side_effect=TimeoutError("slow API"))
    with pytest.raises(TimeoutError, match="slow API"):
        weather.describe("Galle")


def test_spy(mocker):
    spy = mocker.spy(weather, "describe")          # wraps the real function
    mocker.patch("weather.fetch_json", return_value={"temp_c": 25, "sky": "clear"})
    weather.describe("Jaffna")
    assert spy.spy_return == "Jaffna: 25°C, clear"
```

```text
$ uv run pytest tests/test_mocker.py -q
...                                                                      [100%]
3 passed in 0.03s
```

---

## Notes / Pitfalls

- **Mock at the boundary, not everywhere.** Mock the HTTP call, not the five internal helpers between it and your function — over-mocked tests pass even when the real code is broken.
- **Misspelled assertions:** mock guards common slips — `m.called_once_with()` and names starting with `assret`/`asert` raise `AttributeError` (the `called_*` check is <span class="std-badge">since 3.12</span>). But a typo in a *method name of your dependency* (`m.sned(...)`) is silently accepted. Prefer `autospec`.
- **`return_value` vs `side_effect`:** if both are set, `side_effect` wins (unless the function returns `mock.DEFAULT`).
- **Patching objects instead of strings:** `patch.object(weather, "fetch_json")` avoids typos in the dotted path.
- **Async code:** `AsyncMock` (and `MagicMock` auto-detecting async functions under `autospec`) returns awaitables.
- For env vars and simple attribute swaps, pytest's `monkeypatch` fixture is often enough.

---

## See also

- [Fixtures](./02-fixtures) — `monkeypatch` for simpler replacements
- [Modules, packages and imports](../modules/01-modules-packages-and-imports) — why `from x import y` creates a second name to patch
- [Exceptions: try / except / else / finally](../errors/01-exceptions-try-except-else-finally) — what `side_effect=Exception(...)` simulates
- [Closures and decorators](../functions/04-closures-and-decorators) — how `@patch` works as a decorator

Next: [Coverage and property-based testing](./05-coverage-and-property-based-testing)
