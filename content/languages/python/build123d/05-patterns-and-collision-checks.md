---
title: "Bolt-Hole Circles (PCD) & Automated 3D Collision Checks"
date: 2026-12-01
description: "Generate parametric bolt-hole circles with Python loops and automatically catch part interference in CI using B-Rep intersection volume."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# Bolt-Hole Circles (PCD) & Automated 3D Collision Checks

One of the biggest superpowers of programmatic CAD in Python is **automated geometry verification**: you can build parametric bolt patterns with a `for` loop and mathematically prove that fasteners, bearings, and moving assemblies have zero interference using the `&` (intersection) operator.

---

## Parametric Bolt-Hole Circle (PCD)

A **Pitch Circle Diameter (PCD)** is the diameter of the circle passing through the centers of all bolts on a flange. For `num_bolts` evenly spaced bolts:

$$
x_i = \frac{\text{PCD}}{2}\cos\!\left(\frac{2\pi i}{N}\right), \qquad y_i = \frac{\text{PCD}}{2}\sin\!\left(\frac{2\pi i}{N}\right)
$$

For 3D-printed PETG/PLA parts, add **`+0.3 mm` clearance** to nominal metric bolt diameters (e.g., `3.3 mm` hole for an M3 bolt, `5.3 mm` hole for M5).

---

## Automated 3D Interference Check

In `build123d`, intersecting two solids (`part_a & part_b`) produces the exact 3D overlap volume. Wrapping that into a 3-line helper turns collision detection into a unit test:

```python
def collision_volume(part_a, part_b) -> float:
    clash = part_a & part_b
    return sum(s.volume for s in clash.solids()) if clash.solids() else 0.0
```

If `collision_volume(a, b) > 0.01` ($\text{mm}^3$), the parts physically intersect!

---

## Full Example: 6-Bolt Flange + Pass/Fail Collision Test

```python
import math
import build123d as bd
from ocp_vscode import show, set_port

# --- Parameters (mm) ---
flange_od = 40.0
center_bore_d = 12.0
thickness = 5.0

pcd = 28.0          # Pitch Circle Diameter
num_bolts = 6       # 6x M3 bolts evenly spaced every 60 deg
m3_hole_d = 3.3     # 3.0 mm bolt + 0.3 mm PETG clearance

# 1. Base flange disc minus center bore
flange = (
    bd.Cylinder(radius=flange_od / 2, height=thickness)
    - bd.Cylinder(radius=center_bore_d / 2, height=thickness + 2)
)

# 2. Drill 6x M3 holes around the 28 mm PCD
hole_positions = []
for i in range(num_bolts):
    ang = math.radians(i * (360 / num_bolts))
    hx = (pcd / 2) * math.cos(ang)
    hy = (pcd / 2) * math.sin(ang)
    hole_positions.append((hx, hy))
    flange = flange - bd.Cylinder(radius=m3_hole_d / 2, height=thickness + 2).moved(
        bd.Location((hx, hy, 0))
    )

# 3. Real M3x10 bolt (Ø3.0 shaft + Ø5.5 head) seated cleanly in hole #0
bx, by = hole_positions[0]
bolt_good = (
    bd.Cylinder(radius=3.0 / 2, height=10.0)
    + bd.Cylinder(radius=5.5 / 2, height=3.0).moved(bd.Location((0, 0, thickness / 2 + 1.55)))
).moved(bd.Location((bx, by, 0)))

# 4. Oversized Ø3.6 mm bolt in hole #3 to watch the collision test catch it
bx2, by2 = hole_positions[3]
bolt_too_big = bd.Cylinder(radius=3.6 / 2, height=10.0).moved(bd.Location((bx2, by2, 0)))

# 5. Automated 3D collision check
def collision_volume(part_a, part_b) -> float:
    clash = part_a & part_b
    return sum(s.volume for s in clash.solids()) if clash.solids() else 0.0

v_good = collision_volume(flange, bolt_good)
v_bad = collision_volume(flange, bolt_too_big)
print(f"M3 (Ø3.0) in Ø3.3 hole -> collision = {v_good:.2f} mm³  ({'PASS' if v_good < 0.01 else 'CLASH!'})")
print(f"Oversized (Ø3.6) bolt  -> collision = {v_bad:.2f} mm³  ({'PASS' if v_bad < 0.01 else 'CLASH CAUGHT!'})")

set_port(3939)
show(flange, bolt_good, bolt_too_big)
```

Expected output:

```text
M3 (Ø3.0) in Ø3.3 hole -> collision = 0.00 mm³  (PASS)
Oversized (Ø3.6) bolt  -> collision = 8.13 mm³  (CLASH CAUGHT!)
```

> [!TIP]
> In full robotics assemblies (like RackLift5's `check_*_collisions.py` scripts), you can loop over every pair of `(part_a, part_b)` across multiple poses (`reach`, `travel`, `turning`), skip fast when bounding boxes don't overlap, and assert `collision_volume(a, b) < 0.01` before ever sending a part to the 3D printer.
