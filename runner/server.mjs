// Local C++ runner for the blog's <CppRun> examples: compiles a complete program with your own clang++ (+ {fmt} from Homebrew) and runs it.
// Stateless, like Compiler Explorer: every run is a whole program from scratch, so there is no cell order to get wrong.
// Starts by itself with `npm run dev` (see .vitepress/config.mts); `npm run runner` starts it alone.
// It executes whatever code it is sent, so it listens on 127.0.0.1 only and refuses requests from any web page that is not localhost.
import { createServer } from 'node:http'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PORT = Number(process.env.CPP_RUNNER_PORT ?? 8787)
const CXX = process.env.CXX ?? 'clang++'
const COMPILE_MS = 20_000, RUN_MS = 5_000, MAX_CODE = 100_000, MAX_OUT = 100_000

// library flags: pkg-config for each library it knows ({fmt}, nlohmann/json), else the Homebrew prefix
function libFlags() {
  const flags = []
  for (const [pc, fallback] of [['fmt', ['-lfmt']], ['nlohmann_json', []]]) {
    try { flags.push(...execFileSync('pkg-config', ['--cflags', '--libs', pc], { encoding: 'utf8' }).trim().split(/\s+/).filter(Boolean)) }
    catch { flags.push('-I/opt/homebrew/include', '-L/opt/homebrew/lib', ...fallback) }
  }
  return [...new Set(flags)]
}
const FLAGS = libFlags()

// run a process with a time limit and capped output
function run(cmd, args, ms, cwd) {
  return new Promise(resolve => {
    const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = '', timedOut = false
    const add = (cur, chunk) => (cur.length < MAX_OUT ? cur + chunk : cur)
    p.stdout.on('data', d => { out = add(out, d) })
    p.stderr.on('data', d => { err = add(err, d) })
    const t = setTimeout(() => { timedOut = true; p.kill('SIGKILL') }, ms)
    p.on('error', e => { clearTimeout(t); resolve({ code: -1, out, err: err + String(e), timedOut }) })
    p.on('close', code => { clearTimeout(t); resolve({ code, out, err, timedOut }) })
  })
}

async function compileAndRun({ code, std = 'c++20', flags = [] }) {
  if (typeof code !== 'string' || !code.trim()) return { ok: false, stage: 'input', stderr: 'No code.' }
  if (code.length > MAX_CODE) return { ok: false, stage: 'input', stderr: 'Code too long.' }
  if (!/^c\+\+(11|14|17|20|23|26)$/.test(std)) return { ok: false, stage: 'input', stderr: 'Bad standard.' }
  const dir = await mkdtemp(join(tmpdir(), 'cpprun-'))
  try {
    await writeFile(join(dir, 'main.cpp'), code)
    const c = await run(CXX, [`-std=${std}`, '-O1', '-Wall', '-Wextra', 'main.cpp', '-o', 'main', ...FLAGS], COMPILE_MS, dir)
    if (c.code !== 0) return { ok: false, stage: 'compile', stdout: c.out, stderr: c.err + (c.timedOut ? '\n(compile timed out)' : '') }
    const r = await run(join(dir, 'main'), [], RUN_MS, dir)
    return { ok: true, stage: 'run', exitCode: r.code, stdout: r.out, stderr: r.err + (r.timedOut ? `\n(stopped after ${RUN_MS / 1000}s)` : ''), warnings: c.err }
  } finally { await rm(dir, { recursive: true, force: true }) }
}

const localOrigin = o => !o || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o)

export function startRunner() {
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin
    if (!localOrigin(origin)) { res.writeHead(403).end(); return }
    const cors = { 'Access-Control-Allow-Origin': origin ?? '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Vary': 'Origin' }
    if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return }
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, compiler: CXX }))
      return
    }
    if (req.method === 'POST' && req.url === '/run') {
      let body = ''
      for await (const chunk of req) { body += chunk; if (body.length > MAX_CODE * 2) { res.writeHead(413, cors).end(); return } }
      let result
      try { result = await compileAndRun(JSON.parse(body)) } catch (e) { result = { ok: false, stage: 'input', stderr: String(e) } }
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(result))
      return
    }
    res.writeHead(404, cors).end()
  })
  server.on('error', e => { if (e.code === 'EADDRINUSE') console.log(`[cpp-runner] port ${PORT} already in use, assuming a runner is already running`); else console.error('[cpp-runner]', e) })
  server.listen(PORT, '127.0.0.1', () => console.log(`[cpp-runner] http://127.0.0.1:${PORT}  (${CXX}, fmt: ${FLAGS.join(' ')})`))
  return server
}

if (process.argv[1] === fileURLToPath(import.meta.url)) startRunner()
