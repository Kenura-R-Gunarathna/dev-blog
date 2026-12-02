---
title: "2D Profiles to 3D: Extrude, Intersect, Loft & Revolve"
date: 2026-12-01
description: "Turn 2D sketches and polygons into 3D solids using bd.extrude, 3-view intersection carving, bd.loft, and bd.revolve."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# 2D Profiles to 3D: Extrude, Intersect, Loft & Revolve

Most mechanical parts start as 2D profiles — hex nuts, L-brackets, adapters, and grooved pulleys. `build123d` gives you four core ways to lift 2D geometry into 3D solids.

---

## 1. Regular Polygons & Hex Nuts (`bd.RegularPolygon` + `bd.extrude`)

```python
import build123d as bd
from ocp_vscode import show, set_port

radius = 10.0
thickness = 5.0

triangle = bd.extrude(bd.RegularPolygon(radius=radius, side_count=3), amount=thickness)
hexagon  = bd.extrude(bd.RegularPolygon(radius=radius, side_count=6), amount=thickness)

# M8-style hex nut: extruded hexagon minus an Ø8.2 mm center bore
nut_bore_d = 8.2
hex_nut = (
    bd.extrude(bd.RegularPolygon(radius=radius, side_count=6), amount=thickness)
    - bd.Cylinder(radius=nut_bore_d / 2, height=thickness + 2).moved(
        bd.Location((0, 0, thickness / 2))
    )
)

set_port(3939)
show(
    triangle.moved(bd.Location((-25, 0, 0))),
    hexagon.moved(bd.Location((0, 0, 0))),
    hex_nut.moved(bd.Location((25, 0, 0))),
)
```

> [!NOTE]
> `bd.extrude(face, amount=thickness)` extrudes from `z = 0` up to `z = thickness` (NOT centered on `z = 0` like `bd.Cylinder`). That's why the bore cylinder is shifted to `z = thickness / 2` — or you can pass `both=True` to extrude symmetrically in `+Z` and `-Z`.

---

## 2. Custom Polygon L-Bracket (`bd.Polygon(..., align=None)`)

Pass `(x, y)` corner coordinates in order and set **`align=None`** so `build123d` preserves your exact engineering coordinates instead of auto-centering the bounding box:

```python
import build123d as bd
from ocp_vscode import show, set_port

thickness = 6.0
m5_hole_d = 5.3  # M5 clearance hole

L_2d = bd.Polygon(
    (0, 0), (30, 0), (30, 8), (8, 8), (8, 25), (0, 25),
    align=None,
)
L_bracket = bd.extrude(L_2d, amount=thickness)

# Drill 2x M5 bolt holes: bottom leg (20, 4) and side leg (4, 17)
L_bracket = (
    L_bracket
    - bd.Cylinder(radius=m5_hole_d / 2, height=thickness + 2).moved(bd.Location((20, 4, thickness / 2)))
    - bd.Cylinder(radius=m5_hole_d / 2, height=thickness + 2).moved(bd.Location((4, 17, thickness / 2)))
)

# Strengthen the inside corner (8, 8) with a 2.5 mm vertical fillet
inner_corner = [
    e for e in L_bracket.edges().filter_by(bd.Axis.Z)
    if abs(e.center().X - 8) < 0.1 and abs(e.center().Y - 8) < 0.1
]
L_bracket_smooth = bd.fillet(inner_corner, radius=2.5)

set_port(3939)
show(
    L_bracket.moved(bd.Location((-20, 0, 0))),
    L_bracket_smooth.moved(bd.Location((20, 0, 0))),
)
```

---

## 3. Three Advanced 2D → 3D Techniques

### A. 3-Side Intersection Carving (`&`)
Place 2D outlines on `Plane.XY` (top), `Plane.XZ` (front), and `Plane.YZ` (side), extrude each symmetrically with `both=True`, and intersect (`&`) them to carve a complex 3D shape from orthographic views.

### B. Loft (`bd.loft`)
Skin a smooth transition between multiple 2D cross-sections placed on offset planes (e.g., Square → Hexagon → Circle duct adapter).

### C. Revolve (`bd.revolve`)
Spin a 2D half-profile 360° around an axis (like a lathe) to build V-grooved pulleys, V-wheels, bearings, and housings.

```python
import build123d as bd
from ocp_vscode import show, set_port

# 1. 3-SIDE INTERSECTION (top & front & side)
top_2d   = bd.Plane.XY * bd.RegularPolygon(radius=14, side_count=6)
front_2d = bd.Plane.XZ * bd.Circle(radius=12)
side_2d  = bd.Plane.YZ * bd.Rectangle(22, 18)

carved_3_views = (
    bd.extrude(top_2d, amount=40, both=True)
    & bd.extrude(front_2d, amount=40, both=True)
    & bd.extrude(side_2d, amount=40, both=True)
)

# 2. LOFT (Square -> Hexagon -> Circle)
bottom_sq = bd.Plane.XY.offset(0)  * bd.Rectangle(20, 20)
mid_hex   = bd.Plane.XY.offset(12) * bd.RegularPolygon(radius=11, side_count=6)
top_circ  = bd.Plane.XY.offset(24) * bd.Circle(radius=7)

lofted_adapter = bd.loft([bottom_sq, mid_hex, top_circ])

# 3. REVOLVE (Lathe a 2D half-profile on Plane.XZ around Axis.Z into a V-Pulley)
half_pulley_2d = bd.Plane.XZ * bd.Polygon(
    (4, -6), (12, -6), (12, -3), (9, 0), (12, 3), (12, 6), (4, 6),
    align=None,
)
revolved_pulley = bd.revolve(half_pulley_2d, axis=bd.Axis.Z, revolution_arc=360)

set_port(3939)
show(
    carved_3_views.moved(bd.Location((-35, 0, 0))),
    lofted_adapter.moved(bd.Location((0, 0, -12))),
    revolved_pulley.moved(bd.Location((35, 0, 0))),
)
```

---

## Quick Decision Guide

| Goal | Use |
|---|---|
| Flat plates, brackets, nuts, mounting blocks | `bd.Polygon(..., align=None)` + `bd.extrude` |
| Parts defined by orthographic front/side/top drawings | `Plane.XY/XZ/YZ` + `bd.extrude(..., both=True)` + `&` |
| Smooth transitions between different cross-sections | `bd.Plane.XY.offset(z)` + `bd.loft([...])` |
| Pulleys, wheels, shafts, rings, axisymmetric parts | Half-profile on `bd.Plane.XZ` + `bd.revolve(..., axis=bd.Axis.Z)` |
