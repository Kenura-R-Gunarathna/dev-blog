---
title: "Boxes, Cylinders & 3D Placement"
date: 2026-12-01
description: "Create 3D primitives with bd.Box and bd.Cylinder, position and rotate them with bd.Location, and stack parts cleanly using bd.Vector."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# Boxes, Cylinders & 3D Placement

In `build123d` Algebra Mode, every 3D primitive is centered at the origin `(0, 0, 0)` by default and can be positioned and rotated immutably with `.moved(bd.Location(position, orientation))`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>bd.Box( <i>length</i>, <i>width</i>, <i>height</i> )</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bd.Cylinder( radius=<i>r</i>, height=<i>h</i> )</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>shape</i>.moved( bd.Location( <i>position</i>, <i>orientation</i> ) )</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code>bd.Vector( <i>x</i>, <i>y</i>, <i>z</i> )</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`bd.Box(length, width, height)`** *(1)* — rectangular prism centered at `(0, 0, 0)` along X, Y, Z.
- **`bd.Cylinder(radius, height)`** *(2)* — vertical cylinder centered at `(0, 0, 0)` with its axis along Z (`-height/2` to `+height/2`).
- **`.moved(bd.Location(pos, rot))`** *(3)* — returns a **new** translated and rotated copy without mutating the original. `orientation` is `(roll, pitch, yaw)` in degrees around `(X, Y, Z)`.
- **`bd.Vector(x, y, z)`** *(4)* — 3D vector that supports element-wise `+` and `-` arithmetic (unlike Python tuples, where `+` concatenates!).

---

## Examples

### 1. Creating and orienting a Box

Rotating by `(0, 90, 0)` pitches a flat plate 90° around the Y axis so it stands upright:

```python
import build123d as bd
from ocp_vscode import show, set_port

length_X, width_Y, height_Z = 20, 20, 5
position = (0, 0, 0)
orientation = (0, 90, 0)  # (roll, pitch, yaw) in degrees

plate = (
    bd.Box(length_X, width_Y, height_Z)
    .moved(bd.Location(position, orientation))
)

set_port(3939)
show(plate)
```

### 2. Creating and orienting a Cylinder

Cylinders default to standing vertically along **Z**. Pitching by `(0, 90, 0)` lays the cylinder horizontally along **X** (handy for shafts and bearing spacers):

```python
import build123d as bd
from ocp_vscode import show, set_port

diameter = 12.0
height = 4.5

position = (0, 0, 0)
orientation = (0, 90, 0)

spacer_blank = (
    bd.Cylinder(radius=diameter / 2, height=height)
    .moved(bd.Location(position, orientation))
)

set_port(3939)
show(spacer_blank)
```

### 3. Stacking cylinders: `bd.Vector` vs tuples

> [!WARNING]
> In Python, `(0, 0, 0) + (0, 0, height)` produces a **6-element tuple** `(0, 0, 0, 0, 0, 4.5)` instead of adding coordinates! Either build the offset tuple directly, or use `bd.Vector` for clean vector math.

```python
import build123d as bd
from ocp_vscode import show, set_port

diameter = 12.0
height = 4.5
x, y, z = 0, 0, 0
orientation = (0, 0, 0)

# Method 1: Build the local assembly first, then move the whole thing once
stacked_tuple = (
    bd.Cylinder(radius=diameter / 2, height=height)
    + bd.Cylinder(radius=diameter / 4, height=height).moved(
        bd.Location((0, 0, height), (0, 0, 0))
    )
).moved(bd.Location((x, y, z), orientation))

# Method 2: Use bd.Vector so `+` adds element-by-element
base_pos = bd.Vector(x, y, z)
top_offset = bd.Vector(0, 0, height)
stacked_vector = (
    bd.Cylinder(radius=diameter / 2, height=height).moved(bd.Location(base_pos, orientation))
    + bd.Cylinder(radius=diameter / 4, height=height).moved(bd.Location(base_pos + top_offset, orientation))
)

set_port(3939)
show(stacked_tuple, stacked_vector.moved(bd.Location((20, 0, 0))))
```

### 4. Leaving an explicit gap between parts

Because both cylinders have the same `height`, shifting the second by `height` places them flush; shifting by `height + 1.0` leaves a 1.0 mm air gap (yielding a `Compound` of two disjoint solids):

```python
with_gap = (
    bd.Cylinder(radius=diameter / 2, height=height)
    + bd.Cylinder(radius=diameter / 4, height=height).moved(
        bd.Location((0, 0, height + 1.0), orientation)
    )
)
```

---

## Key Takeaways

- Always prefer **building sub-parts around `(0, 0, 0)`** and applying a single final `.moved(bd.Location(pos, rot))` at the end — it keeps local offsets simple and prevents rotation-order surprises.
- Use `bd.Vector` whenever you need to add or subtract 3D positions.
