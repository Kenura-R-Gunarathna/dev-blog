---
title: "pytest fixtures"
date: 2026-12-02
description: "Sharing setup and teardown with pytest fixtures: scopes, yield fixtures, conftest.py, and the built-in tmp_path, monkeypatch and capsys fixtures."
tags: [python, basics, testing]
lang: python
topic: fundamentals
---

# pytest fixtures

A **fixture** is a function that prepares something a test needs — a temp directory, a database connection, a fake config — and optionally cleans it up afterwards. Tests ask for a fixture simply by naming it as a parameter; pytest calls the fixture and passes in its result. This is dependency injection by argument name.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>@pytest.fixture<br>def <i>name</i>(): return <i>value</i></code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>@pytest.fixture<br>def <i>name</i>(): <i>setup</i>; yield <i>value</i>; <i>teardown</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>@pytest.fixture(scope="function" | "class" | "module" | "package" | "session")</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>def test_<i>x</i>(<i>fixture_a</i>, <i>fixture_b</i>): <i>...</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

1. A plain fixture: whatever it returns is injected into the test.
2. A **yield fixture**: code before `yield` is setup, code after it is teardown and runs even if the test fails.
3. How long one fixture instance lives. Default is `"function"` — a fresh value for every test.
4. Requesting fixtures. Fixtures can request other fixtures the same way.

---

## Explanation

For each test pytest:

1. Looks at the test's parameter names and finds a fixture for each — in the test module, then in `conftest.py` files from the test's directory up to the root, then in plugins and built-ins.
2. Resolves dependencies (a fixture's own parameters) and creates each fixture once per scope.
3. Runs the test.
4. Tears fixtures down in reverse order when their scope ends.

**`conftest.py`** is a special file pytest loads automatically. Fixtures defined there are available to every test in that directory and below — no import needed (and you should not import from it).

Useful built-in fixtures:

| Fixture | What it gives you |
|---|---|
| `tmp_path` | a fresh `pathlib.Path` directory unique to the test |
| `monkeypatch` | set/delete env vars, attributes and dict items; undone after the test |
| `capsys` | captured `stdout`/`stderr` via `capsys.readouterr()` |
| `caplog` | captured `logging` records |
| `request` | info about the requesting test (used for advanced fixtures) |

---

## Examples

### 1. Yield fixtures, scopes and `conftest.py`

```python
# tests/conftest.py
import pytest


@pytest.fixture(scope="module")
def db():
    print("\n[db] connect")
    conn = {"users": []}          # stand-in for a real connection
    yield conn                    # the test runs here
    print("\n[db] close")


@pytest.fixture
def user(db):                     # a fixture using another fixture
    u = {"name": "ada"}
    db["users"].append(u)
    yield u
    db["users"].remove(u)         # teardown keeps the shared db clean
```

```python
# tests/test_fixtures.py
def test_user_is_stored(db, user):
    assert user in db["users"]


def test_db_is_clean_again(db):
    assert db["users"] == []
```

`--setup-show` prints when each fixture is set up and torn down (`M` = module scope, `F` = function scope):

```text
$ uv run pytest tests/test_fixtures.py --setup-show -q

    SETUP    M db
        SETUP    F user (fixtures used: db)
        tests/test_fixtures.py::test_user_is_stored (fixtures used: db, user) .
        TEARDOWN F user
        tests/test_fixtures.py::test_db_is_clean_again (fixtures used: db) .
    TEARDOWN M db
2 passed in 0.01s
```

`db` is created once for the whole module; `user` is created and removed around the single test that asks for it.

### 2. `tmp_path` for files

```python
def test_write_file(tmp_path):
    p = tmp_path / "notes.txt"
    p.write_text("hello")
    assert p.read_text() == "hello"
    assert len(list(tmp_path.iterdir())) == 1   # the directory starts empty
```

```text
$ uv run pytest -v -k write_file
...
tests/test_fixtures.py::test_write_file PASSED                           [100%]
```

Each test gets its own empty directory, so tests can't see each other's files. pytest keeps the last few runs' directories under the system temp dir for debugging.

### 3. `monkeypatch` and `capsys`

```python
# settings.py
import os


def api_url() -> str:
    host = os.environ.get("API_HOST", "localhost")
    return f"https://{host}/v1"


def greet(name: str) -> None:
    print(f"Hello, {name}!")
```

```python
# tests/test_builtin.py
import settings


def test_api_url_default(monkeypatch):
    monkeypatch.delenv("API_HOST", raising=False)
    assert settings.api_url() == "https://localhost/v1"


def test_api_url_from_env(monkeypatch):
    monkeypatch.setenv("API_HOST", "api.example.com")   # restored after the test
    assert settings.api_url() == "https://api.example.com/v1"


def test_greet_prints(capsys):
    settings.greet("Ada")
    captured = capsys.readouterr()
    assert captured.out == "Hello, Ada!\n"
    assert captured.err == ""
```

```text
$ uv run pytest tests/test_builtin.py -v
...
tests/test_builtin.py::test_api_url_default PASSED                       [ 33%]
tests/test_builtin.py::test_api_url_from_env PASSED                      [ 66%]
tests/test_builtin.py::test_greet_prints PASSED                          [100%]

============================== 3 passed in 0.01s ===============================
```

`monkeypatch.setattr(module, "name", value)` works the same way for replacing functions or constants.

---

## Notes / Pitfalls

- **Don't call fixtures directly.** `db()` inside a test raises an error — always request them as parameters.
- **Scope rules:** a fixture can only depend on fixtures with the same or *wider* scope. A `session` fixture requesting a `function` fixture fails with `ScopeMismatch`.
- **Wide scopes share state.** A `module`/`session` fixture returning a mutable object is shared between tests; mutate it only if you undo the change (as `user` does above), or tests become order-dependent.
- **Teardown after `yield` is skipped if setup fails** before reaching `yield`. Put each resource that needs cleanup in its own fixture.
- `@pytest.fixture(autouse=True)` applies a fixture to every test in scope without naming it — handy for resetting globals, but makes dependencies invisible; use sparingly.
- Run `uv run pytest --fixtures` to list every fixture available, including built-ins.

---

## See also

- [pytest basics](./01-pytest-basics) — discovery and `assert`
- [Parametrize and marks](./03-parametrize-and-marks) — fixtures can be parametrized too
- [Mocking](./04-mocking) — `monkeypatch`'s bigger sibling, `unittest.mock`
- [Context managers](../errors/02-custom-exceptions-and-context-managers) — yield fixtures follow the same setup/`yield`/teardown shape as `@contextmanager`

Next: [Parametrize and marks](./03-parametrize-and-marks)
