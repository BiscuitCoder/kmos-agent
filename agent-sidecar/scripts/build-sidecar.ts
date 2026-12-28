import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const outDir = resolve(import.meta.dir, '../../src-tauri/binaries')
mkdirSync(outDir, { recursive: true })

const rustcInfo = Bun.spawnSync(['rustc', '-Vv'])
const text = new TextDecoder().decode(rustcInfo.stdout)
const hostLine = text.split('\n').find((l) => l.startsWith('host:'))
const triple = hostLine ? hostLine.replace('host:', '').trim() : process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin'

const ext = process.platform === 'win32' ? '.exe' : ''
const outfile = join(outDir, `aegis-sidecar-${triple}${ext}`)

console.log(`[build-sidecar] Compiling Bun sidecar for ${triple} -> ${outfile}`)

const proc = Bun.spawnSync(
  ['bun', 'build', resolve(import.meta.dir, '../src/index.ts'), '--compile', '--outfile', outfile],
  { stdout: 'inherit', stderr: 'inherit' }
)

if (proc.exitCode !== 0) {
  console.error('[build-sidecar] Build failed with exit code', proc.exitCode)
  process.exit(proc.exitCode)
}

console.log(`[build-sidecar] Done: ${outfile}`)
