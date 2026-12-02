---
title: "Fillets, Chamfers & Edge Selection"
date: 2026-12-01
description: "Round edges with bd.fillet and bevel them with bd.chamfer, and filter specific circular or axial edges safely without hitting cylinder seam lines."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# Fillets, Chamfers & Edge Selection

Sharp 90° internal corners concentrate stress (and snap easily on 3D-printed PETG/PLA parts), while sharp outer rims catch on mating parts. `build123d` provides **`bd.fillet`** (curved weld-style radius) and **`bd.chamfer`** (45° flat bevel).

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>bd.fillet( <i>edges</i>, radius=<i>r</i> )</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>bd.chamfer( <i>edges</i>, length=<i>d</i> )</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code><i>shape</i>.edges().filter_by( bd.GeomType.CIRCLE )</code>
    <span class="syntax-num">(3)</span>
  </div>
  <div class="syntax-row">
    <code><i>shape</i>.edges().filter_by( bd.Axis.Z )</code>
    <span class="syntax-num">(4)</span>
  </div>
</div>

- **`bd.fillet(edges, radius)`** *(1)* — rounds the selected edges with a circular arc of `radius`. Note that `edges` already carry a reference back to their parent solid, so `bd.fillet` returns the new filleted solid directly.
- **`bd.chamfer(edges, length)`** *(2)* — cuts a 45° bevel of distance `length` along the selected edges.
- **`.filter_by(bd.GeomType.CIRCLE)`** *(3)* — keeps only circular edges and **skips vertical cylinder seam lines** (which would crash `e.radius` or corrupt a fillet).
- **`.filter_by(bd.Axis.Z)`** *(4)* — keeps only straight edges parallel to the Z axis (ideal for vertical corners on extruded brackets).

---

## Example: Sharp vs All-Filleted vs Selective Fillet + Chamfer

Here is a side-by-side comparison on the stepped hollow washer:
1. **Sharp**: raw boolean solid.
2. **All-filleted**: every edge rounded at `0.8 mm`.
3. **Selective (real engineering style)**: a strong **`1.5 mm` weld-style fillet** ONLY on the load-bearing inner step joint, plus a **`0.8 mm` chamfer** ONLY on the outer rims (which prints cleanly without overhang curling!).

```python
import build123d as bd
from ocp_vscode import show

od = 24.0
inner_d = 8.2
height = 4.5

# 1. Sharp original stepped washer
sharp = (
    bd.Cylinder(radius=od / 2, height=height)
    + bd.Cylinder(radius=od / 3, height=height * 2)
    - bd.Cylinder(radius=inner_d / 2, height=height * 2 + 2)
)

# 2. Filleted everywhere
filleted = bd.fillet(sharp.edges(), radius=0.8)

# 3. Selective: 1.5 mm fillet on the inner step joint + 0.8 mm chamfer on outer rims
#    Filter GeomType.CIRCLE first so vertical cylinder seam lines are excluded!
joint_edges = [
    e for e in sharp.edges().filter_by(bd.GeomType.CIRCLE)
    if abs(e.radius - od / 3) < 0.1 and abs(e.center().Z) < height * 0.6
]
mixed = bd.fillet(joint_edges, radius=1.5)

outer_edges = [
    e for e in mixed.edges().filter_by(bd.GeomType.CIRCLE)
    if abs(e.radius - od / 2) < 0.1
]
mixed = bd.chamfer(outer_edges, length=0.8)

# Space all 3 side-by-side along X to compare
rot = (0, 90, 0)
show(
    sharp.moved(bd.Location((-30, 0, 0), rot)),
    filleted.moved(bd.Location((0, 0, 0), rot)),
    mixed.moved(bd.Location((30, 0, 0), rot)),
)
```

---

## Why Edge Filtering Works This Way

1. **Always filter `GeomType.CIRCLE` before reading `e.radius`** — OpenCascade represents every cylinder with a vertical seam edge (`GeomType.LINE`). Accessing `.radius` on a straight line raises an error.
2. **Always query the *latest* solid (`mixed.edges()`, not `sharp.edges()`)** — After `mixed = bd.fillet(...)`, `mixed` is a new B-Rep solid with new edge IDs. Selecting edges from the old `sharp` object and passing them to `bd.chamfer` will fail or modify the wrong solid.
3. **3D-printing tip** — Use **chamfers** (`45°`) on bottom/outer rims that touch the build plate (no steep overhangs), and **fillets** on internal concave joints to eliminate stress risers.
