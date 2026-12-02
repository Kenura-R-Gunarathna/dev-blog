---
title: "Exporting STEP, STL, Colored Assemblies & Part Reports"
date: 2026-12-01
description: "Production build123d export patterns from RackLift5: STEP and high-res STL export, placing parts flat on the print bed, colored Compound assemblies, and automated mass/validity CSV reports."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# Exporting STEP, STL, Colored Assemblies & Part Reports

Once your parts are modeled and collision-checked, a production CAD pipeline needs three outputs:
1. **Design-frame STEP** (`design/<part>.step`) — exact analytic B-Rep in the part's native coordinate system for FEA and CAD review.
2. **Print-ready STEP + STL** (`print/<part>.step`, `.stl`) — rotated into print orientation, centered in X/Y, and resting flat on `z = 0`.
3. **Colored Multi-Part Assembly STEP** (`assembly/<name>.step`) — every sub-assembly grouped, named, and colored for inspection in FreeCAD, Fusion 360, or Bambu Studio.

---

## 1. Placing Any Part Flat on the Print Bed (`z = 0`)

Use `.bounding_box()` to shift a part so its center sits at `(0, 0)` in X/Y and its lowest point rests cleanly on `z = 0`:

```python
import build123d as bd

def place_on_bed(shape: bd.Shape, print_rot=(0, 0, 0)) -> bd.Shape:
    oriented = shape.moved(bd.Location((0, 0, 0), print_rot))
    bb = oriented.bounding_box()
    cx = (bb.min.X + bb.max.X) / 2
    cy = (bb.min.Y + bb.max.Y) / 2
    return oriented.moved(bd.Location((-cx, -cy, -bb.min.Z)))
```

---

## 2. Exporting STEP & High-Resolution STL

```python
import build123d as bd

part = part.clean()  # merge redundant coplanar faces before export
part.label = "M03_top_bearing_spacer"

# Exact B-Rep STEP (for CAD / CNC / FEA / modern slicers like Bambu Studio & PrusaSlicer)
bd.export_step(part, "models/design/M03_top_bearing_spacer.step")

# Print-oriented STL with fine linear (0.005 mm) and angular (0.1 deg) tessellation
printable = place_on_bed(part, print_rot=(0, 0, 0))
bd.export_stl(
    printable,
    "models/print/M03_top_bearing_spacer.stl",
    tolerance=0.005,
    angular_tolerance=0.1,
)
```

> [!TIP]
> Modern slicers (Bambu Studio, OrcaSlicer, PrusaSlicer) can import **`.step` directly** — preserving exact arc curves (`G2`/`G3`) instead of faceted STL triangles! Exporting both `.step` and fine-tolerance `.stl` gives you the best of both worlds.

---

## 3. Building Named, Colored Assembly STEP Files

`bd.Compound` lets you group parts into a hierarchical assembly tree where every part keeps its **name** (`.label`) and **RGB color** (`.color = bd.Color(r, g, b)` with floats `0.0–1.0`):

```python
import build123d as bd

def export_colored_assembly(items, output_path: str, assembly_name: str):
    """items: list of (name, shape, (r, g, b), group_name)"""
    groups: dict[str, list[bd.Shape]] = {}

    for name, shape, (r, g, b), group in items:
        sh = shape.clean()
        sh.label = name
        sh.color = bd.Color(r / 255, g / 255, b / 255)
        groups.setdefault(group, []).append(sh)

    sub_assemblies = [
        bd.Compound(children=shapes, label=group_name)
        for group_name, shapes in groups.items()
    ]
    assembly = bd.Compound(children=sub_assemblies, label=assembly_name)
    bd.export_step(assembly, output_path)
```

Opening the exported `.step` in FreeCAD or Fusion 360 shows the exact sub-assembly hierarchy (`Rack + rails`, `Robot body`, `SCARA arm`, etc.) with each part individually selectable and color-coded.

---

## 4. Automated Validity & Mass Report (`parts_report.csv`)

Before printing, validate every exported solid (`is_valid`, single connected solid, bounding box size, and estimated PETG filament mass using $\rho_{\text{PETG}} = 1.27\times 10^{-3}\text{ g/mm}^3$):

```python
import csv
import build123d as bd

PETG_DENSITY = 1.27e-3  # g/mm^3

def summarize_part(name: str, shape: bd.Shape, qty: int = 1) -> dict:
    bb = shape.bounding_box()
    return {
        "part": name,
        "qty": qty,
        "valid": shape.is_valid,
        "solids": len(shape.solids()),
        "faces": len(shape.faces()),
        "volume_mm3": round(shape.volume, 1),
        "petg_g_solid": round(shape.volume * PETG_DENSITY, 1),
        "size_x": round(bb.size.X, 1),
        "size_y": round(bb.size.Y, 1),
        "size_z": round(bb.size.Z, 1),
    }

# Example usage:
# rows = [summarize_part("M03_spacer", spacer, qty=4)]
# with open("models/parts_report.csv", "w", newline="") as f:
#     w = csv.DictWriter(f, fieldnames=list(rows[0]))
#     w.writeheader()
#     w.writerows(rows)
```

---

## Production Checklist

- Run `shape.clean()` after boolean chains so STEP exports don't carry split coplanar faces.
- Assert `shape.is_valid` and `len(shape.solids()) == 1` for every printable single-body part.
- Keep all dimensions in a single `params.py` module so changing a bolt size, wall thickness, or clearance regenerates every STEP, STL, collision check, and BOM CSV in one command.
