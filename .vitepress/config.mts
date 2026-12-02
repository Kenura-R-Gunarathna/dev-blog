import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'
import { existsSync, readdirSync, readFileSync, utimesSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { startRunner } from '../runner/server.mjs'

const rootDir = fileURLToPath(new URL('../content/', import.meta.url))
const field = (src: string, key: string) =>
  src.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1].trim().replace(/^['"]|['"]$/g, '') ?? ''

const LABELS: Record<string, string> = {
  cpp: 'C++',
  go: 'Go',
  python: 'Python',
  build123d: 'build123d',
  rust: 'Rust',
  api: 'Backend APIs',
  'backend-apis': 'Backend APIs',
  'graphics-wasm': 'Graphics & WASM',
  embedded: 'Embedded (ESP-IDF)',
  'build-systems': 'Build Systems',
  cmake: 'CMake',
  ninja: 'Ninja',
  bazel: 'Bazel',
  'make-and-task': 'Make & Taskfile',
  xmake: 'xmake',
  build2: 'build2',
  'packages-and-discovery': 'Packages & Auto-Discovery',
  architecture: 'Architecture',
  devops: 'DevOps',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  js: 'JavaScript',
  CLI11: 'CLI11',
  fmt: '{fmt}',
  json: 'nlohmann/json',
  'modern-cpp': 'Modern C++ (20/23)',
  stdlib: 'Standard Library',
  io: 'Input / Output',
  chrono: 'Date & Time (chrono)',
  streamforgedb: 'StreamForgeDB',
  'flowlens-chart': 'FlowLens Chart (Rust/egui)',
  egui: 'egui & eframe',
  tokio: 'Tokio & WebSockets',
  serde: 'serde',
  'wasm-bindgen': 'wasm-bindgen',
  extism: 'Extism',
  'variables-and-types': 'Variables & Types',
  'control-flow-and-functions': 'Control Flow & Functions',
  'ownership-and-borrowing': 'Ownership & Borrowing',
  'structs-and-enums': 'Structs & Enums',
  'error-handling': 'Error Handling',
  'traits-and-generics': 'Traits & Generics',
  'collections-and-iterators': 'Collections & Iterators',
  'smart-pointers': 'Smart Pointers',
  'modules-and-cargo': 'Modules & Cargo',
  concurrency: 'Concurrency',
  'program-structure': 'Program Structure',
  advanced: 'Advanced',
  'machine-learning': 'Machine Learning',
  foundations: 'Foundations',
  'data-preparation': 'Data Preparation',
  regression: 'Regression',
  classification: 'Classification',
  'kernel-methods': 'Kernel Methods (SVM)',
  'trees-and-ensembles': 'Trees & Ensembles',
  'neural-networks': 'Neural Networks',
  numpy: 'NumPy',
  pandas: 'pandas',
  matplotlib: 'Matplotlib',
  seaborn: 'seaborn',
  'scikit-learn': 'scikit-learn',
  tensorflow: 'TensorFlow / Keras',
  'dataset-loaders': 'Dataset Loaders',
  'ml-neural-computation-coursework': 'ML & Neural Computation Coursework',
  'xiao-voice-kws': 'XIAO Voice KWS (nRF52840)',
}
const pretty = (name: string) =>
  LABELS[name] ?? name.replace(/^\d+[-_]/, '').replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase())

type Node = { text: string, link?: string, items?: Node[], collapsed?: boolean }

function scan(dir: string, url: string, defaultCollapsed = true): Node[] {
  if (!existsSync(dir)) return []
  const files: (Node & { date: string, name: string })[] = []
  const folders: Node[] = []
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
    if (e.name.startsWith('.')) continue
    if (e.isDirectory()) {
      const items = scan(dir + e.name + '/', `${url}${e.name}/`, true)
      if (!items.length) continue
      const index = existsSync(dir + e.name + '/index.md') ? `${url}${e.name}/` : undefined
      folders.push({ text: pretty(e.name), link: index, items, collapsed: defaultCollapsed })
    } else if (e.name.endsWith('.md') && e.name !== 'index.md') {
      const src = readFileSync(dir + e.name, 'utf8')
      if (field(src, 'draft') === 'true' && process.env.NODE_ENV === 'production') continue
      files.push({
        text: field(src, 'title') || pretty(e.name.replace(/\.md$/, '')),
        link: `${url}${e.name.replace(/\.md$/, '')}`,
        date: field(src, 'date'),
        name: e.name,
      })
    }
  }
  const numbered = (f: { name: string }) => /^\d/.test(f.name)
  files.sort((x, y) => numbered(x) && numbered(y) ? x.name.localeCompare(y.name) : y.date.localeCompare(x.date))
  return [...folders, ...files.map(({ text, link }) => ({ text, link }))]
}

const sections: { dir: string, label: string, collapsed: boolean }[] = [
  { dir: 'languages', label: 'Languages', collapsed: false },
  { dir: 'topics', label: 'Topics', collapsed: false },
  { dir: 'projects', label: 'Projects', collapsed: false },
  { dir: 'meta', label: 'Meta', collapsed: true },
]

const sidebar: Node[] = sections
  .map(({ dir, label, collapsed }) => {
    const items = scan(`${rootDir}${dir}/`, `/${dir}/`, dir !== 'languages')
    return items.length ? { text: label, items, collapsed } : null
  })
  .filter((x): x is Node => x !== null)

export default withMermaid(defineConfig({
  srcDir: 'content',
  title: 'Dev Blog',
  description: 'Personal multi-language coding blog, library guides, and project notes.',
  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ['README.md'],
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&display=swap' }],
    ['script', {}, `try{if(!localStorage.getItem('blog-default-light')){localStorage.setItem('blog-default-light','1');localStorage.setItem('vitepress-theme-appearance','light')}}catch(e){}`],
  ],
  markdown: {
    math: true,
    lineNumbers: true,
    anchor: {
      slugify: (str: string) => str.trim().toLowerCase()
        .replace(/<[^>]*>/g, '')
        .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, '')
        .replace(/ /g, '-'),
    },
    theme: { light: 'github-light', dark: 'one-dark-pro' },
    config: (md) => {
      const guard = (html: string) => html.replace(/\{\{/g, '&#123;&#123;').replace(/\}\}/g, '&#125;&#125;')
      for (const rule of ['text', 'code_inline'] as const) {
        const prev = md.renderer.rules[rule]!
        md.renderer.rules[rule] = (tokens, idx, opts, env, self) => guard(prev(tokens, idx, opts, env, self))
      }
    },
  },
  themeConfig: {
    nav: [
      { text: 'Languages', link: '/languages/cpp/' },
      { text: 'Topics', link: '/topics/' },
      { text: 'Projects', link: '/projects/streamforgedb/' },
      { text: 'Tags', link: '/tags' },
    ],
    sidebar,
    outline: { level: [2, 3], label: 'On this page' },
    search: { provider: 'local' },
    docFooter: { prev: false, next: false },
    footer: { copyright: `© ${new Date().getFullYear()} Kenura Gunarathna` },
  },
  vite: {
    plugins: [
      {
        name: 'cpp-runner',
        configureServer(server) {
          const r = startRunner()
          server.httpServer?.on('close', () => r.close())
        },
      },
      {
        name: 'watch-sidebar',
        configureServer(server) {
          const configPath = fileURLToPath(import.meta.url)
          let ready = false
          server.watcher.on('ready', () => { ready = true })
          const reload = (file: string) => {
            if (!ready || !file.endsWith('.md')) return
            const now = new Date()
            utimesSync(configPath, now, now)
          }
          server.watcher.on('add', reload)
          server.watcher.on('unlink', reload)
        },
      },
    ],
  },
  mermaid: {},
}))
