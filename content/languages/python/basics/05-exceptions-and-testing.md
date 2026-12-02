---
title: "Exceptions & Testing (pytest)"
date: 2026-12-02
description: "Handling and raising typed exceptions with try/except/else/finally, and writing clean parametrized unit tests and fixtures with pytest."
tags: [python, basics, testing, pytest]
lang: python
topic: basics
---

# Exceptions & Testing (`pytest`)

## 1. `try / except / else / finally` & Custom Exceptions

Always catch **specific** exception types (never bare `except:`), and chain root causes with `raise ... from err`:

```python
class ConfigError(Exception):
    pass

def parse_port(raw: str) -> int:
    try:
        port = int(raw)
    except ValueError as err:
        raise ConfigError(f"invalid port: {raw!r}") from err
    if not (1 <= port <= 65535):
        raise ConfigError(f"port out of range: {port}")
    return port
```

---

## 2. Unit Testing with `pytest`

Install once per project (`uv add --dev pytest`) and put tests in `tests/test_*.py`:

```python
import pytest

def add(a: int, b: int) -> int:
    return a + b

@pytest.mark.parametrize("a, b, expected", [
    (2, 3, 5),
    (0, 7, 7),
    (-4, -6, -10),
])
def test_add(a, b, expected):
    assert add(a, b) == expected

def test_parse_port_rejects_bad_input():
    with pytest.raises(ConfigError, match="invalid port"):
        parse_port("abc")
```

### Fixtures (`tmp_path` is built-in!)

```python
def test_write_file(tmp_path):
    out = tmp_path / "data.txt"
    out.write_text("hello")
    assert out.read_text() == "hello"
```

Run tests:

```bash
uv run pytest -v                 # verbose
uv run pytest -k "parse_port"    # filter by name
uv run pytest -x                 # stop on first failure
```
