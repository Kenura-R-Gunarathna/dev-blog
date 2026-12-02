---
title: "Operators"
date: 2026-12-02
description: "Python's arithmetic, comparison, identity, logical, bitwise, membership and walrus operators, and how precedence ties them together."
tags: [python, basics, operators]
lang: python
topic: fundamentals
---

# Operators

Python's operators look familiar from other languages, but several behave differently: `/` always returns a `float`, `//` and `%` round toward **negative infinity**, comparisons **chain**, and `and` / `or` return one of their **operands** rather than a strict `bool`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>+ &nbsp; - &nbsp; * &nbsp; / &nbsp; // &nbsp; % &nbsp; ** &nbsp; @</code>
    <span class="syntax-num">(1) arithmetic</span>
  </div>
  <div class="syntax-row">
    <code>== &nbsp; != &nbsp; &lt; &nbsp; &lt;= &nbsp; &gt; &nbsp; &gt;= &nbsp; is &nbsp; is not &nbsp; in &nbsp; not in</code>
    <span class="syntax-num">(2) comparison</span>
  </div>
  <div class="syntax-row">
    <code>not <i>x</i> &nbsp; <i>x</i> and <i>y</i> &nbsp; <i>x</i> or <i>y</i></code>
    <span class="syntax-num">(3) logical</span>
  </div>
  <div class="syntax-row">
    <code>&amp; &nbsp; | &nbsp; ^ &nbsp; ~ &nbsp; &lt;&lt; &nbsp; &gt;&gt;</code>
    <span class="syntax-num">(4) bitwise</span>
  </div>
  <div class="syntax-row">
    <code>(<i>name</i> := <i>expression</i>)</code>
    <span class="syntax-num">(5) assignment expression <span class="std-badge">since 3.8</span></span>
  </div>
</div>

- **(1)** `/` is true division (always `float`), `//` is floor division, `%` is modulo, `**` is power, `@` is matrix multiplication (used by NumPy).
- **(2)** `==` compares **values**, `is` compares **identity** (same object). `in` tests membership.
- **(3)** Short-circuit: the right side is evaluated only if needed, and the result is the last operand evaluated.
- **(4)** Work on the binary representation of `int`s; `|` and `&` are also set union/intersection and dict merge.
- **(5)** The "walrus" assigns and returns a value inside an expression.

---

## Explanation

Precedence, from **highest** to **lowest** (operators on the same line share a level):

| Level | Operators |
|---|---|
| 1 | `(...)`, indexing, calls, attribute access |
| 2 | `**` (right-associative: `2 ** 3 ** 2` is `2 ** 9`) |
| 3 | unary `+x`, `-x`, `~x` |
| 4 | `*`, `@`, `/`, `//`, `%` |
| 5 | `+`, `-` |
| 6 | `<<`, `>>` |
| 7 | `&` |
| 8 | `^` |
| 9 | `\|` |
| 10 | comparisons, `in`, `not in`, `is`, `is not` |
| 11 | `not` |
| 12 | `and` |
| 13 | `or` |
| 14 | `if`–`else` (conditional expression) |
| 15 | `lambda`, then `:=` |

Note that `**` binds tighter than unary minus on its left: `-2 ** 2` is `-(2 ** 2)`. When in doubt, add parentheses.

---

## Examples

### 1. Division, floor division and modulo with negatives

```python
print(7 / 2, 7 // 2, 7 % 2)
print(-7 // 2, -7 % 2)          # floor rounds toward -infinity
print(7 // -2, 7 % -2)          # result of % has the sign of the divisor
print(divmod(-7, 2))
print(int(-7 / 2))              # truncation toward zero, C-style
print(2 ** 10, 2 ** -1, -2 ** 2, (-2) ** 2)
print(7.5 // 2, 10 / 5)
```

Output:

```text
3.5 3 1
-4 1
-4 -1
(-4, 1)
-3
1024 0.5 -4 4
3.0 2.0
```

The invariant `(a // b) * b + a % b == a` always holds. This makes `%` handy for wrap-around: `(index - 1) % len(items)` never goes negative.

### 2. Comparison chaining and `is` vs `==`

```python
x = 5
print(1 < x < 10)          # same as 1 < x and x < 10
print(1 < x > 3)           # legal, but confusing
a = [1, 2, 3]
b = [1, 2, 3]
c = a
print(a == b, a is b, a is c)
value = None
print(value is None, value is not None)
```

Output:

```text
True
True
True False True
True False
```

Use `is` only for singletons like `None`, `True`/`False` and sentinel objects; use `==` for values.

### 3. `and` / `or` return operands

```python
print(0 or "default")
print("given" or "default")
print([] and "never evaluated")
print(3 and 4)
print(not "", not "x")
name = ""
display = name or "anonymous"
print(display)
```

Output:

```text
default
given
[]
4
True False
anonymous
```

`x or default` is a common idiom, but it also replaces `0`, `""` and `[]`. If those are valid values, write `default if x is None else x`.

### 4. Bitwise operators and flags

```python
READ, WRITE, EXEC = 0b100, 0b010, 0b001
perms = READ | WRITE
print(f"{perms:03b}", bool(perms & WRITE), bool(perms & EXEC))
perms ^= WRITE                  # toggle
print(f"{perms:03b}")
print(1 << 4, 256 >> 2, ~5)     # ~x == -(x + 1)
print({1, 2, 3} & {2, 3, 4}, {1, 2} | {3})
print({"a": 1} | {"b": 2})      # dict merge (3.9+)
```

Output:

```text
110 True False
100
16 64 -6
{2, 3} {1, 2, 3}
{'a': 1, 'b': 2}
```

### 5. Membership and the walrus operator

```python
print("ell" in "hello", 3 not in [1, 2], "k" in {"k": 1})

data = [4, 8, 15, 16, 23, 42]
if (n := len(data)) > 5:
    print(f"long list ({n} items)")

lines = iter(["alpha", "beta", "", "ignored"])
while (line := next(lines)) != "":
    print(line.upper())

squares = [y for x in range(6) if (y := x * x) % 2 == 0]
print(squares)
```

Output:

```text
True True True
long list (6 items)
ALPHA
BETA
[0, 4, 16]
```

`in` on a dict checks **keys**. `:=` must be parenthesised in most contexts and cannot assign to attributes or subscripts.

---

## Notes / Pitfalls

- **No `++` / `--`.** `x++` is a syntax error and `++x` is just `+(+x)`; use `x += 1`.
- **Don't use `is` with numbers or strings.** `a is b` may be `True` for small ints (CPython caches −5…256) and `False` for larger ones; CPython even emits `SyntaxWarning: "is" with 'int' literal`.
- **`not` has lower precedence than `==`:** `not a == b` means `not (a == b)`.
- **Floats and `==`:** `0.1 + 0.2 == 0.3` is `False`; see [numbers](../variables-and-types/02-numbers-int-float-decimal).
- **`&` / `|` are not `and` / `or`.** They don't short-circuit and bind tighter than comparisons: `x > 0 & y > 0` parses as `x > (0 & y) > 0`.

---

## See also

- [Bool, None and truthiness](../variables-and-types/03-bool-none-and-truthiness) — what counts as true for `and`/`or`
- [Variables and dynamic typing](../variables-and-types/01-variables-and-dynamic-typing) — identity, `id()` and augmented assignment
- [Numbers: int, float, Decimal](../variables-and-types/02-numbers-int-float-decimal)

## Official reference

- [Operator precedence](https://docs.python.org/3/reference/expressions.html#operator-precedence)
- [Comparisons](https://docs.python.org/3/reference/expressions.html#comparisons)
- [PEP 572 — Assignment expressions](https://peps.python.org/pep-0572/)

Next: [Variables and dynamic typing](../variables-and-types/01-variables-and-dynamic-typing)
