---
title: "Bool, None and truthiness"
date: 2026-12-02
description: "What counts as true or false in Python, how to test for None correctly, why bool is a subclass of int, and how any() and all() work."
tags: [python, basics, truthiness]
lang: python
topic: fundamentals
---

# Bool, `None` and truthiness

Python has a `bool` type with exactly two values, `True` and `False`, but **every** object can be used in a condition. The rule is simple: empty and zero things are **falsy**, everything else is **truthy**. `None` is a separate singleton meaning "no value", and it should always be tested with `is None`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>if <i>obj</i>: ... &nbsp;&nbsp; bool(<i>obj</i>)</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>if <i>obj</i> is None: ... &nbsp;&nbsp; if <i>obj</i> is not None: ...</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>any(<i>iterable</i>) &nbsp;&nbsp; all(<i>iterable</i>)</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>a</i> if <i>condition</i> else <i>b</i></code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **(1)** A condition calls `bool()` on the object implicitly.
- **(2)** `None` is a singleton, so identity (`is`) is both correct and fastest.
- **(3)** `any` is `True` if **at least one** item is truthy; `all` is `True` if **every** item is truthy. Both short-circuit.
- **(4)** The conditional expression picks one of two values.

---

## Explanation

**Falsy values** — everything else is truthy:

| Category | Falsy values |
|---|---|
| Constants | `False`, `None` |
| Zero numbers | `0`, `0.0`, `0j`, `Decimal(0)`, `Fraction(0, 1)` |
| Empty sequences / collections | `""`, `b""`, `[]`, `()`, `{}`, `set()`, `range(0)` |
| Custom objects | anything whose `__bool__()` returns `False` or whose `__len__()` returns `0` |

Notice that `"0"`, `"False"`, `" "`, `[0]` and `[None]` are all **truthy** — they are non-empty.

**`bool` is a subclass of `int`:** `True == 1` and `False == 0`, so you can sum booleans to count matches. This also means `True` can sneak in where an `int` is expected.

**`None`** is the return value of functions that don't `return` anything, and the conventional "missing" marker. Use `is None` rather than `== None`, because a class can override `==` and because linters (Ruff `E711`) flag `== None`.

---

## Examples

### 1. Truthiness of common values

```python
values = [0, 1, -1, 0.0, "", "0", " ", [], [0], {}, None, (), (None,)]
for v in values:
    print(f"{v!r:>8} -> {bool(v)}")
```

Output:

```text
       0 -> False
       1 -> True
      -1 -> True
     0.0 -> False
      '' -> False
     '0' -> True
     ' ' -> True
      [] -> False
     [0] -> True
      {} -> False
    None -> False
      () -> False
 (None,) -> True
```

### 2. Idiomatic emptiness checks

```python
def describe(items: list[str]) -> str:
    if not items:                      # not len(items) == 0
        return "nothing"
    return ", ".join(items)


print(describe([]))
print(describe(["tea", "cake"]))

name = "   "
print(bool(name), bool(name.strip()))  # whitespace-only string is truthy
```

Output:

```text
nothing
tea, cake
True False
```

### 3. `is None` vs falsy

When `0` or `""` are valid values, a plain truthiness test gives the wrong answer.

```python
def set_volume(level: int | None = None) -> str:
    if not level:                      # BUG: treats 0 like "not given"
        buggy = "default"
    else:
        buggy = str(level)
    fixed = "default" if level is None else str(level)
    return f"buggy={buggy} fixed={fixed}"


print(set_volume())
print(set_volume(0))
print(set_volume(7))
print(print("side effect") is None)    # functions without return give None
```

Output:

```text
buggy=default fixed=default
buggy=default fixed=0
buggy=7 fixed=7
side effect
True
```

### 4. `bool` is an `int`

```python
print(isinstance(True, int), True == 1, True + True)
scores = [72, 45, 90, 38, 66]
passed = sum(s >= 50 for s in scores)
print(f"{passed} of {len(scores)} passed")
print({1: "one", True: "yes"})          # 1 and True are the same key
```

Output:

```text
True True 2
3 of 5 passed
{1: 'yes'}
```

### 5. `any` and `all`

```python
nums = [3, 8, 12, 5]
print(any(n > 10 for n in nums), all(n > 0 for n in nums))
print(any([]), all([]))                  # empty: any -> False, all -> True

fields = {"user": "ada", "email": "", "role": "admin"}
missing = [k for k, v in fields.items() if not v]
print(all(fields.values()), missing)
```

Output:

```text
True True
False True
False ['email']
```

`all([])` is `True` ("vacuous truth") — guard against empty input if that matters.

---

## Notes / Pitfalls

- **`bool("False")` is `True`.** Parse text flags explicitly: `s.strip().lower() in {"1", "true", "yes"}`.
- **Don't compare to `True`:** `if flag == True:` is redundant and Ruff (`E712`) flags it; write `if flag:`.
- **NumPy arrays and pandas objects** raise `ValueError: The truth value of an array ... is ambiguous` — use `.any()`, `.all()` or `len()`.
- **`x or default` replaces all falsy values**, not just `None` (see [operators](../program-structure/05-operators)).
- **Custom classes are truthy by default** unless they define `__bool__` or `__len__`.

---

## See also

- [Operators](../program-structure/05-operators) — `and`/`or` return operands
- [Type hints](./04-type-hints) — `int | None` for optional values
- [Numbers: int, float, Decimal](./02-numbers-int-float-decimal)

## Official reference

- [Truth value testing](https://docs.python.org/3/library/stdtypes.html#truth-value-testing)
- [`any()`](https://docs.python.org/3/library/functions.html#any) · [`all()`](https://docs.python.org/3/library/functions.html#all)
- [The `None` object](https://docs.python.org/3/library/constants.html#None)

Next: [Type hints](./04-type-hints)
