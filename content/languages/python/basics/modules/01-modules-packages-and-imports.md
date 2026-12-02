---
title: "Modules, packages and imports"
date: 2026-12-02
description: "How Python finds and loads code: import forms, packages and __init__.py, relative imports, __all__, the __name__ == \"__main__\" guard, and sys.path."
tags: [python, basics, modules]
lang: python
topic: fundamentals
---

# Modules, packages and imports

Every `.py` file is a **module**, and a directory of modules is a **package**. `import` finds the code, runs it **once**, caches the resulting module object in `sys.modules`, and binds a name to it in your namespace. Understanding that last part — *imports create names* — explains most import surprises.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>import <i>module</i> [as <i>alias</i>]</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>from <i>module</i> import <i>name</i> [as <i>alias</i>], <i>...</i></code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>from <i>package</i>.<i>sub</i> import <i>module</i></code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>from . import <i>sibling</i> &nbsp;/&nbsp; from ..<i>parent_mod</i> import <i>name</i></code>
    <span class="syntax-num">(4)</span>
  </div>
  <div class="syntax-row">
    <code>from <i>module</i> import *</code>
    <span class="syntax-num">(5)</span>
  </div>
</div>

1. Binds the module object itself; use attributes as `module.thing`.
2. Binds selected names from the module directly into your namespace.
3. Dotted path into a package's sub-packages and modules.
4. **Relative import** — `.` is the current package, `..` its parent. Only valid inside a package.
5. Imports every public name (respecting `__all__`). Avoid outside interactive sessions.

---

## Explanation

When Python executes `import shop.cart`:

1. Check `sys.modules` — if `"shop.cart"` is already there, reuse it (this is why module code runs only once).
2. Otherwise search each directory in `sys.path` for `shop/` (a package) and then `cart.py` inside it.
3. Run `shop/__init__.py` first, then `shop/cart.py`, each in a fresh module namespace.
4. Bind the name `shop` in the importing scope.

`sys.path` starts with the **directory of the script you ran** (or the current directory for `python -m` and the REPL), then the standard library, then `site-packages` of the active virtual environment.

**`__name__`** is `"__main__"` in the file you ran directly and the dotted module name (`"shop.pricing"`) everywhere else — which is what the `if __name__ == "__main__":` guard tests.

A typical package:

```text
project/
├── main.py
└── shop/
    ├── __init__.py        # runs on "import shop"; defines the public API
    ├── cart.py
    ├── pricing.py
    └── payments/
        ├── __init__.py    # (empty) marks a sub-package
        └── card.py
```

---

## Examples

### 1. The import forms

```python
import math
import json as j
from pathlib import Path
from collections import Counter, deque
from os import path as osp

print(math.sqrt(16))
print(j.dumps({"ok": True}))
print(Path("a") / "b.txt")
print(Counter("abca").most_common(1))
print(osp.basename("/tmp/x.log"))

print(type(math))
print(math.__name__)
print(__name__)
```

Output:

```text
4.0
{"ok": true}
a/b.txt
[('a', 2)]
x.log
<class 'module'>
math
__main__
```

Modules are ordinary objects; the file you run is always named `__main__`.

### 2. A package with relative imports and `__all__`

```python
# shop/__init__.py
"""The shop package."""
from .cart import Cart          # re-export: users can write "from shop import Cart"

__all__ = ["Cart"]
print(f"init: {__name__}")
```

```python
# shop/pricing.py
TAX_RATE = 0.18
__all__ = ["apply_tax"]         # what "from shop.pricing import *" exports


def apply_tax(amount: float) -> float:
    return round(amount * (1 + TAX_RATE), 2)


def _round_cents(x: float) -> float:   # leading _ = private by convention
    return round(x, 2)
```

```python
# shop/cart.py
from .pricing import apply_tax


class Cart:
    def __init__(self) -> None:
        self.items: list[tuple[str, float]] = []

    def add(self, name: str, price: float) -> None:
        self.items.append((name, price))

    def total(self) -> float:
        return apply_tax(sum(p for _, p in self.items))
```

```python
# shop/payments/card.py
from ..pricing import apply_tax        # up one package level


def charge(amount: float) -> str:
    return f"charged {apply_tax(amount)}"


if __name__ == "__main__":
    print(charge(100))
```

```python
# main.py
from shop import Cart
from shop.payments.card import charge
from shop.pricing import *

cart = Cart()
cart.add("pen", 2.50)
cart.add("book", 12.00)
print(cart.total())
print(charge(10))
print(apply_tax(1))
print("TAX_RATE" in globals())    # not in __all__, so * didn't import it
```

Output:

```text
$ python main.py
init: shop
17.11
charged 11.8
1.18
False
```

`init: shop` prints once even though three imports touch the package — the module is cached after the first import.

### 3. Running a module inside a package: `-m` vs a file path

```text
$ python -m shop.payments.card
init: shop
charged 118.0

$ python shop/payments/card.py
Traceback (most recent call last):
  File "shop/payments/card.py", line 1, in <module>
    from ..pricing import apply_tax
ImportError: attempted relative import with no known parent package
```

Run as a path, `card.py` is just `__main__` with no package around it, so `..` means nothing. `python -m` imports it as `shop.payments.card` from the current directory, so relative imports work.

### 4. Caching, `sys.modules` and dynamic imports

```python
import sys
import importlib

import json
import json as again
print(json is again)                 # same cached object
print("json" in sys.modules)

mod = importlib.import_module("statistics")   # import from a string
print(mod.mean([1, 2, 3, 4]))

import not_a_real_module
```

Output:

```text
True
True
2.5
Traceback (most recent call last):
  File "example.py", line 12, in <module>
    import not_a_real_module
ModuleNotFoundError: No module named 'not_a_real_module'
```

---

## Notes / Pitfalls

- **Don't shadow the standard library.** A file named `random.py`, `json.py` or `test.py` next to your script is found *first* on `sys.path` and breaks `import random` everywhere in that program.
- **Circular imports** (`a` imports `b`, `b` imports `a`) fail with `ImportError: cannot import name ... (most likely due to a circular import)`. Move shared code into a third module, or import inside the function that needs it.
- **`from x import y` copies the reference.** Rebinding `x.y` later (e.g. a mock patch) doesn't change your `y`. See [Mocking](../testing/04-mocking).
- **Don't edit `sys.path` to fix imports.** Install your project into its virtual environment (`uv sync` does this for packaged projects) or run with `python -m` from the project root.
- **`__init__.py` is optional** (namespace packages, 3.3+), but include it in your own packages — tools and tests behave more predictably.
- **Absolute vs relative:** both are fine inside a package; PEP 8 prefers absolute imports for clarity. Keep imports at the top of the file, grouped stdlib → third-party → local (`ruff` can sort them).
- Reloading a module during development: `importlib.reload(mod)` — existing `from mod import x` names keep the old objects.

---

## See also

- [Projects with uv](./02-projects-with-uv-and-virtual-environments) — virtual environments, `site-packages`, and installing your own package
- [Mocking](../testing/04-mocking) — "patch where it's looked up" follows directly from how imports bind names
- [Classes and objects](../classes/01-classes-and-objects) — what goes inside the modules
- [pytest basics](../testing/01-pytest-basics) — `pythonpath` configuration for tests

Next: [Projects with uv and virtual environments](./02-projects-with-uv-and-virtual-environments)
