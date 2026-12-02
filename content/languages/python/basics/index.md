---
title: "Python Basics: Quick Reference"
date: 2026-12-02
description: "Modern Python 3.12+ fundamentals: variables, type hints, strings, collections, comprehensions, loops, match/case, functions, dataclasses, exceptions, and pytest."
tags: [python, basics]
lang: python
topic: basics
---

# Python Basics: Quick Reference

Modern Python 3.12+ syntax and idioms — written as a fast lookup for engineers who already code and want clean, typed Python without legacy boilerplate.

| # | Guide | Key Topics |
|---|---|---|
| **01** | [Variables, Types & Type Hints](./01-variables-and-types) | Dynamic binding, `int \| None`, f-strings, truthiness, `is` vs `==` |
| **02** | [Strings, Lists, Dicts & Comprehensions](./02-strings-and-collections) | Slicing, string methods, `list`/`tuple`/`dict`/`set`, comprehensions |
| **03** | [Control Flow, Loops & `match`](./03-control-flow-and-loops) | `if`/`elif`, `for`, `enumerate`, `zip`, `while`, `match`/`case`, generators |
| **04** | [Functions, Dataclasses & Context Managers](./04-functions-and-dataclasses) | Type-annotated defs, `*args`/`**kwargs`, `@dataclass`, `with` |
| **05** | [Exceptions & Testing (`pytest`)](./05-exceptions-and-testing) | `try`/`except`/`finally`, custom errors, `pytest`, `@pytest.mark.parametrize`, fixtures |

---

## Detailed Guides (one topic per page)

The quick references above are summaries. These folders cover each topic in depth, in a suggested reading order:

1. **Program Structure** — [Running Python & the main guard](./program-structure/01-running-python-and-the-main-guard) · [print and f-strings](./program-structure/02-print-and-f-strings) · [Comments and docstrings](./program-structure/03-comments-and-docstrings) · [Input, argparse & environment](./program-structure/04-input-argparse-and-environment) · [Operators](./program-structure/05-operators)
2. **Variables & Types** — [Variables and dynamic typing](./variables-and-types/01-variables-and-dynamic-typing) · [Numbers: int, float, Decimal](./variables-and-types/02-numbers-int-float-decimal) · [Bool, None and truthiness](./variables-and-types/03-bool-none-and-truthiness) · [Type hints](./variables-and-types/04-type-hints)
3. **Strings** — [String basics: indexing and slicing](./strings/01-string-basics-indexing-and-slicing) · [String methods cookbook](./strings/02-string-methods-cookbook) · [Bytes, Unicode and encoding](./strings/03-bytes-unicode-and-encoding)
4. **Loops** — [for and range](./loops/01-for-and-range) · [while loops](./loops/02-while-loops) · [enumerate, zip and itertools](./loops/03-enumerate-zip-and-itertools) · [break, continue and loop else](./loops/04-break-continue-and-loop-else) · [Comprehensions and generator expressions](./loops/05-comprehensions-and-generator-expressions) · [Loop pitfalls](./loops/06-loop-pitfalls)
5. **Functions** — [Defining functions & arguments](./functions/01-defining-functions-and-arguments) · [Scope & the mutable default trap](./functions/02-scope-defaults-and-mutable-default-trap) · [Lambdas & higher-order functions](./functions/03-lambdas-and-higher-order-functions) · [Closures & decorators](./functions/04-closures-and-decorators) · [Generators & yield](./functions/05-generators-and-yield)
6. **Collections** — [Lists](./collections/01-lists) · [Tuples & unpacking](./collections/02-tuples-and-unpacking) · [Dicts](./collections/03-dicts) · [Sets](./collections/04-sets) · [The collections module](./collections/05-collections-module)
7. **Classes** — [Classes and objects](./classes/01-classes-and-objects) · [Dataclasses](./classes/02-dataclasses) · [Inheritance, ABCs & Protocols](./classes/03-inheritance-abcs-and-protocols) · [Dunder methods & properties](./classes/04-dunder-methods-and-properties)
8. **Errors & Exceptions** — [Exceptions: try / except / else / finally](./errors/01-exceptions-try-except-else-finally) · [Custom exceptions & context managers](./errors/02-custom-exceptions-and-context-managers)
9. **Modules & Projects** — [Modules, packages and imports](./modules/01-modules-packages-and-imports) · [Projects with uv and virtual environments](./modules/02-projects-with-uv-and-virtual-environments)
10. **Testing** — [pytest basics](./testing/01-pytest-basics) · [pytest fixtures](./testing/02-fixtures) · [Parametrize and marks](./testing/03-parametrize-and-marks) · [Mocking](./testing/04-mocking) · [Coverage and property-based testing](./testing/05-coverage-and-property-based-testing)

**Next level:** [Python Advanced](../advanced/)
