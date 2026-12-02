---
title: "Numbers: int, float, Decimal"
date: 2026-12-02
description: "Arbitrary-precision int, binary float pitfalls, banker's rounding, math.isclose, decimal.Decimal, fractions.Fraction and safe int()/float() conversions."
tags: [python, basics, numbers]
lang: python
topic: fundamentals
---

# Numbers: `int`, `float`, `Decimal`

Python's built-in `int` has **unlimited precision**, and `float` is a 64-bit IEEE 754 double — fast but binary, so `0.1` cannot be stored exactly. When you need exact decimal arithmetic (money) use `decimal.Decimal`; for exact ratios use `fractions.Fraction`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>42 &nbsp; -7 &nbsp; 1_000_000 &nbsp; 0b1010 &nbsp; 0o17 &nbsp; 0xFF</code>
    <span class="syntax-num">(1) int literals</span>
  </div>
  <div class="syntax-row">
    <code>3.14 &nbsp; 1e-9 &nbsp; 2.5E3 &nbsp; float("inf") &nbsp; float("nan")</code>
    <span class="syntax-num">(2) float literals</span>
  </div>
  <div class="syntax-row">
    <code>int(<i>x</i>) &nbsp; int(<i>s</i>, <i>base</i>) &nbsp; float(<i>x</i>) &nbsp; round(<i>x</i>, <i>ndigits</i>)</code>
    <span class="syntax-num">(3) conversions</span>
  </div>
  <div class="syntax-row">
    <code>Decimal("<i>0.10</i>") &nbsp; Fraction(<i>1</i>, <i>3</i>)</code>
    <span class="syntax-num">(4) exact types</span>
  </div>
</div>

- **(1)** Underscores group digits for readability; prefixes give binary, octal and hex.
- **(2)** `inf` and `nan` are valid floats. There is also `complex` (`3 + 4j`).
- **(3)** `int()` **truncates toward zero**; `int(s, base)` parses text in any base 2–36; `round()` uses round-half-to-even.
- **(4)** `Decimal` stores base-10 digits exactly; `Fraction` stores an exact numerator/denominator.

---

## Explanation

**`int` never overflows** — it grows as needed, so `2 ** 200` just works. (For safety, converting a huge `int` to/from `str` is capped at 4300 digits by default; see `sys.set_int_max_str_digits`.)

**`float` is binary.** Values like `0.1`, `0.2` and `0.3` are stored as the nearest binary fraction, so tiny errors appear in arithmetic. Never compare floats with `==` after calculation; use `math.isclose()`.

**Mixed arithmetic** promotes along `int → float → complex`. `Decimal` and `float` refuse to mix (`TypeError`), which protects you from accidentally re-introducing binary error.

**Rounding:** `round()` uses **banker's rounding** — halves go to the nearest **even** digit — to avoid statistical bias. Combined with binary floats, `round(2.675, 2)` gives `2.67` because `2.675` is actually stored as `2.67499999...`.

---

## Examples

### 1. Arbitrary-precision integers

```python
print(2 ** 100)
print(10 ** 20 + 1)
print(1_000_000 * 3)
print(0b1010, 0o17, 0xFF)
print((255).bit_length(), (-17).bit_length())
print(int("ff", 16), int("101", 2), int("  42  "))
```

Output:

```text
1267650600228229401496703205376
100000000000000000001
3000000
10 15 255
8 5
255 5 42
```

### 2. Float precision and `math.isclose`

```python
import math

print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
print(math.isclose(0.1 + 0.2, 0.3))
print(math.isclose(1e-10, 0.0), math.isclose(1e-10, 0.0, abs_tol=1e-9))
print(sum([0.1] * 10), math.fsum([0.1] * 10))  # sum() is compensated (3.12+)
print(f"{0.1:.20f}")
print(float("inf") > 1e308, math.isnan(float("nan")), float("nan") == float("nan"))
```

Output:

```text
0.30000000000000004
False
True
False True
1.0 1.0
0.10000000000000000555
True True False
```

Since 3.12, `sum()` of floats uses compensated summation, so it matches `math.fsum` here; a plain `total += 0.1` loop still drifts to `0.9999999999999999`. `isclose` uses a **relative** tolerance by default, which is useless near zero — pass `abs_tol` for that case.

### 3. Rounding: banker's rounding, floor, ceil, trunc

```python
import math

print(round(0.5), round(1.5), round(2.5), round(3.5))
print(round(2.675, 2), round(1234.5678, -2))
print(math.floor(-2.5), math.ceil(-2.5), math.trunc(-2.5), int(-2.5))
print(round(7.0), type(round(7.0)).__name__, type(round(7.0, 1)).__name__)
```

Output:

```text
0 2 2 4
2.67 1200.0
-3 -2 -2 -2
7 int float
```

### 4. `Decimal` for money

```python
from decimal import Decimal, ROUND_HALF_UP, getcontext

print(Decimal("0.1") + Decimal("0.2"))
print(Decimal(0.1))                        # built from a float: inherits the error
price = Decimal("19.99")
total = price * 3
print(total)
print(total.quantize(Decimal("0.01")))
print(Decimal("2.675").quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
print(Decimal(1) / Decimal(7))
getcontext().prec = 6
print(Decimal(1) / Decimal(7))
```

Output:

```text
0.3
0.1000000000000000055511151231257827021181583404541015625
59.97
59.97
2.68
0.1428571428571428571428571429
0.142857
```

Always construct `Decimal` from **strings** (or ints), never from floats.

### 5. `Fraction` and failing conversions

```python
from fractions import Fraction
from decimal import Decimal

print(Fraction(1, 3) + Fraction(1, 6))
print(Fraction("0.75"), float(Fraction(3, 8)))
print(float("3.5e2"), int(float("3.9")))
print(Decimal("1.5") + 1)
print(Decimal("1.5") + 1.5)
```

Output:

```text
1/2
3/4 0.375
350.0 3
2.5
Traceback (most recent call last):
  File "example.py", line 8, in <module>
    print(Decimal("1.5") + 1.5)
          ~~~~~~~~~~~~~~~^~~~~
TypeError: unsupported operand type(s) for +: 'decimal.Decimal' and 'float'
```

---

## Notes / Pitfalls

- **`int("3.9")` fails** with `ValueError: invalid literal for int() with base 10: '3.9'`; go through `float()` first — or better, `Decimal` — if you must accept decimals.
- **`/` always returns `float`**, even for `10 / 5`. Use `//` for integer results (see [operators](../program-structure/05-operators)).
- **Don't use floats for money.** Store cents as `int` or use `Decimal` end-to-end, including when reading from JSON/DB.
- **`nan` breaks comparisons:** it is not equal to itself, which also confuses `sorted()` and `max()`.
- **Large float to `int`** is exact but reveals binary noise: `int(1e23)` is `99999999999999991611392`.

---

## See also

- [Bool, None and truthiness](./03-bool-none-and-truthiness) — `bool` is a subclass of `int`
- [`print` and f-strings](../program-structure/02-print-and-f-strings) — formatting numbers for display
- [Operators](../program-structure/05-operators) — `//`, `%` and `**`

## Official reference

- [Numeric types](https://docs.python.org/3/library/stdtypes.html#numeric-types-int-float-complex)
- [Floating-point arithmetic: issues and limitations](https://docs.python.org/3/tutorial/floatingpoint.html)
- [`decimal`](https://docs.python.org/3/library/decimal.html) · [`fractions`](https://docs.python.org/3/library/fractions.html) · [`math`](https://docs.python.org/3/library/math.html)

Next: [Bool, None and truthiness](./03-bool-none-and-truthiness)
