<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, withBase } from 'vitepress'
import { data as graph } from '../graph.data'
import type { GraphNode } from '../graph.data'

interface SimNode extends GraphNode {
  x: number
  y: number
  vx: number
  vy: number
  r: number
}

const GROUPS = [
  { key: 'all', label: 'All' },
  { key: 'basics', label: 'Basics' },
  { key: 'stdlib', label: 'Standard Library' },
  { key: 'modern-cpp', label: 'Modern C++' },
  { key: 'libraries', label: 'Libraries' },
  { key: 'go', label: 'Go' },
  { key: 'topics', label: 'Topics' },
  { key: 'projects', label: 'Projects' },
] as const

const router = useRouter()
const canvasRef = ref<HTMLCanvasElement | null>(null)
const wrapRef = ref<HTMLDivElement | null>(null)
const query = ref('')
const activeGroup = ref<string>('all')
const hoveredNode = ref<SimNode | null>(null)
const tooltipPos = ref({ x: 0, y: 0 })

// Quick-jump search results shown below the search bar
const searchResults = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  return graph.nodes
    .filter(n =>
      (activeGroup.value === 'all' || n.group === activeGroup.value) &&
      (n.title.toLowerCase().includes(q) ||
       n.description.toLowerCase().includes(q) ||
       n.section.toLowerCase().includes(q) ||
       n.tags.some(t => t.toLowerCase().includes(q)))
    )
    .slice(0, 8)
})

const matchedIds = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return null
  return new Set(
    graph.nodes
      .filter(n =>
        n.title.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.section.toLowerCase().includes(q) ||
        n.tags.some(t => t.toLowerCase().includes(q))
      )
      .map(n => n.id)
  )
})

// Simulation state
let simNodes: SimNode[] = []
let nodeById = new Map<string, SimNode>()
let neighbors = new Map<string, Set<string>>()
let rafId = 0
let alpha = 1
let width = 800
let height = 540
let cam = { x: 0, y: 0, zoom: 0.72 }
let draggingNode: SimNode | null = null
let panning = false
let pointerDownPos = { x: 0, y: 0 }
let panStart = { x: 0, y: 0, cx: 0, cy: 0 }
let didDrag = false

function initGraph() {
  const filtered = activeGroup.value === 'all'
    ? graph.nodes
    : graph.nodes.filter(n => n.group === activeGroup.value)
  const keep = new Set(filtered.map(n => n.id))

  // Group nodes by section so each series starts in its own spacious neighborhood
  const sections = [...new Set(filtered.map(n => n.section))].sort()
  const sectionIdx = new Map(sections.map((s, idx) => [s, idx]))
  const numSec = Math.max(1, sections.length)
  const ringR = numSec === 1 ? 0 : Math.min(340, 130 + numSec * 22)

  simNodes = filtered.map((n, i) => {
    const sIdx = sectionIdx.get(n.section) ?? 0
    const clusterAngle = (sIdx / numSec) * Math.PI * 2
    const localAngle = i * 2.39996
    const localR = 28 + Math.sqrt((i % 25) + 1) * 32
    return {
      ...n,
      x: Math.cos(clusterAngle) * ringR + Math.cos(localAngle) * localR,
      y: Math.sin(clusterAngle) * ringR + Math.sin(localAngle) * localR,
      vx: 0,
      vy: 0,
      r: Math.min(12.5, 4.2 + Math.sqrt(n.degree) * 2.0),
    }
  })

  nodeById = new Map(simNodes.map(n => [n.id, n]))
  neighbors = new Map(simNodes.map(n => [n.id, new Set<string>()]))
  for (const e of graph.edges) {
    if (keep.has(e.source) && keep.has(e.target)) {
      neighbors.get(e.source)!.add(e.target)
      neighbors.get(e.target)!.add(e.source)
    }
  }
  alpha = 1
  cam = { x: 0, y: 0, zoom: activeGroup.value === 'all' ? 0.62 : 0.78 }
}

function stepPhysics() {
  if (alpha < 0.008 && !draggingNode) return
  const n = simNodes.length
  const repel = activeGroup.value === 'all' ? 3200 : 4200

  // Repulsion
  for (let i = 0; i < n; i++) {
    const a = simNodes[i]
    for (let j = i + 1; j < n; j++) {
      const b = simNodes[j]
      let dx = b.x - a.x
      let dy = b.y - a.y
      let d2 = dx * dx + dy * dy + 24
      if (d2 > 260000) continue
      const f = (repel / d2) * alpha
      const dist = Math.sqrt(d2)
      const fx = (dx / dist) * f
      const fy = (dy / dist) * f
      a.vx -= fx; a.vy -= fy
      b.vx += fx; b.vy += fy
    }
  }

  // Spring attraction along edges
  for (const e of graph.edges) {
    const a = nodeById.get(e.source)
    const b = nodeById.get(e.target)
    if (!a || !b) continue
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dist = Math.sqrt(dx * dx + dy * dy) || 1
    const target = e.kind === 'series' ? 82 : 128
    const k = (e.kind === 'series' ? 0.038 : 0.020) * alpha
    const pull = (dist - target) * k
    const fx = (dx / dist) * pull
    const fy = (dy / dist) * pull
    a.vx += fx; a.vy += fy
    b.vx -= fx; b.vy -= fy
  }

  // Gentle center gravity + integrate
  for (const node of simNodes) {
    if (node === draggingNode) {
      node.vx = 0; node.vy = 0
      continue
    }
    node.vx += (-node.x) * 0.003 * alpha
    node.vy += (-node.y) * 0.003 * alpha
    node.vx *= 0.82
    node.vy *= 0.82
    node.x += node.vx
    node.y += node.vy
  }

  alpha *= 0.986
}

function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
  }

  ctx.save()
  ctx.scale(dpr, dpr)

  const dark = document.documentElement.classList.contains('dark')
  ctx.fillStyle = dark ? '#141416' : '#1b1b1f'
  ctx.fillRect(0, 0, width, height)

  ctx.translate(width / 2 + cam.x, height / 2 + cam.y)
  ctx.scale(cam.zoom, cam.zoom)

  const hov = hoveredNode.value
  const hovNeighbors = hov ? neighbors.get(hov.id) : null
  const matches = matchedIds.value

  // Edges
  for (const e of graph.edges) {
    const a = nodeById.get(e.source)
    const b = nodeById.get(e.target)
    if (!a || !b) continue
    const touchesHover = hov && (a.id === hov.id || b.id === hov.id)
    const touchesMatch = matches && (matches.has(a.id) || matches.has(b.id))

    if (touchesHover) {
      ctx.strokeStyle = 'rgba(245, 72, 48, 0.72)'
      ctx.lineWidth = 1.4 / cam.zoom
    } else if (hov) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
      ctx.lineWidth = 0.7 / cam.zoom
    } else if (matches) {
      ctx.strokeStyle = touchesMatch ? 'rgba(245, 72, 48, 0.35)' : 'rgba(255, 255, 255, 0.04)'
      ctx.lineWidth = 0.8 / cam.zoom
    } else {
      ctx.strokeStyle = e.kind === 'link' ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.08)'
      ctx.lineWidth = 0.85 / cam.zoom
    }
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }

  // Nodes
  const placedLabels: { x1: number, y1: number, x2: number, y2: number }[] = []
  for (const node of simNodes) {
    const isHov = hov?.id === node.id
    const isNeighbor = !!hovNeighbors?.has(node.id)
    const isMatch = matches ? matches.has(node.id) : false
    const isHub = node.degree >= 6 || node.group === 'topics' || node.group === 'projects'
    const dimmed = (hov && !isHov && !isNeighbor) || (matches && !isMatch && !isHov)

    ctx.beginPath()
    ctx.arc(node.x, node.y, isHov ? node.r * 1.25 : node.r, 0, Math.PI * 2)
    if (isHov || isMatch) {
      ctx.fillStyle = '#f54830'
    } else if (isHub) {
      ctx.fillStyle = dimmed ? 'rgba(218, 86, 70, 0.22)' : '#d9534f'
    } else {
      ctx.fillStyle = dimmed ? 'rgba(160, 164, 174, 0.18)' : '#9499a6'
    }
    ctx.fill()

    // Labels: show for hovered, neighbors, search matches, hubs, or when zoomed in (with overlap guard)
    const showLabel = isHov || isNeighbor || isMatch || (cam.zoom > 1.05 && !dimmed) || (isHub && !dimmed && cam.zoom > 0.55)
    if (showLabel) {
      const fontSize = Math.max(9.5, Math.min(12.5, 11 / Math.sqrt(cam.zoom)))
      ctx.font = `${isHov || isMatch ? 600 : 400} ${fontSize}px Figtree, ui-sans-serif, sans-serif`
      const label = node.title.length > 26 ? node.title.slice(0, 25) + '…' : node.title
      const tw = ctx.measureText(label).width
      const lx = node.x
      const ly = node.y + node.r + 5
      const box = { x1: lx - tw / 2 - 4, y1: ly - 2, x2: lx + tw / 2 + 4, y2: ly + fontSize + 3 }
      const overlaps = !isHov && !isMatch && placedLabels.some(
        b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2)
      )
      if (!overlaps) {
        placedLabels.push(box)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillStyle = isHov || isMatch ? '#ffffff' : 'rgba(226, 228, 234, 0.84)'
        ctx.fillText(label, lx, ly)
      }
    }
  }

  ctx.restore()
}

function tick() {
  stepPhysics()
  draw()
  rafId = requestAnimationFrame(tick)
}

function screenToWorld(sx: number, sy: number) {
  return {
    x: (sx - width / 2 - cam.x) / cam.zoom,
    y: (sy - height / 2 - cam.y) / cam.zoom,
  }
}

function hitTest(sx: number, sy: number): SimNode | null {
  const { x, y } = screenToWorld(sx, sy)
  for (let i = simNodes.length - 1; i >= 0; i--) {
    const n = simNodes[i]
    const dx = x - n.x
    const dy = y - n.y
    const hitR = Math.max(n.r + 5 / cam.zoom, 9 / cam.zoom)
    if (dx * dx + dy * dy <= hitR * hitR) return n
  }
  return null
}

function onPointerDown(e: PointerEvent) {
  const rect = canvasRef.value!.getBoundingClientRect()
  const sx = e.clientX - rect.left
  const sy = e.clientY - rect.top
  pointerDownPos = { x: sx, y: sy }
  didDrag = false
  const hit = hitTest(sx, sy)
  if (hit) {
    draggingNode = hit
    alpha = Math.max(alpha, 0.25)
  } else {
    panning = true
    panStart = { x: sx, y: sy, cx: cam.x, cy: cam.y }
  }
  canvasRef.value?.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  const rect = canvasRef.value!.getBoundingClientRect()
  const sx = e.clientX - rect.left
  const sy = e.clientY - rect.top

  if (draggingNode) {
    if (Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 4) didDrag = true
    const w = screenToWorld(sx, sy)
    draggingNode.x = w.x
    draggingNode.y = w.y
    return
  }
  if (panning) {
    if (Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 4) didDrag = true
    cam.x = panStart.cx + (sx - panStart.x)
    cam.y = panStart.cy + (sy - panStart.y)
    return
  }

  const hit = hitTest(sx, sy)
  hoveredNode.value = hit
  if (hit) {
    tooltipPos.value = { x: Math.min(sx + 14, width - 250), y: Math.max(sy - 12, 12) }
  }
}

function onPointerUp(e: PointerEvent) {
  const rect = canvasRef.value!.getBoundingClientRect()
  const sx = e.clientX - rect.left
  const sy = e.clientY - rect.top
  if (!didDrag) {
    const hit = hitTest(sx, sy)
    if (hit) router.go(withBase(hit.url))
  }
  draggingNode = null
  panning = false
  canvasRef.value?.releasePointerCapture(e.pointerId)
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const factor = e.deltaY < 0 ? 1.12 : 0.89
  cam.zoom = Math.max(0.35, Math.min(2.8, cam.zoom * factor))
}

function resetView() {
  cam = { x: 0, y: 0, zoom: activeGroup.value === 'all' ? 0.62 : 0.78 }
  alpha = 0.4
}

function go(url: string) {
  router.go(withBase(url))
}

let resizeObs: ResizeObserver | null = null

onMounted(() => {
  if (wrapRef.value) {
    width = wrapRef.value.clientWidth || 800
    resizeObs = new ResizeObserver(entries => {
      for (const entry of entries) {
        width = entry.contentRect.width || 800
      }
    })
    resizeObs.observe(wrapRef.value)
  }
  initGraph()
  rafId = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
  resizeObs?.disconnect()
})

watch(activeGroup, () => {
  hoveredNode.value = null
  initGraph()
})
</script>

<template>
  <div class="kg-shell">
    <!-- Live search bar -->
    <div class="kg-search-row">
      <div class="kg-search-box">
        <span class="kg-search-icon" aria-hidden="true">⌕</span>
        <input
          v-model="query"
          type="search"
          class="kg-search-input"
          placeholder="Search posts, topics, or tags (e.g. atomic, spdlog, while, memory, modules)..."
        />
        <button v-if="query" class="kg-clear-btn" type="button" @click="query = ''">Clear</button>
      </div>
    </div>

    <!-- Instant clickable search hits -->
    <div v-if="query.trim()" class="kg-results">
      <div v-if="searchResults.length" class="kg-results-grid">
        <a
          v-for="r in searchResults"
          :key="r.id"
          class="kg-result-card"
          :href="withBase(r.url)"
          @click.prevent="go(r.url)"
        >
          <span class="kg-result-section">{{ r.section }}</span>
          <strong class="kg-result-title">{{ r.title }}</strong>
          <span v-if="r.description" class="kg-result-desc">{{ r.description }}</span>
        </a>
      </div>
      <p v-else class="kg-no-hits">No posts match "{{ query }}".</p>
    </div>

    <!-- Filter bar + stats -->
    <div class="kg-toolbar">
      <div class="kg-pills">
        <button
          v-for="g in GROUPS"
          :key="g.key"
          type="button"
          class="kg-pill"
          :class="{ active: activeGroup === g.key }"
          @click="activeGroup = g.key"
        >
          {{ g.label }}
        </button>
      </div>
      <div class="kg-meta">
        <span>{{ graph.nodes.length }} notes · {{ graph.edges.length }} links</span>
        <button type="button" class="kg-reset" @click="resetView">Reset view</button>
      </div>
    </div>

    <!-- Obsidian-style interactive canvas -->
    <div ref="wrapRef" class="kg-canvas-wrap">
      <canvas
        ref="canvasRef"
        class="kg-canvas"
        :class="{ pointer: !!hoveredNode }"
        :style="{ width: '100%', height: height + 'px' }"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointerleave="hoveredNode = null"
        @wheel="onWheel"
      />
      <div
        v-if="hoveredNode"
        class="kg-tooltip"
        :style="{ left: tooltipPos.x + 'px', top: tooltipPos.y + 'px' }"
      >
        <div class="kg-tip-section">{{ hoveredNode.section }}</div>
        <div class="kg-tip-title">{{ hoveredNode.title }}</div>
        <div v-if="hoveredNode.description" class="kg-tip-desc">{{ hoveredNode.description }}</div>
        <div class="kg-tip-hint">Click to open</div>
      </div>
    </div>
  </div>
</template>
