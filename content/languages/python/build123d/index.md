---
title: "build123d: Getting Started & Installation"
date: 2026-12-01
description: "How to install build123d and ocp-vscode on macOS, Linux, and Windows, configure the VS Code OCP CAD Viewer, and start modeling exact B-Rep CAD parts in Python."
tags: [python, build123d, cad]
lang: python
topic: cad
---

# build123d: Getting Started & Installation

**build123d** is a Python parametric B-Rep CAD library built on top of **OpenCascade (`OCP`)**. Unlike mesh-based tools (which approximate curves with triangles), `build123d` produces **exact analytic B-Rep geometry** — true cylinders, arcs, splines, and fillets — that exports cleanly to **STEP** (for CNC, FEA, and FreeCAD/Fusion 360) and high-resolution **STL** (for 3D printing).

| Property | Value |
|---|---|
| **Repository** | `github.com/gumyr/build123d` |
| **CAD Kernel** | OpenCascade (`cadquery-ocp` / `OCP`) |
| **Recommended Python** | Python 3.11 or 3.12 (pre-built OCP wheels on all OSes) |
| **Live 3D Viewer** | `ocp-vscode` + VS Code **OCP CAD Viewer** extension |
| **Units** | Millimeters (`mm`) by convention |

> [!TIP]
> All examples in this series use **Algebra Mode** (`import build123d as bd`), where shapes are plain Python objects combined with `+` (union), `-` (subtract), and `&` (intersect) — no hidden context-manager state, easy to compose in functions and loops, and directly backed by real parts from our RackLift5 robotics CAD pipeline.

---

## Install `build123d` & `ocp-vscode` by OS

::: code-group

```bash [macOS (uv — Recommended)]
brew install uv
mkdir cad-project && cd cad-project
uv init --python 3.12
uv add build123d ocp-vscode
```

```bash [Ubuntu / Debian (uv / pip)]
# System OpenGL / X11 libs occasionally needed by OCP on headless/minimal Linux
sudo apt update && sudo apt install -y libgl1 libglu1-mesa libxrender1

curl -LsSf https://astral.sh/uv/install.sh | sh
mkdir cad-project && cd cad-project
uv init --python 3.12
uv add build123d ocp-vscode
```

```bash [Fedora / RHEL]
sudo dnf install -y mesa-libGL mesa-libGLU libXrender
curl -LsSf https://astral.sh/uv/install.sh | sh
uv init --python 3.12 && uv add build123d ocp-vscode
```

```bash [Arch Linux]
sudo pacman -S uv mesa glu libxrender
uv init --python 3.12 && uv add build123d ocp-vscode
```

```powershell [Windows (uv / pip)]
winget install astral-sh.uv
mkdir cad-project; cd cad-project
uv init --python 3.12
uv add build123d ocp-vscode
```

:::

> [!NOTE]
> If you prefer standard `pip` over `uv`, create a Python 3.12 virtual environment (`python3.12 -m venv .venv`) and run `pip install build123d ocp-vscode`.

---

## Set Up the Live 3D Viewer (`ocp-vscode`)

1. Install the **OCP CAD Viewer** extension in VS Code / Cursor (`bernhard-42.ocp-cad-viewer`).
2. Open the viewer panel (`Cmd+Shift+P` → **OCP CAD Viewer: Open Viewer**). By default it listens on port **`3939`**.
3. Call `set_port(3939)` and `show(...)` at the bottom of any Python script:

```python
import build123d as bd
from ocp_vscode import show, set_port

part = bd.Box(20, 20, 5)

set_port(3939)
show(part)
```

Run it with `uv run python part.py` and the 3D model streams straight into your editor with interactive orbit, section planes, edge/face inspection, and measurements.

### Optional: Clean Type-Checking (`pyrightconfig.json`)

If you use Pyright / Pylance, point it at your `.venv` so `build123d` autocomplete works cleanly:

```json
{
  "venvPath": ".",
  "venv": ".venv",
  "typeCheckingMode": "basic"
}
```

---

## In This Series

1. [Boxes, Cylinders & 3D Placement](./01-primitives-and-placement) — `bd.Box`, `bd.Cylinder`, `bd.Location`, roll/pitch/yaw, and `bd.Vector` vs tuples
2. [Boolean Operations (`+`, `-`, `&`)](./02-boolean-operations) — Hollow spacers, stepped washers, pockets, and avoiding coplanar cut bugs
3. [Fillets, Chamfers & Edge Selection](./03-fillets-and-chamfers) — `bd.fillet`, `bd.chamfer`, `filter_by(bd.GeomType.CIRCLE)`, and picking exact joints
4. [2D Profiles to 3D: Extrude, Intersect, Loft & Revolve](./04-2d-sketches-to-3d) — Polygons, hex nuts, L-brackets, 3-view carving, lofts, and lathed V-pulleys
5. [Bolt-Hole Circles (PCD) & Automated 3D Collision Checks](./05-patterns-and-collision-checks) — Parametric hole loops and automated `&` interference detection
6. [Exporting STEP, STL, Colored Assemblies & Part Reports](./06-export-step-stl-and-assemblies) — Production export pipelines, print-bed alignment, validity checks, and PETG mass calculation
7. [Interactive 3D Web Viewers & Animations (Three.js + STL)](./07-web-3d-viewer-and-animations) — Zero-bundler Three.js browser studio, Z-up conversion, kinematic pivot trees, X-ray mode, and live exploded views
