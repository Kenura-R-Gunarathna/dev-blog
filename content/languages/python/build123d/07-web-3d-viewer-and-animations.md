---
title: "Interactive 3D Web Viewers & Animations (Three.js + STL)"
date: 2026-12-01
description: "Load build123d parts into a zero-bundler Three.js browser studio using Python's http.server, convert Z-up CAD coordinates, build pivot hierarchies for kinematic animation, and add live X-ray and exploded-view controls."
tags: [python, build123d, cad, threejs, animation]
lang: python
topic: cad
---

# Interactive 3D Web Viewers & Animations (Three.js + STL)

`ocp-vscode` is great while modeling a single part, but when you want to **animate a full mechanism** (rotating gears, telescoping arms, swivel joints, exploded assembly views, X-ray toggles, or interactive sliders), you can stream your `build123d` STL exports straight into **Three.js** in the browser — with **zero `npm` or bundler setup** using an HTML `<script type="importmap">` and Python's built-in `http.server`.

This is the exact pattern behind RackLift5's interactive 3D studios (`sim/view_option1_full.py` and `sim/view_dashboard.py`).

---

## 1. Export Each Moving Rigid Body as Its Own STL

To animate a joint cleanly in Three.js, export each **independently moving rigid body** as its own `.stl` file, ideally centered on its **joint pivot** (e.g., gear bore at `(0, 0, 0)`):

```python
import os
import build123d as bd

os.makedirs("build/meshes", exist_ok=True)

# Export static frame + moving parts separately
bd.export_stl(frame_part, "build/meshes/frame.stl", tolerance=0.05, angular_tolerance=0.2)
bd.export_stl(gear_part,  "build/meshes/gear.stl",  tolerance=0.05, angular_tolerance=0.2)
bd.export_stl(arm_part,   "build/meshes/arm.stl",   tolerance=0.05, angular_tolerance=0.2)
```

> [!TIP]
> For web viewers, `tolerance=0.05` and `angular_tolerance=0.2` keep STL files 5–10× smaller than 3D-print STLs while still looking razor-sharp in WebGL.

---

## 2. Convert CAD `Z-up` to Three.js `Y-up`

`build123d` / OpenCascade uses **Z-up**, while Three.js uses **Y-up**. Instead of manually swapping coordinates on every mesh, mount your entire scene under one rotated `worldRoot` group:

```js
const worldRoot = new THREE.Group();
worldRoot.rotation.x = -Math.PI / 2; // Maps CAD (X, Y, Z) -> Three.js (X, Z, -Y)
scene.add(worldRoot);
```

Now every `.position.set(x, y, z)` and `.rotation.z` inside `worldRoot` uses your **exact `build123d` CAD coordinates and millimeters**!

---

## 3. Cached STL Loader, PBR Materials & X-Ray Mode

Cache parsed `BufferGeometry` objects by URL so repeated parts (like 4 identical V-wheels or 12 bolts) are downloaded and parsed only once, and compute vertex normals so STL faces shade smoothly:

```js
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const loader = new STLLoader();
const geomCache = {};

function loadStl(url, onLoad) {
  if (geomCache[url]) { onLoad(geomCache[url]); return; }
  loader.load(url, (geom) => {
    geom.computeVertexNormals();
    geomCache[url] = geom;
    onLoad(geom);
  });
}

function addMesh(url, parent, material) {
  const holder = new THREE.Group();
  parent.add(holder);
  loadStl(url, (geom) => holder.add(new THREE.Mesh(geom, material)));
  return holder;
}

// PBR materials (metalness + roughness)
const mat = (hex, extra = {}) =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, ...extra });

const mats = {
  frame:   mat(0x94a3b8, { metalness: 0.70, roughness: 0.30 }),
  gear:    mat(0xf59e0b, { roughness: 0.40 }),
  housing: mat(0x2e8ee6, { roughness: 0.38 }),
};

// Toggle Solid / X-Ray / Off on any housing to inspect internal gears & clearances
function setVisual(group, material, state) {
  group.visible = (state !== 'off');
  material.transparent = (state === 'xray');
  material.opacity = (state === 'xray') ? 0.32 : 1.0;
  material.depthWrite = (state !== 'xray'); // prevents z-fighting inside transparent shells
}
```

---

## 4. Kinematic Scene Graph, Animations & Exploded View

Build a parent-child `THREE.Group` tree matching your mechanism's joints. Moving a parent group automatically moves every child mesh attached to it, and adding an `explodeK` factor (`0.0` to `1.0`) lets the user explode the assembly **live while it animates**:

```js
// Kinematic hierarchy
const robotGroup  = new THREE.Group();
const gearPivot   = new THREE.Group();
const armSlide    = new THREE.Group();

worldRoot.add(robotGroup);
robotGroup.add(gearPivot, armSlide);

gearPivot.position.set(0, 0, 120); // joint pivot in CAD mm
addMesh('/meshes/frame.stl', robotGroup, mats.frame);
addMesh('/meshes/gear.stl',  gearPivot,  mats.gear);
addMesh('/meshes/arm.stl',   armSlide,   mats.housing);

// Live animation loop
const clock = new THREE.Clock();
let t = 0;
let animSpeed = 1.0;
let explodeK = 0.0; // 0.0 = assembled, 1.0 = fully exploded

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05); // clamp dt so tab-switching doesn't jump
  t += dt * animSpeed;

  // 1. Coupled rack-and-pinion climb (pinion pitch radius = 10.5 mm)
  const climbZ = 100 * (0.5 - 0.5 * Math.cos(t));
  robotGroup.position.set(0, 0, climbZ);
  gearPivot.rotation.y = climbZ / 10.5;

  // 2. Telescopic arm stroke + live exploded Z offset
  const strokeY = 120 * (0.5 - 0.5 * Math.cos(t * 1.5));
  armSlide.position.set(0, strokeY, 36 * explodeK);

  controls.update();
  renderer.render(scene, camera);
}
animate();
```

---

## 5. Minimal Self-Contained Python 3D Studio Server

Drop your HTML + Three.js importmap into a single Python script and serve your `build/meshes/` directory on localhost — no Node.js or build step required:

```python
import http.server
import os
import socketserver
import threading
import webbrowser

MESH_DIR = os.path.abspath("build/meshes")
PORT = 8765

HTML = r"""<!doctype html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>build123d 3D Viewer</title>
  <style>body { margin: 0; overflow: hidden; background: #10151f; }</style>
  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
      "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
<script type="module">
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { STLLoader } from 'three/addons/loaders/STLLoader.js';
  // ... scene, worldRoot.rotation.x = -Math.PI / 2, STLLoader, animate()
</script>
</body>
</html>
"""

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/":
            body = HTML.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path.startswith("/meshes/"):
            fname = os.path.basename(self.path)
            fpath = os.path.join(MESH_DIR, fname)
            if os.path.isfile(fpath):
                with open(fpath, "rb") as f:
                    data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            else:
                self.send_error(404)
        else:
            self.send_error(404)

    def log_message(self, format, *args):
        pass  # keep terminal clean

socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
    url = f"http://127.0.0.1:{PORT}/"
    print(f"3D Viewer running at {url}")
    threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    httpd.serve_forever()
```

---

## 6. Two Alternative Pipelines for Larger Assemblies

| Pipeline | Best For | How It Works |
|---|---|---|
| **Individual STLs + Three.js `STLLoader`** | Interactive mechanism studios & exploded views | Export one `.stl` per rigid body, mount under `THREE.Group` pivots, animate with `requestAnimationFrame` |
| **Quantized Int16 JSON** (`export_viewer_v2.py`) | Single-file static web embeds (GitHub Pages / docs) | Quantize triangle vertices to `0.05 mm` `int16` (`np.round(T / 0.05).astype(np.int16)`), base64-encode into one compact `.json` payload |
| **MuJoCo Physics Recording → Three.js FK** (`view_dashboard.py`) | Real physics playback in the browser | Run MuJoCo locally, record joint `qpos` frames to JSON (`record_qpos.py`), and replay forward kinematics in Three.js with interactive scrubbers |
