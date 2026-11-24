<script setup lang="ts">
// Wrap a ```cpp block (a complete program) to make it runnable:
//   <CppRun>
//
//   ```cpp
//   ...
//   ```
//
//   </CppRun>
// Libraries on Compiler Explorer: {fmt} by default; add `json` for nlohmann/json (<CppRun json>) and `:fmt="false"` to drop {fmt}.
// While writing (`npm run dev`) it runs on your own machine through runner/server.mjs; if that is not up, and for every reader of the published site,
// it runs on Compiler Explorer (godbolt.org) with {fmt} linked. Each run is a whole program from scratch: nothing carries over from another example.
import { ref } from 'vue'

const props = withDefaults(defineProps<{ std?: string, fmt?: boolean, json?: boolean }>(), { std: 'c++20', fmt: true, json: false })

const root = ref<HTMLElement>()
const running = ref(false)
const result = ref<null | { where: string, ok: boolean, stage: string, stdout: string, stderr: string, exitCode?: number | null }>(null)

const LOCAL = 'http://127.0.0.1:8787'
const CE_COMPILER = 'g142'   // GCC 14.2 on Compiler Explorer

const libs = (): [string, string][] => [...(props.fmt ? [['fmt', 'trunk']] : []), ...(props.json ? [['nlohmann_json', 'trunk']] : [])] as [string, string][]
const source = () => root.value?.querySelector('pre code')?.textContent ?? ''

async function viaLocal(code: string) {
  const r = await fetch(`${LOCAL}/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, std: props.std }), signal: AbortSignal.timeout(30000) })
  const d = await r.json()
  return { where: 'your machine', ...d }
}

async function viaCompilerExplorer(code: string) {
  const r = await fetch(`https://godbolt.org/api/compiler/${CE_COMPILER}/compile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      source: code,
      options: {
        userArguments: `-std=${props.std}`,
        executeParameters: { args: [], stdin: '' },
        compilerOptions: { executorRequest: true },
        filters: { execute: true },
        tools: [],
        libraries: libs().map(([id, version]) => ({ id, version })),
      },
    }),
    signal: AbortSignal.timeout(30000),
  })
  const d = await r.json()
  const text = (lines: { text: string }[] = []) => lines.map(l => l.text).join('\n')
  const built = d.buildResult?.code === 0 || d.didExecute
  return {
    where: 'Compiler Explorer', ok: !!built, stage: built ? 'run' : 'compile',
    stdout: text(d.stdout), stderr: built ? text(d.stderr) : text(d.buildResult?.stderr ?? d.stderr), exitCode: d.code,
  }
}

async function run() {
  const code = source()
  if (!code.trim()) return
  running.value = true
  result.value = null
  try {
    let out
    // the local runner is only tried while developing; a published page never reaches for localhost
    if (import.meta.env.DEV) {
      try { out = await viaLocal(code) } catch { out = undefined }
    }
    result.value = out ?? await viaCompilerExplorer(code)
  } catch (e) {
    result.value = { where: 'Compiler Explorer', ok: false, stage: 'network', stdout: '', stderr: `Could not run this: ${e}` }
  } finally { running.value = false }
}

// "open in Compiler Explorer" link: the program, compiler and library as a shared client state
function ceLink() {
  const state = { sessions: [{ id: 1, language: 'c++', source: source(), compilers: [{ id: CE_COMPILER, options: `-std=${props.std}`, libs: libs().map(([name, ver]) => ({ name, ver })) }] }] }
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(state))))
  return `https://godbolt.org/clientstate/${encodeURIComponent(b64)}`
}
function open() { window.open(ceLink(), '_blank', 'noopener') }
</script>

<template>
  <div ref="root" class="cpp-run">
    <slot />
    <div class="cpp-run-bar">
      <button class="cpp-run-btn" :disabled="running" @click="run">{{ running ? 'Running…' : '▶ Run' }}</button>
      <button class="cpp-run-link" @click="open">Open in Compiler Explorer ↗</button>
      <span v-if="result" class="cpp-run-where">ran on {{ result.where }}</span>
    </div>
    <div v-if="result" class="cpp-run-out" :class="{ failed: !result.ok || (result.exitCode ?? 0) !== 0 }">
      <div class="cpp-run-label">{{ result.stage === 'compile' ? 'Compile error' : result.ok ? `Output (exit ${result.exitCode ?? '?'})` : 'Error' }}</div>
      <pre v-if="result.stdout">{{ result.stdout }}</pre>
      <pre v-if="result.stderr" class="stderr">{{ result.stderr }}</pre>
      <pre v-if="!result.stdout && !result.stderr" class="empty">(no output)</pre>
    </div>
  </div>
</template>
