---
title: "Designated initializers"
date: 2026-11-24
description: "Initializing structs by field name in C++20 — making call sites self-documenting and replacing verbose Builder classes."
tags: [cpp, modern-cpp, cpp20, structs]
lang: cpp
topic: modern-cpp
---

# Designated initializers <span class="std-badge">since C++20</span>

Aggregate initialization syntax that lets you initialize `struct` members by **field name** (`.field = value`). It makes call sites self-documenting, fills skipped fields with their default values, and eliminates boilerplate Builder classes.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>AggregateType</i>{ .<i>field1</i> = <i>val1</i>, .<i>field2</i> = <i>val2</i> }</code>
    <span class="syntax-num">(1) <span class="std-badge">since C++20</span></span>
  </div>
  <div class="syntax-row">
    <code><i>AggregateType</i>{ .<i>nested</i> = { .<i>x</i> = <i>val</i> } }</code>
    <span class="syntax-num">(2) <span class="std-badge">since C++20</span></span>
  </div>
</div>

- **(1) Named member initialization** — initializes only the listed fields of an aggregate struct; any omitted field uses its in-class default member initializer (or zero-initializes if none is provided).
- **(2) Nested aggregate initialization** — initializes a nested struct member using nested braces `{ ... }`.

---

## Explanation

When a `struct` holds several configuration options — especially adjacent `int`s or `bool`s — positional initialization like `WindowConfig{1920, 1080, true, false, 144}` is hard to read and easy to get backward.

Before C++20, avoiding mystery positional arguments meant writing a separate **Builder class** with a setter for every field. C++20 adopted C99's `.field = value` syntax (with stricter ordering rules to preserve C++'s deterministic construction/destruction order), so you can pass named options directly to structs and functions with zero extra classes.

---

## Examples

### 1. The old way: mystery booleans or Builder boilerplate

Before C++20, making call sites readable meant writing a dedicated fluent Builder class just to override three fields.

<CppRun>

```cpp
#include <iostream>

struct WindowConfig {
    int width;
    int height;
    bool fullscreen;
    bool vsync;
    int refresh_rate;
};

class WindowConfigBuilder {
    WindowConfig cfg_{800, 600, false, true, 60};
public:
    WindowConfigBuilder& set_width(int w)        { cfg_.width = w; return *this; }
    WindowConfigBuilder& set_height(int h)       { cfg_.height = h; return *this; }
    WindowConfigBuilder& set_fullscreen(bool f)  { cfg_.fullscreen = f; return *this; }
    WindowConfigBuilder& set_vsync(bool v)       { cfg_.vsync = v; return *this; }
    WindowConfigBuilder& set_refresh_rate(int r) { cfg_.refresh_rate = r; return *this; }
    WindowConfig build() const { return cfg_; }
};

int main() {
    WindowConfig cfg = WindowConfigBuilder()
        .set_width(1920)
        .set_height(1080)
        .set_refresh_rate(144)
        .build();

    std::cout << std::boolalpha
              << cfg.width << "x" << cfg.height
              << ", fullscreen=" << cfg.fullscreen
              << ", vsync=" << cfg.vsync
              << ", " << cfg.refresh_rate << "Hz\n";
}
```

</CppRun>

Output:

```text
1920x1080, fullscreen=false, vsync=true, 144Hz
```

### 2. The C++20 way: named fields with in-class defaults

Give your struct sensible default member initializers, then override only the fields you care about by name.

<CppRun>

```cpp
#include <iostream>

struct WindowConfig {
    int width = 800;
    int height = 600;
    bool fullscreen = false;
    bool vsync = true;
    int refresh_rate = 60;
};

int main() {
    WindowConfig cfg{
        .width = 1920,
        .height = 1080,
        // fullscreen skipped -> defaults to false
        // vsync skipped      -> defaults to true
        .refresh_rate = 144
    };

    std::cout << std::boolalpha
              << cfg.width << "x" << cfg.height
              << ", fullscreen=" << cfg.fullscreen
              << ", vsync=" << cfg.vsync
              << ", " << cfg.refresh_rate << "Hz\n";
}
```

</CppRun>

Output:

```text
1920x1080, fullscreen=false, vsync=true, 144Hz
```

### 3. Nested structs and function arguments

Designated initializers work seamlessly in nested structs and directly at function call sites (`draw({.text = "Play", ...})`).

<CppRun>

```cpp
#include <iostream>
#include <string>

struct Point {
    int x = 0;
    int y = 0;
};

struct Label {
    std::string text = "Untitled";
    Point pos{};
};

void draw(const Label& l) {
    std::cout << l.text << " at (" << l.pos.x << ", " << l.pos.y << ")\n";
}

int main() {
    draw({.text = "Play", .pos = {.x = 100, .y = 50}});
    draw({.pos = {.y = 20}}); // text defaults to "Untitled", pos.x defaults to 0
}
```

</CppRun>

Output:

```text
Play at (100, 50)
Untitled at (0, 20)
```

---

## Notes & gotchas

- **Declaration order is mandatory (C++20 vs. C99):** Members must appear in the exact order they are declared in the struct. Writing `.height = 1080, .width = 1920` when `width` is declared first is a compile error.
- **No mixing positional and designated:** You cannot write `{1920, .height = 1080}` — use all positional or all designated initializers in a brace list.
- **Aggregates only:** Designated initializers only work on aggregate types (no user-declared constructors, no private/protected non-static data members, no virtual functions).
- **Nested braces required:** Use `.pos = {.x = 10, .y = 20}` rather than C99's `.pos.x = 10` (and array designators like `[0] = 5` are not supported in standard C++).

---

## See also

- [Structs](/languages/cpp/basics/classes/01-structs) — aggregate types and default member initializers
- [Declarations and initialization](/languages/cpp/basics/control-flow/02-declarations-and-initialization) — brace initialization and value initialization rules
- [The spaceship operator (`<=>`)](/languages/cpp/modern-cpp/02-spaceship-operator) — giving simple option structs automatic comparisons

## Official reference

- [Aggregate initialization & designated initializers (cppreference)](https://en.cppreference.com/w/cpp/language/aggregate_initialization#Designated_initializers)
