---
title: "Boolean Operations (+, -, &)"
date: 2026-12-01
description: "Combine, cut, and intersect B-Rep solids using +, -, and & to build hollow spacers, stepped bushings, and pockets without coplanar artifacts."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# Boolean Operations (`+`, `-`, `&`)

In `build123d` Algebra Mode, solid modeling works like arithmetic:

<div class="syntax-box">
  <div class="syntax-row">
    <code><i>part_a</i> + <i>part_b</i></code>
    <span class="syntax-num">(1) Union (fuse)</span>
  </div>
  <div class="syntax-row">
    <code><i>part_a</i> - <i>part_b</i></code>
    <span class="syntax-num">(2) Difference (cut)</span>
  </div>
  <div class="syntax-row">
    <code><i>part_a</i> &amp; <i>part_b</i></code>
    <span class="syntax-num">(3) Intersection (common volume)</span>
  </div>
</div>

---

## Examples

### 1. Hollow Bearing Spacer (`+` and `-`)

A classic RackLift5 part — **M03 Top Bearing Spacer** (`Ø12.0 OD × Ø8.2 ID × 4.5 mm long`):

```python
import build123d as bd
from ocp_vscode import show

od = 12.0
inner_d = 8.2
height = 4.5

spacer = (
    bd.Cylinder(radius=od / 2, height=height)
    - bd.Cylinder(radius=inner_d / 2, height=height + 2)
).moved(bd.Location((0, 0, 0), (0, 90, 0)))

show(spacer)
```

> [!TIP]
> **Oversize your cutting tools!** Notice `height + 2` on the inner bore cylinder. Cutting with a tool whose top and bottom faces are exactly flush with the target (`height == height`) can leave paper-thin coplanar faces or fail OpenCascade boolean checks. Extending the cutter by `+ 2 mm` guarantees a clean through-hole every time.

### 2. Stepped Hollow Washer / Flanged Bushing

Combine two concentric cylinders with `+`, then punch a single oversized bore through both with `-`:

```python
import build123d as bd
from ocp_vscode import show

od = 24.0
inner_d = 8.2
height = 4.5

washer = (
    bd.Cylinder(radius=od / 2, height=height)
    + bd.Cylinder(radius=od / 3, height=height * 2)
    - bd.Cylinder(radius=inner_d / 2, height=height * 2 + 2)
).moved(bd.Location((0, 0, 0), (0, 90, 0)))

show(washer)
```

Because `+` and `-` have equal precedence in Python and evaluate left-to-right, this fuses the outer flange and taller inner boss first, then subtracts the center bore from the fused solid.

### 3. Blind Pocket / Dent in the Top Face

To cut a blind recess (a pocket that does **not** go all the way through), position a smaller cutter centered on the top surface (`z = large_height / 2`):

```python
import build123d as bd
from ocp_vscode import show, set_port

diameter = 12.0
height = 4.5

cut_d = diameter / 2
cut_h = height / 4  # half of this extends above the top face, half cuts into the part

dented = (
    bd.Cylinder(radius=diameter / 2, height=height)
    - bd.Cylinder(radius=cut_d / 2, height=cut_h).moved(
        bd.Location((0, 0, height / 2))
    )
)

set_port(3939)
show(dented)
```

Because the cutter is centered at `z = height / 2`, its upper half sticks cleanly out into empty space (avoiding a coplanar top face!) while its lower half carves a pocket of depth `cut_h / 2` into the cylinder.

---

## Pitfalls to Avoid

1. **Coplanar faces on cuts** — Always make through-hole cutters slightly taller than the part (`thickness + 2`).
2. **Don't shadow Python's `id()`** — Prefer `inner_d` or `bore_d` instead of `id` for inner diameter variables.
3. **Call `.clean()` after heavy boolean chains** — If you fuse or cut many shapes in a loop, `shape = shape.clean()` merges redundant coplanar faces and keeps downstream fillets reliable.
