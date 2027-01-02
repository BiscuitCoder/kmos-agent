import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const outDir = resolve(import.meta.dir, '../../src-tauri/binaries')
mkdirSync(outDir, { recursive: true })

function getCliTarget(): string | undefined {
  const args = process.argv.slice(2)
  const idx = args.indexOf('--target')
  if (idx >= 0 && args[idx + 1]) return args[idx + 1].trim()
  const eq = args.find((a) => a.startsWith('--target='))
  if (eq) return eq.slice('--target='.length).trim()
  return undefined
}

function getHostTriple(): string {
  const rustcInfo = Bun.spawnSync(['rustc', '-Vv'])
  const text = new TextDecoder().decode(rustcInfo.stdout)
  const hostLine = text.split('\n').find((l) => l.startsWith('host:'))
  if (hostLine) return hostLine.replace('host:', '').trim()
  if (process.platform === 'win32') return 'x86_64-pc-windows-msvc'
  return process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin'
}

const RUST_TO_BUN_TARGET: Record<string, string> = {
  'aarch64-apple-darwin': 'bun-darwin-arm64',
  'x86_64-apple-darwin': 'bun-darwin-x64',
  'x86_64-pc-windows-msvc': 'bun-windows-x64',
  'aarch64-pc-windows-msvc': 'bun-windows-arm64',
  'x86_64-unknown-linux-gnu': 'bun-linux-x64',
  'aarch64-unknown-linux-gnu': 'bun-linux-arm64',
}

const triple =
  getCliTarget() ||
  process.env.TAURI_ENV_TARGET_TRIPLE?.trim() ||
  process.env.SIDECAR_TARGET?.trim() ||
  getHostTriple()

const bunTarget = RUST_TO_BUN_TARGET[triple]
const ext = triple.includes('windows') ? '.exe' : ''
const outfile = join(outDir, `aegis-sidecar-${triple}${ext}`)

const buildArgs = ['build', resolve(import.meta.dir, '../src/index.ts'), '--compile']
if (bunTarget) {
  buildArgs.push(`--target=${bunTarget}`)
}
buildArgs.push('--outfile', outfile)

console.log(
  `[build-sidecar] Compiling Bun sidecar for ${triple}${bunTarget ? ` (${bunTarget})` : ''} -> ${outfile}`
)

const proc = Bun.spawnSync(['bun', ...buildArgs], { stdout: 'inherit', stderr: 'inherit' })

if (proc.exitCode !== 0) {
  console.error('[build-sidecar] Build failed with exit code', proc.exitCode)
  process.exit(proc.exitCode)
}

if (process.platform === 'darwin' && triple.includes('apple-darwin')) {
  const entitlementsPath = resolve(import.meta.dir, '../../src-tauri/Entitlements.plist')
  const signArgs = ['--force', '--sign', '-']
  if (existsSync(entitlementsPath)) {
    signArgs.push('--entitlements', entitlementsPath)
  }
  signArgs.push(outfile)
  console.log(`[build-sidecar] Re-signing macOS sidecar: codesign ${signArgs.join(' ')}`)
  const signProc = Bun.spawnSync(['codesign', ...signArgs], { stdout: 'inherit', stderr: 'inherit' })
  if (signProc.exitCode !== 0) {
    console.error('[build-sidecar] codesign failed with exit code', signProc.exitCode)
    process.exit(signProc.exitCode ?? 1)
  }
}

console.log(`[build-sidecar] Done: ${outfile}`)
