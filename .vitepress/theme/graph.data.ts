// Build-time Knowledge Graph data: nodes (all posts) + edges (real internal links + series links).
import { createContentLoader } from 'vitepress'

export interface GraphNode {
  id: string
  title: string
  url: string
  group: 'basics' | 'stdlib' | 'modern-cpp' | 'libraries' | 'go' | 'topics' | 'projects' | 'meta'
  section: string
  description: string
  tags: string[]
  degree: number
}

export interface GraphEdge {
  source: string
  target: string
  kind: 'link' | 'series'
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

declare const data: GraphData
export { data }

function normalizeUrl(rawUrl: string): string {
  let u = rawUrl.split('#')[0].split('?')[0]
  u = u.replace(/\.md$/, '').replace(/\/index$/, '/')
  if (u.length > 1 && u.endsWith('/')) u = u.slice(0, -1)
  return u
}

function resolveLink(fromUrl: string, href: string): string | null {
  if (!href || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('#') || href.startsWith('mailto:')) {
    return null
  }
  const clean = href.split('#')[0].split('?')[0]
  if (!clean) return null
  if (clean.startsWith('/')) return normalizeUrl(clean)

  const baseParts = fromUrl.endsWith('/')
    ? fromUrl.slice(1, -1).split('/').filter(Boolean)
    : fromUrl.slice(1).split('/').slice(0, -1).filter(Boolean)
  for (const seg of clean.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') baseParts.pop()
    else baseParts.push(seg)
  }
  return normalizeUrl('/' + baseParts.join('/'))
}

function classify(url: string): { group: GraphNode['group'], section: string } {
  if (url.startsWith('/languages/cpp/basics/')) {
    const sub = url.split('/')[4] ?? 'basics'
    return { group: 'basics', section: `Basics / ${sub}` }
  }
  if (url.startsWith('/languages/cpp/stdlib/')) {
    const sub = url.split('/')[4] ?? 'stdlib'
    return { group: 'stdlib', section: `Stdlib / ${sub}` }
  }
  if (url.startsWith('/languages/cpp/modern-cpp')) {
    return { group: 'modern-cpp', section: 'Modern C++' }
  }
  if (url.startsWith('/languages/cpp/')) {
    const sub = url.split('/')[3] ?? 'libraries'
    return { group: 'libraries', section: sub }
  }
  if (url.startsWith('/languages/go/')) {
    return { group: 'go', section: 'Go' }
  }
  if (url.startsWith('/topics/')) {
    const sub = url.split('/')[2] ?? 'topics'
    return { group: 'topics', section: `Topics / ${sub}` }
  }
  if (url.startsWith('/projects/')) return { group: 'projects', section: 'Projects' }
  return { group: 'meta', section: 'Meta' }
}

export default createContentLoader('{languages,topics,projects,meta}/**/*.md', {
  includeSrc: true,
  transform(raw): GraphData {
    const isDev = process.env.NODE_ENV !== 'production'
    const pages = raw.filter(p => isDev || !p.frontmatter.draft)

    const nodeMap = new Map<string, GraphNode>()
    for (const p of pages) {
      const id = normalizeUrl(p.url)
      const { group, section } = classify(p.url)
      nodeMap.set(id, {
        id,
        title: String(p.frontmatter.title ?? id.split('/').pop() ?? id),
        url: p.url,
        group,
        section,
        description: String(p.frontmatter.description ?? ''),
        tags: Array.isArray(p.frontmatter.tags) ? p.frontmatter.tags.map(String) : [],
        degree: 0,
      })
    }

    const edgeSet = new Set<string>()
    const edges: GraphEdge[] = []
    const addEdge = (a: string, b: string, kind: 'link' | 'series') => {
      if (a === b || !nodeMap.has(a) || !nodeMap.has(b)) return
      const key = a < b ? `${a}|${b}` : `${b}|${a}`
      if (edgeSet.has(key)) return
      edgeSet.add(key)
      edges.push({ source: a, target: b, kind })
    }

    // 1. Real markdown links inside each post
    const linkRe = /\[[^\]]+\]\(([^)]+)\)/g
    for (const p of pages) {
      const srcId = normalizeUrl(p.url)
      const body = p.src ?? ''
      for (const m of body.matchAll(linkRe)) {
        const targetId = resolveLink(p.url, m[1].trim())
        if (targetId) addEdge(srcId, targetId, 'link')
      }
    }

    // 2. Connect sequential posts inside each folder so series form clean constellations
    const byFolder = new Map<string, string[]>()
    for (const id of nodeMap.keys()) {
      const parts = id.split('/')
      const folder = parts.slice(0, -1).join('/')
      const list = byFolder.get(folder) ?? []
      list.push(id)
      byFolder.set(folder, list)
    }
    for (const [folder, ids] of byFolder.entries()) {
      ids.sort()
      const hub = nodeMap.has(folder) ? folder : null
      for (let i = 0; i < ids.length; i++) {
        if (hub) addEdge(hub, ids[i], 'series')
        if (i > 0) addEdge(ids[i - 1], ids[i], 'series')
      }
    }

    for (const e of edges) {
      nodeMap.get(e.source)!.degree++
      nodeMap.get(e.target)!.degree++
    }

    return {
      nodes: [...nodeMap.values()],
      edges,
    }
  },
})
