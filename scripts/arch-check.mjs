import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const ROOT = process.cwd()
const CODE_EXTS = ['.js', '.jsx', '.ts', '.tsx']
const IMPORT_RE = /(?:import|export)\s+(type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g

function walk(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      out.push(...walk(full))
    } else if (CODE_EXTS.some((ext) => name.endsWith(ext))) {
      out.push(full)
    }
  }
  return out
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null
  const base = resolve(dirname(fromFile), spec)
  const candidates = [
    base,
    ...CODE_EXTS.map((ext) => base + ext),
    ...CODE_EXTS.map((ext) => join(base, 'index' + ext)),
  ]
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return null
}

function extractImports(content) {
  const specs = []
  let m
  while ((m = IMPORT_RE.exec(content)) !== null) {
    if (m[1]) continue // skip type-only imports/exports
    const spec = m[2] || m[3]
    if (spec) specs.push(spec)
  }
  return specs
}

function checkCycles(files, graph, label) {
  const visited = new Set()
  const stack = new Set()
  const cycles = []

  function dfs(node, trail) {
    if (stack.has(node)) {
      const start = trail.indexOf(node)
      cycles.push(trail.slice(start).concat(node).map((f) => relative(ROOT, f)).join(' -> '))
      return
    }
    if (visited.has(node)) return
    visited.add(node)
    stack.add(node)
    for (const dep of graph.get(node) || []) {
      dfs(dep, trail.concat(node))
    }
    stack.delete(node)
  }

  for (const f of files) dfs(f, [])
  if (cycles.length) {
    return cycles.map((c) => `[cycle:${label}] ${c}`)
  }
  return []
}

function main() {
  const errors = []
  const srcFiles = walk(join(ROOT, 'src'))
  const sidecarFiles = walk(join(ROOT, 'agent-sidecar/src'))

  const buildGraph = (files) => {
    const fileSet = new Set(files)
    const graph = new Map()
    for (const f of files) {
      const content = readFileSync(f, 'utf8')
      const deps = []
      for (const spec of extractImports(content)) {
        const resolved = resolveImport(f, spec)
        if (resolved && fileSet.has(resolved)) deps.push(resolved)
      }
      graph.set(f, deps)
    }
    return graph
  }

  const srcGraph = buildGraph(srcFiles)
  const sidecarGraph = buildGraph(sidecarFiles)

  // 1. No circular imports
  errors.push(...checkCycles(srcFiles, srcGraph, 'src'))
  errors.push(...checkCycles(sidecarFiles, sidecarGraph, 'sidecar'))

  // 2. Layer direction invariants + canonical single-source rules
  for (const f of srcFiles) {
    const rel = relative(ROOT, f).replace(/\\/g, '/')
    const content = readFileSync(f, 'utf8')
    const deps = (srcGraph.get(f) || []).map((d) => relative(ROOT, d).replace(/\\/g, '/'))

    if (rel.startsWith('src/lib/')) {
      for (const dep of deps) {
        if (dep.startsWith('src/components/') || dep.startsWith('src/store/')) {
          errors.push(`[layer] ${rel} must not import ${dep}`)
        }
      }
    }

    if (rel.startsWith('src/scene/')) {
      for (const dep of deps) {
        if (dep.startsWith('src/components/') || dep.startsWith('src/store/')) {
          errors.push(`[layer] ${rel} must not import ${dep}`)
        }
      }
    }

    if (rel !== 'src/lib/formatters.js' && /\bfunction\s+formatBytes\s*\(/.test(content)) {
      errors.push(`[canonical] ${rel} defines duplicate formatBytes() — import from src/lib/formatters.js`)
    }

    if (rel !== 'src/lib/api.js' && /\bfunction\s+isTauriRuntime\s*\(/.test(content)) {
      errors.push(`[canonical] ${rel} defines duplicate isTauriRuntime() — import from src/lib/api.js`)
    }

    if (/['"]\.{1,2}\/.*HudPages/.test(content)) {
      errors.push(`[legacy] ${rel} imports removed monolith HudPages`)
    }
  }

  // 3. Lazy-loading invariants for heavy 3D scene & secondary views/modals
  const voiceCorePath = join(ROOT, 'src/components/VoiceCore.jsx')
  if (existsSync(voiceCorePath)) {
    const vc = readFileSync(voiceCorePath, 'utf8')
    if (!/lazy\([\s\S]*import\(['"]\.\.\/scene\/Scene['"]\)/.test(vc)) {
      errors.push('[perf] src/components/VoiceCore.jsx must lazy-load Scene')
    }
  }

  const mainPath = join(ROOT, 'src/main.jsx')
  if (existsSync(mainPath)) {
    const main = readFileSync(mainPath, 'utf8')
    for (const mod of ['WorkbenchPage', 'AgentsPage', 'SchedulesPage', 'SkillsPage', 'SettingsDrawer', 'OnboardingModal', 'UpdateModal']) {
      const re = new RegExp(`lazy\\([\\s\\S]*import\\(['"]\\.\\/components\\/${mod}['"]\\)`)
      if (!re.test(main)) {
        errors.push(`[perf] src/main.jsx must lazy-load ${mod}`)
      }
    }
  }

  const wbRegistryPath = join(ROOT, 'src/components/workbench/registry.js')
  if (existsSync(wbRegistryPath)) {
    const reg = readFileSync(wbRegistryPath, 'utf8')
    if (!/\blazy\(/.test(reg)) {
      errors.push('[perf] src/components/workbench/registry.js must lazy-load workbench views')
    }
  }

  if (errors.length) {
    console.error('Architecture check FAILED:')
    for (const e of errors) console.error('  - ' + e)
    process.exit(1)
  }

  console.log(`Architecture check passed (${srcFiles.length} src files, ${sidecarFiles.length} sidecar files, 0 violations).`)
}

main()
